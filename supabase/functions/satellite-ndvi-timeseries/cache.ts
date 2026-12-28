// TarlaPusula · Copernicus yanıt önbelleği
// - Aynı kullanıcı + aynı istek için taze kayıt varsa Copernicus'a hiç gidilmez.
// - Copernicus kota/limit (403/429) veya sunucu hatası verirse son başarılı kayıt döner.
// - Hiç kayıt yoksa "veri yok" yerine "servis yoğun" mesajı döner.
// - Aynı anda gelen aynı istekler tek bir Copernicus çağrısında birleştirilir.
import { AsyncLocalStorage } from 'node:async_hooks';
import { SERVICE_KEY, SUPABASE_URL } from './env.ts';

type Ctx = { quotaHit: boolean };
type Out = { status: number; body: string; quotaHit: boolean };

const BUSY_MESSAGE = 'Uydu servisi şu an yoğun, biraz sonra tekrar dene.';
const TABLE = 'satellite_response_cache';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const als = new AsyncLocalStorage<Ctx>();
const originalFetch = globalThis.fetch.bind(globalThis);
let patched = false;

function patchFetch() {
  if (patched) return;
  patched = true;
  globalThis.fetch = (async (input: any, init?: any) => {
    const res = await originalFetch(input, init);
    try {
      const url = typeof input === 'string'
        ? input
        : input instanceof URL ? input.href : String(input?.url ?? '');
      if (url.includes('dataspace.copernicus.eu') && (res.status === 403 || res.status === 429)) {
        const ctx = als.getStore();
        if (ctx) ctx.quotaHit = true;
      }
    } catch { /* yoksay */ }
    return res;
  }) as typeof fetch;
}

function stable(value: any): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`;
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function userIdFrom(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const part = token.split('.')[1];
  if (!part) return 'anon';
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')));
    return typeof payload?.sub === 'string' && payload.sub ? payload.sub : 'anon';
  } catch {
    return 'anon';
  }
}

const restHeaders = () => ({
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
});

async function readCache(key: string) {
  if (!SUPABASE_URL || !SERVICE_KEY) return null;
  try {
    const res = await originalFetch(
      `${SUPABASE_URL}/rest/v1/${TABLE}?cache_key=eq.${key}&select=payload,fresh_until,created_at`,
      { headers: restHeaders() },
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch {
    return null;
  }
}

async function writeCache(key: string, slug: string, userId: string, payload: unknown, ttlSeconds: number) {
  if (!SUPABASE_URL || !SERVICE_KEY || ttlSeconds <= 0) return;
  try {
    const res = await originalFetch(`${SUPABASE_URL}/rest/v1/${TABLE}?on_conflict=cache_key`, {
      method: 'POST',
      headers: { ...restHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        cache_key: key,
        function_slug: slug,
        user_id: userId,
        payload,
        fresh_until: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        created_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) console.warn(`[cache:${slug}] yazılamadı`, res.status, (await res.text()).slice(0, 200));
  } catch (error) {
    console.warn(`[cache:${slug}] yazma hatası`, error);
  }
}

const fromCache = (row: any, stale: boolean) =>
  new Response(
    JSON.stringify({
      ...(row.payload ?? {}),
      cached: true,
      stale,
      cachedAt: row.created_at,
    }),
    { status: 200, headers: cors },
  );

const raw = (out: Out) => new Response(out.body, { status: out.status, headers: cors });

const inflight = new Map<string, Promise<Out>>();

export const HOUR = 3600;
export const DAY = 86400;

export function withSatelliteCache(
  slug: string,
  ttlSeconds: (body: any) => number,
  handler: (req: Request) => Promise<Response>,
) {
  patchFetch();

  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return handler(req);

    const text = await req.text();
    const rebuild = () => new Request(req.url, { method: 'POST', headers: req.headers, body: text });

    let body: any = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      return handler(rebuild());
    }

    const userId = userIdFrom(req);
    const key = await sha256(`${slug}|${userId}|${stable(body)}`);
    const cached = await readCache(key);

    if (cached && Date.parse(cached.fresh_until) > Date.now()) {
      return fromCache(cached, false);
    }

    let pending = inflight.get(key);
    if (!pending) {
      pending = (async () => {
        const ctx: Ctx = { quotaHit: false };
        const res = await als.run(ctx, () => handler(rebuild()));
        return { status: res.status, body: await res.text(), quotaHit: ctx.quotaHit };
      })();
      inflight.set(key, pending);
      pending.finally(() => inflight.delete(key)).catch(() => {});
    }

    let out: Out;
    try {
      out = await pending;
    } catch (error) {
      console.error(`[cache:${slug}] handler hatası`, error);
      out = { status: 500, body: '{}', quotaHit: false };
    }

    let parsed: any = null;
    try {
      parsed = JSON.parse(out.body);
    } catch { /* yoksay */ }

    const ok = out.status === 200 && parsed && parsed.success !== false && parsed.blocked !== true;

    if (ok && !out.quotaHit) {
      // noStore: kendi kalıcı kaydı olan yanıt burada ikinci kez saklanmaz.
      if (!parsed.noStore) await writeCache(key, slug, userId, parsed, ttlSeconds(body));
      return raw(out);
    }

    if (out.quotaHit || out.status >= 500) {
      if (cached) return fromCache(cached, true);
      if (ok) return raw(out); // eksik ama kullanılabilir sonuç; önbelleğe yazılmaz
      return new Response(
        JSON.stringify({
          success: false,
          code: 'satellite_service_busy',
          retryable: true,
          error: BUSY_MESSAGE,
          message: BUSY_MESSAGE,
        }),
        { status: 200, headers: cors },
      );
    }

    return raw(out);
  };
}
