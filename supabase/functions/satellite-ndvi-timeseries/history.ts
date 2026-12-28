// Geçmiş uydu resimleri: açık Sentinel-2 arşivinden (kotasız) bir kez üretilir, tarla klasöründe saklanır.
// Telefona yalnız küçük resim gider; aynı gün ikinci kez hesaplanmaz.
import { fromUrl } from 'npm:geotiff@2.1.3';
import { inRing, makeGrid, polygons, readWindow, toUtm, type Geometry } from './zones.ts';

const STAC = 'https://earth-search.aws.element84.com/v1/search';
const BUCKET = 'field-map-layers';
const LIST_NAMESPACE = 'history-dates-v1';
const DAY = 86_400_000;
const SIZE = 320;
const BATCH = 24;
const BAD_SCL = new Set([0, 1, 3, 8, 9, 10, 11]);
type Scene = { id: string; date: string; zone: number; offset: number; red: string; nir: string; scl: string };
type Open = (url: string) => Promise<any>;
const open: Open = (url) => fromUrl(url);

/** Uygulamadaki shapeKey ile aynı olmalı: sınır değişirse eski resim kullanılmaz. */
export function shapeKey(geometry: Geometry) {
  const text = JSON.stringify(geometry.coordinates);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
const box = (g: Geometry) => {
  const pts = polygons(g).flatMap((p) => p[0]);
  const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
};

async function search(g: Geometry, from: string, to: string, cloud: number): Promise<Scene[]> {
  const res = await fetch(STAC, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      collections: ['sentinel-2-l2a'], bbox: box(g), datetime: `${from}T00:00:00Z/${to}T23:59:59Z`, limit: 100,
      query: { 'eo:cloud_cover': { lte: cloud } }, sortby: [{ field: 'properties.datetime', direction: 'desc' }],
      fields: { include: ['id', 'properties.datetime', 'properties.earthsearch:boa_offset_applied', 'properties.s2:processing_baseline', 'assets.red.href', 'assets.nir.href', 'assets.scl.href'], exclude: ['geometry', 'links'] },
    }),
  });
  if (!res.ok) throw new Error(`Görüntü arşivi ${res.status}`);
  return ((await res.json()).features ?? []).flatMap((f: any): Scene[] => {
    const a = f.assets ?? {}, p = f.properties ?? {}, zone = Number(/_(\d{1,2})[A-Z]{3}_/.exec(f.id)?.[1]);
    if (!zone || ![a.red, a.nir, a.scl].every((v) => String(v?.href ?? '').startsWith('https://'))) return [];
    return [{
      id: f.id, date: String(p.datetime).slice(0, 10), zone,
      offset: p['earthsearch:boa_offset_applied'] || Number(p['s2:processing_baseline'] ?? 0) < 4 ? 0 : 1000,
      red: a.red.href, nir: a.nir.href, scl: a.scl.href,
    }];
  });
}

/** Tarlanın bulutsuz ve karsız payı; kare tarlayı tam kapsamıyorsa 0. */
async function clearShare(s: Scene, g: Geometry) {
  const grid = makeGrid(g, 32600 + s.zone);
  const scl = await readWindow(open, s.scl, grid, 20).catch((e) => { if (/kapsamıyor/.test(String(e?.message))) return null; throw e; });
  if (!scl) return { share: 0, grid, scl };
  let ok = 0;
  for (let i = 0; i < grid.mask.length; i++) if (grid.mask[i] && !BAD_SCL.has(scl[(Math.floor(i / grid.width) >> 1) * (grid.width / 2) + ((i % grid.width) >> 1)])) ok++;
  return { share: grid.count ? ok / grid.count : 0, grid, scl };
}

