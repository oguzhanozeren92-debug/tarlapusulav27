import {
  createClient,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { satelliteAwareFetch } from './services/satelliteServiceStatus';

const env = import.meta.env;

/*
  Önce Vite .env değerlerini kullanır.
  .env yoksa TarlaPusula'nın kendi publishable
  Supabase bilgilerine fallback yapar.
*/
const DEFAULT_SUPABASE_URL =
  'https://xwyfidtktauxivsosmex.supabase.co';

const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_Ans_S4Zx2A1LXLT7FMfEZA_h-n-kfu_';

const rawSupabaseUrl = String(
  env.VITE_SUPABASE_URL ||
    env.VITE_SUPABASE_PROJECT_URL ||
    DEFAULT_SUPABASE_URL,
).trim();

export const supabaseProjectUrl = rawSupabaseUrl
  .replace(/\/rest\/v1\/?$/i, '')
  .replace(/\/+$/, '');

export const supabasePublishableKey = String(
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_KEY ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY,
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseProjectUrl && supabasePublishableKey,
);

export const supabaseConfigError = !supabaseProjectUrl
  ? 'Supabase URL bulunamadı.'
  : !supabasePublishableKey
    ? 'Supabase publishable key bulunamadı.'
    : '';

/*
  KOTA TASARRUFU (Aralık 2026)
  Supabase ücretsiz planında log ve egress kotası, uygulamanın aynı veriyi
  kısa aralıklarla tekrar tekrar istemesi yüzünden aşılıyordu.
  1) REST GET önbelleği: aynı GET isteği 30 sn içinde tekrar gelirse ağa
     çıkmadan son yanıt verilir; aynı anda giden eş istekler tek isteğe iner.
     Bir tabloya yazma (POST/PATCH/PUT/DELETE) olunca o tablonun önbelleği
     hemen silinir, böylece kullanıcı kendi değişikliğini anında görür.
  2) auth.getUser önbelleği: aşağıda istemci oluşturulduktan sonra.
*/
const REST_GET_CACHE_TTL_MS = 30_000;
const REST_GET_CACHE_MAX = 250;

type RestCacheEntry = {
  at: number;
  table: string;
  status: number;
  statusText: string;
  headers: [string, string][];
  body: ArrayBuffer;
};

const restGetCache = new Map<string, RestCacheEntry>();
const restGetInflight = new Map<string, Promise<RestCacheEntry | null>>();

function requestUrlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return (input as Request).url;
}

function headerValue(
  headers: HeadersInit | undefined,
  name: string,
): string {
  if (!headers) return '';
  const lower = name.toLowerCase();
  if (headers instanceof Headers) return headers.get(name) ?? '';
  if (Array.isArray(headers)) {
    const found = headers.find(([key]) => key.toLowerCase() === lower);
    return found ? String(found[1]) : '';
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return String(value);
  }
  return '';
}

function restTableOf(url: string): string | null {
  const match = /\/rest\/v1\/([^/?#]+)/.exec(url);
  if (!match) return null;
  // RPC çağrıları (rpc/...) önbelleğe alınmaz.
  if (match[1] === 'rpc') return null;
  return match[1];
}

function invalidateRestTable(table: string) {
  for (const [key, entry] of restGetCache) {
    if (entry.table === table) restGetCache.delete(key);
  }
}

export function clearRestGetCache() {
  restGetCache.clear();
}

function responseFromEntry(entry: RestCacheEntry): Response {
  return new Response(entry.body.slice(0), {
    status: entry.status,
    statusText: entry.statusText,
    headers: entry.headers,
  });
}

const cachingFetch: typeof fetch = async (input, init) => {
  const url = requestUrlOf(input);
  const table = restTableOf(url);
  const method = String(
    init?.method ?? (input instanceof Request ? input.method : 'GET'),
  ).toUpperCase();

  if (!table || input instanceof Request) {
    return satelliteAwareFetch(input, init);
  }

  if (method !== 'GET') {
    // Yazma (ve HEAD sayımları dahil GET dışı her şey) önbelleği atlar;
    // yazmalar ilgili tablonun önbelleğini temizler.
    if (method !== 'HEAD') invalidateRestTable(table);
    const response = await satelliteAwareFetch(input, init);
    if (method !== 'HEAD') invalidateRestTable(table);
    return response;
  }

  const headers = init?.headers;
  const key = [
    url,
    headerValue(headers, 'authorization'),
    headerValue(headers, 'accept'),
    headerValue(headers, 'prefer'),
    headerValue(headers, 'range'),
    headerValue(headers, 'accept-profile'),
  ].join('|');

  const cached = restGetCache.get(key);
  if (cached && Date.now() - cached.at < REST_GET_CACHE_TTL_MS) {
    return responseFromEntry(cached);
  }

  // İptal sinyali olan istekler paylaşılmaz; bir çağıranın iptali diğerini bozmasın.
  if (!init?.signal) {
    const pending = restGetInflight.get(key);
    if (pending) {
      const entry = await pending;
      if (entry) return responseFromEntry(entry);
      return satelliteAwareFetch(input, init);
    }
  }

  const run = (async (): Promise<{ response: Response; entry: RestCacheEntry | null }> => {
    const response = await satelliteAwareFetch(input, init);
    if (!response.ok) return { response, entry: null };
    try {
      const body = await response.clone().arrayBuffer();
      const entry: RestCacheEntry = {
        at: Date.now(),
        table,
        status: response.status,
        statusText: response.statusText,
        headers: (() => {
          const list: [string, string][] = [];
          response.headers.forEach((value, name) => {
            if (!['content-length', 'content-encoding'].includes(name.toLowerCase())) {
              list.push([name, value]);
            }
          });
          return list;
        })(),
        body,
      };
      if (restGetCache.size >= REST_GET_CACHE_MAX) {
        const oldest = restGetCache.keys().next().value;
        if (oldest !== undefined) restGetCache.delete(oldest);
      }
      restGetCache.set(key, entry);
      return { response, entry };
    } catch {
      return { response, entry: null };
    }
  })();

  if (!init?.signal) {
    const entryPromise = run.then((r) => r.entry).catch(() => null);
    restGetInflight.set(key, entryPromise);
    void entryPromise.finally(() => {
      if (restGetInflight.get(key) === entryPromise) restGetInflight.delete(key);
    });
  }

  const { response } = await run;
  return response;
};

function installGetUserCache(client: SupabaseClient) {
  /*
    auth.getUser() her çağrıda Supabase Auth sunucusuna gider. Uygulamada 100+
    yerde çağrıldığı için günde binlerce gereksiz istek oluşuyordu.
    Burada aynı kullanıcı için sunucu doğrulaması 10 dakikada bir yapılır;
    arada yereldeki oturum kullanıcısı döner. Oturum değişince önbellek silinir.
    Veri güvenliği zaten sunucudaki RLS ile korunur.
  */
  const auth = client.auth as any;
  const originalGetUser = auth.getUser.bind(client.auth);
  const TTL_MS = 10 * 60_000;
  let verified: { userId: string; at: number } | null = null;
  let inflight: { userId: string; promise: Promise<any> } | null = null;

  auth.getUser = async (jwt?: string) => {
    if (jwt) return originalGetUser(jwt);

    let sessionUser: any = null;
    try {
      const { data } = await client.auth.getSession();
      sessionUser = data.session?.user ?? null;
    } catch {
      sessionUser = null;
    }

    if (!sessionUser?.id) return originalGetUser();

    if (
      verified &&
      verified.userId === sessionUser.id &&
      Date.now() - verified.at < TTL_MS
    ) {
      return { data: { user: sessionUser }, error: null };
    }

    if (inflight && inflight.userId === sessionUser.id) return inflight.promise;

    const promise = originalGetUser()
      .then((result: any) => {
        if (!result?.error && result?.data?.user?.id === sessionUser.id) {
          verified = { userId: sessionUser.id, at: Date.now() };
        } else {
          verified = null;
        }
        return result;
      })
      .finally(() => {
        if (inflight?.promise === promise) inflight = null;
      });

    inflight = { userId: sessionUser.id, promise };
    return promise;
  };

  client.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'USER_UPDATED') {
      verified = null;
      clearRestGetCache();
    }
  });
}

function createTarlaPusulaSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error(
      `TarlaPusula Supabase ayarları eksik: ${supabaseConfigError || 'bilinmeyen yapılandırma hatası'}`,
    );
  }

  try {
    const client = createClient(
      supabaseProjectUrl,
      supabasePublishableKey,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // Native OAuth web bridge must forward the PKCE authorization code to
          // the iOS app; the browser must not consume it first.
          detectSessionInUrl:
            typeof window === 'undefined' ||
            new URLSearchParams(window.location.search).get('tp_native_oauth') !== '1',
          flowType: 'pkce',
          storageKey: 'tarlapusula-auth',
        },
        global: { fetch: cachingFetch },
      },
    );

    installGetUserCache(client);

    console.log(
      'TarlaPusula Supabase bağlantısı hazır:',
      supabaseProjectUrl,
    );

    return client;
  } catch (error) {
    console.error(
      'Supabase istemcisi oluşturulamadı:',
      error,
    );

    throw error;
  }
}

/*
  Uygulamanın tamamı tek, geçerli Supabase istemcisi kullanır.
  Yapılandırma bozuksa null istemciyi uygulama boyunca taşımak yerine
  başlangıçta fail-fast davranırız.
*/
export const supabase: SupabaseClient = createTarlaPusulaSupabaseClient();