/** Uygulamadaki beş NDVI rengi; 0 saydam. */
const PALETTE = [0, 0, 0, 230, 26, 20, 245, 110, 26, 242, 194, 31, 112, 191, 61, 13, 122, 46];
const level = (v: number) => (v < 0.2 ? 1 : v < 0.35 ? 2 : v < 0.5 ? 3 : v < 0.65 ? 4 : 5);

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function chunk(name: string, data: Uint8Array) {
  const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer);
  view.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i); out.set(data, 8);
  let c = 0xffffffff; for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  view.setUint32(data.length + 8, (c ^ 0xffffffff) >>> 0); return out;
}
export async function indexedPng(pixels: Uint8Array, size: number) {
  const raw = new Uint8Array((size + 1) * size);
  for (let r = 0; r < size; r++) raw.set(pixels.subarray(r * size, (r + 1) * size), r * (size + 1) + 1);
  const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const head = new Uint8Array(13), view = new DataView(head.buffer); view.setUint32(0, size); view.setUint32(4, size); head[8] = 8; head[9] = 3;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', new Uint8Array(PALETTE)), chunk('tRNS', new Uint8Array([0, 255, 255, 255, 255, 255])), chunk('IDAT', packed), chunk('IEND', new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Seçilen günün NDVI resmi; tarla o gün görünmüyorsa null. */
export async function makeImage(g: Geometry, date: string): Promise<Uint8Array | null> {
  const scenes = await search(g, date, date, 100);
  const seen = await Promise.all(scenes.slice(0, 4).map(async (s) => ({ s, ...(await clearShare(s, g)) })));
  const best = seen.sort((a, b) => b.share - a.share)[0];
  if (!best?.scl || best.share < 0.1) return null;
  const { s, grid, scl } = best;
  const [red, nir] = await Promise.all([readWindow(open, s.red, grid, 10), readWindow(open, s.nir, grid, 10)]);
  const [w, south, e, north] = box(g), polys = polygons(g), pixels = new Uint8Array(SIZE * SIZE);
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const lon = w + ((c + 0.5) / SIZE) * (e - w), lat = north - ((r + 0.5) / SIZE) * (north - south);
    if (!polys.some((p) => inRing(lon, lat, p[0]) && !p.slice(1).some((hole) => inRing(lon, lat, hole)))) continue;
    const [x, y] = toUtm(lat, lon, s.zone), col = Math.floor((x - grid.x0) / 10), row = Math.floor((grid.y0 - y) / 10);
    if (col < 0 || row < 0 || col >= grid.width || row >= grid.height || BAD_SCL.has(scl[(row >> 1) * (grid.width / 2) + (col >> 1)])) continue;
    const i = row * grid.width + col, R = Math.max(0, red[i] - s.offset), N = Math.max(0, nir[i] - s.offset);
    if (R + N > 0) pixels[r * SIZE + c] = level((N - R) / (N + R));
  }
  return indexedPng(pixels, SIZE);
}

export type DateState = { dates: string[]; checkedAt: string; /** Bu günden eskisine henüz bakılmadı. */ olderFrom: string | null };
/** Yalnız tarlanın göründüğü günler. Her çağrıda en çok 24 kareye bakılır; kalanı `olderFrom` ile sürer. */
export async function findDates(g: Geometry, old: DateState | null, now = Date.now()): Promise<DateState> {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10), oldest = day(now - 180 * DAY);
  // Önce yeni günler (geç düşen kareler için 6 gün pay), yeni gün işi yoksa geçmişin kalanı.
  const fresh = !old || now - Date.parse(old.checkedAt) > DAY / 2;
  const from = old && fresh ? day(Date.parse(old.checkedAt) - 6 * DAY) : oldest;
  const to = fresh ? day(now) : old!.olderFrom!;
  const scenes = await search(g, from < oldest ? oldest : from, to, 60);
  const part = scenes.slice(0, BATCH), good: string[] = [];
  for (let i = 0; i < part.length; i += 8) {
    const shares = await Promise.all(part.slice(i, i + 8).map((s) => clearShare(s, g).then((r) => r.share)));
    shares.forEach((share, k) => { if (share >= 0.6) good.push(part[i + k].date); });
  }
  const cut = scenes.length > part.length ? part[part.length - 1].date : null;
  return {
    dates: [...new Set([...(old?.dates ?? []), ...good])].filter((d) => d >= oldest).sort().reverse(),
    checkedAt: fresh ? new Date(now).toISOString() : old!.checkedAt,
    olderFrom: old && fresh ? cut ?? old.olderFrom : cut,
  };
}

async function dateState(db: any, field: any, geometry: Geometry): Promise<DateState> {
  const key = `${field.id}:${shapeKey(geometry)}`;
  const { data } = await db.from('field_map_layer_cache').select('payload')
    .eq('user_id', field.user_id).eq('field_id', field.id).eq('namespace', LIST_NAMESPACE).eq('cache_key', key).maybeSingle();
  let state = (data?.payload?.checkedAt ? data.payload : null) as DateState | null;
  if (!state || state.olderFrom || Date.now() - Date.parse(state.checkedAt) > DAY / 2) {
    try {
      state = await findDates(geometry, state);
    } catch (error) {
      if (!state) throw error;
      console.warn('[history] liste', error); return { ...state, olderFrom: null };
    }
    const now = new Date();
    const { error } = await db.from('field_map_layer_cache').upsert({
      user_id: field.user_id, field_id: field.id, namespace: LIST_NAMESPACE, cache_key: key, payload: state,
      saved_at: now.toISOString(), updated_at: now.toISOString(), expires_at: new Date(now.getTime() + 365 * DAY).toISOString(),
    }, { onConflict: 'user_id,field_id,namespace,cache_key' });
    if (error) console.warn('[history] kayıt', error.message);
  }
  return state;
}
export async function historyDates(db: any, field: any, geometry: Geometry) {
  const state = await dateState(db, field, geometry);
  return { success: true, dates: state.dates, more: Boolean(state.olderFrom) };
}

const SERIES_NAMESPACE = 'history-series-v1';
const SERIES_GAP = 5 * DAY;
const SERIES_BATCH = 4;
/** gün → [ortalama, en az, en çok, hücre sayısı, görünen hücre]; ölçülemeyen gün null. */
type Stats = Record<string, [number, number, number, number, number] | null>;

/** Henüz ölçülmemiş günler, yeniden eskiye. En yeni gün hep dahil; aralarda en az 5 gün olur. */
export function pendingDays(dates: string[], done: string[]): string[] {
  const taken = done.map((d) => Date.parse(d)), out: string[] = [];
  dates.forEach((d, i) => {
    const t = Date.parse(d);
    if (done.includes(d) || (i > 0 && taken.some((x) => Math.abs(x - t) < SERIES_GAP))) return;
    taken.push(t); out.push(d);
  });
  return out;
}

export async function dayStats(g: Geometry, date: string): Promise<Stats[string]> {
  const scenes = await search(g, date, date, 100);
  const seen = await Promise.all(scenes.slice(0, 4).map(async (s) => ({ s, ...(await clearShare(s, g)) })));
  const best = seen.sort((a, b) => b.share - a.share)[0];
  if (!best?.scl || best.share < 0.1) return null;
  const { s, grid, scl } = best;
  const [red, nir] = await Promise.all([readWindow(open, s.red, grid, 10), readWindow(open, s.nir, grid, 10)]);
  let n = 0, sum = 0, min = 1, max = -1;
  for (let i = 0; i < grid.mask.length; i++) {
    if (!grid.mask[i] || BAD_SCL.has(scl[(Math.floor(i / grid.width) >> 1) * (grid.width / 2) + ((i % grid.width) >> 1)])) continue;
    const R = Math.max(0, red[i] - s.offset), N = Math.max(0, nir[i] - s.offset);
    if (R + N === 0) continue;
    const v = (N - R) / (N + R); n++; sum += v; min = Math.min(min, v); max = Math.max(max, v);
  }
  const r = (v: number) => Number(v.toFixed(4));
  return n ? [r(sum / n), r(min), r(max), grid.count, n] : null;
}

/** 180 günlük NDVI serisi: her gün bir kez ölçülür. `more` doğruysa eski günlerin ölçümü sürüyor. */
export async function historySeries(db: any, field: any, geometry: Geometry) {
  const state = await dateState(db, field, geometry);
  const key = `${field.id}:${shapeKey(geometry)}`;
  const read = async (): Promise<Stats> => (await db.from('field_map_layer_cache').select('payload')
    .eq('user_id', field.user_id).eq('field_id', field.id).eq('namespace', SERIES_NAMESPACE).eq('cache_key', key).maybeSingle()).data?.payload?.stats ?? {};
  let stats = await read();
  const todo = pendingDays(state.dates, Object.keys(stats)), now = todo.slice(0, SERIES_BATCH);
  if (now.length) {
    const made = await Promise.all(now.map((d) => dayStats(geometry, d)));
    // Aynı anda gelen başka bir isteğin ölçtüğü günler kaybolmasın diye yeniden okunup birleştirilir.
    stats = { ...(await read()), ...Object.fromEntries(now.map((d, i) => [d, made[i]])) };
    const oldest = new Date(Date.now() - 190 * DAY).toISOString().slice(0, 10), at = new Date();
    for (const d of Object.keys(stats)) if (d < oldest) delete stats[d];
    const { error } = await db.from('field_map_layer_cache').upsert({
      user_id: field.user_id, field_id: field.id, namespace: SERIES_NAMESPACE, cache_key: key, payload: { stats },
      saved_at: at.toISOString(), updated_at: at.toISOString(), expires_at: new Date(at.getTime() + 365 * DAY).toISOString(),
    }, { onConflict: 'user_id,field_id,namespace,cache_key' });
    if (error) console.warn('[history] seri', error.message);
  }
  const points = Object.entries(stats).flatMap(([date, s]) => (s ? [{ date, average: s[0], min: s[1], max: s[2], sampleCount: s[3], noDataCount: s[3] - s[4] }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { points, more: Boolean(state.olderFrom) || todo.length > now.length };
}

/** İstekteki sınır kullanıcının kayıtlı tarlasıysa o tarla (köşeler ~10 cm içinde aynı). */
export function sameShape(a: any, b: any): boolean {
  if (!a?.coordinates || !b?.coordinates) return false;
  const x = (a.coordinates as any[]).flat(Infinity).map(Number), y = (b.coordinates as any[]).flat(Infinity).map(Number);
  return x.length > 5 && x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < 1e-6);
}

export async function historyImage(db: any, field: any, geometry: Geometry, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || Date.parse(date) > Date.now()) return { success: false, code: 'invalid_date' };
  const path = `${field.user_id}/${field.id}/history-ndvi/${shapeKey(geometry)}/${date}.png`;
  const { data: saved } = await db.storage.from(BUCKET).download(path);
  let png = saved?.size ? new Uint8Array(await saved.arrayBuffer()) : null;
  if (!png) {
    png = await makeImage(geometry, date);
    if (!png) return { success: false, code: 'field_hidden' };
    const { error } = await db.storage.from(BUCKET).upload(path, png, { upsert: true, contentType: 'image/png', cacheControl: '31536000' });
    if (error) console.warn('[history] resim', error.message);
  }
  let text = ''; for (let i = 0; i < png.length; i += 8192) text += String.fromCharCode(...png.subarray(i, i + 8192));
  return { success: true, date, image: `data:image/png;base64,${btoa(text)}` };
}
