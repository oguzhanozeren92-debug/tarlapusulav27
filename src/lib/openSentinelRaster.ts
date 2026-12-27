// Copernicus kotası dolduğunda kullanılan yedek: AWS'deki açık Sentinel-2 L2A arşivi (Earth Search).
// Aynı uydunun gerçek bantlarını okur; renk sınıfları ve maske, sunucudaki satellite-field-analysis ile aynıdır.
import { fromUrl } from 'geotiff';
import { findSentinel2Scenes, type EarthSearchScene, type Position } from '../services/earthSearchService';

export type Bounds = [number, number, number, number];
export type OpenNdvi = {
  sceneId: string; date: string; datetime: string; cloudCover: number | null; bbox: Bounds;
  average: number; min: number; max: number; valid: number; total: number;
  ndmi: number | null; ndre: number | null; gndvi: number | null; savi: number | null;
  ndviPixels: Uint8ClampedArray | null; colorPixels: Uint8ClampedArray | null; size: number;
};
type Band = { data: ArrayLike<number>; at: (x: number, y: number) => number };

/** Parselin dış halkaları (delikler nadir ve harita maskesinde ayrıca kesiliyor). */
export function outerRings(source: any): Position[][] {
  const g = source?.type === 'Feature' ? source.geometry : source?.geometry ?? source;
  if (g?.type === 'Polygon') return g.coordinates?.[0]?.length >= 3 ? [g.coordinates[0]] : [];
  if (g?.type === 'MultiPolygon') return (g.coordinates ?? []).map((p: any) => p?.[0]).filter((r: any) => r?.length >= 3);
  return [];
}
export function ringBounds(rings: Position[][]): Bounds {
  const xs = rings.flat().map((p) => p[0]); const ys = rings.flat().map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
function inside(x: number, y: number, rings: Position[][]) {
  return rings.some((ring) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  });
}

/** WGS84 → UTM (Snyder), metre. */
export function toUtm(lon: number, lat: number, zone: number): [number, number] {
  const a = 6378137; const e2 = 0.00669438; const k0 = 0.9996; const r = Math.PI / 180;
  const p = lat * r; const ep = e2 / (1 - e2);
  const n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2); const t = Math.tan(p) ** 2; const c = ep * Math.cos(p) ** 2;
  const A = Math.cos(p) * (lon - ((zone - 1) * 6 - 177)) * r;
  const m = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  return [
    k0 * n * (A + (1 - t + c) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep) * A ** 5 / 120) + 500000,
    k0 * (m + n * Math.tan(p) * (A * A / 2 + (5 - t + 9 * c + 4 * c * c) * A ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * ep) * A ** 6 / 720)) + (lat < 0 ? 1e7 : 0),
  ];
}

const BAD_SCL = new Set([0, 1, 3, 8, 9, 10, 11]);
/** Sunucudaki beş NDVI rengiyle aynı sınırlar. */
export function ndviRgb(v: number): [number, number, number] {
  if (v < 0.20) return [230, 26, 20];
  if (v < 0.35) return [245, 110, 26];
  if (v < 0.50) return [242, 194, 31];
  if (v < 0.65) return [112, 191, 61];
  return [13, 122, 46];
}

async function readBand(url: string, box: Bounds, samples?: number): Promise<{ bands: Band[]; zone: number }> {
  const image = await (await fromUrl(url)).getImage();
  const zone = Number(image.getGeoKeys()?.ProjectedCSTypeGeoKey) % 100;
  const [ox, oy] = image.getOrigin(); const res = Math.abs(image.getResolution()[0]);
  const x0 = Math.max(0, Math.floor((box[0] - ox) / res) - 1); const x1 = Math.min(image.getWidth(), Math.ceil((box[2] - ox) / res) + 1);
  const y0 = Math.max(0, Math.floor((oy - box[3]) / res) - 1); const y1 = Math.min(image.getHeight(), Math.ceil((oy - box[1]) / res) + 1);
  if (x1 <= x0 || y1 <= y0) throw new Error('Parsel bu uydu karesinin dışında.');
  const rasters = await image.readRasters({ window: [x0, y0, x1, y1], ...(samples ? { samples: Array.from({ length: samples }, (_, i) => i) } : {}) }) as unknown as ArrayLike<number>[];
  const w = x1 - x0; const h = y1 - y0;
  return {
    zone,
    bands: Array.from({ length: samples ?? 1 }, (_, i) => ({
      data: rasters[i],
      at: (x: number, y: number) => {
        const c = Math.floor((x - ox) / res) - x0; const r = Math.floor((oy - y) / res) - y0;
        return c < 0 || r < 0 || c >= w || r >= h ? NaN : Number(rasters[i][r * w + c]);
      },
    })),
  };
}
const ratio = (a: number, b: number) => (a + b === 0 ? NaN : (a - b) / (a + b));

/** Tek uydu karesini okur. Parselin en az onda biri bulutsuz değilse null döner. */
export async function readOpenScene(scene: EarthSearchScene, rings: Position[][], mode: 'full' | 'stats' = 'full'): Promise<OpenNdvi | null> {
  const a = scene.assets; const href = (k: string) => a?.[k]?.href ?? null;
  if (!scene.redUrl || !scene.nirUrl || !scene.sclUrl) return null;
  const zone = Number(/_(\d{1,2})[A-Z]{3}_/.exec(scene.id)?.[1] ?? NaN) || Math.floor((rings[0][0][0] + 180) / 6) + 1;
  const bbox = ringBounds(rings);
  const corners = [[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[0], bbox[3]], [bbox[2], bbox[3]]].map(([x, y]) => toUtm(x, y, zone));
  const box: Bounds = [Math.min(...corners.map((c) => c[0])), Math.min(...corners.map((c) => c[1])), Math.max(...corners.map((c) => c[0])), Math.max(...corners.map((c) => c[1]))];
  const need = async (url: string) => (await readBand(url, box)).bands[0];
  const maybe = async (key: string) => { const u = mode === 'full' ? href(key) : null; try { return u ? await need(u) : null; } catch { return null; } };
  const [red, nir, scl, green, re1, swir, rgb] = await Promise.all([
    need(scene.redUrl), need(scene.nirUrl), need(scene.sclUrl), maybe('green'), maybe('rededge1'), maybe('swir16'),
    mode === 'full' && href('visual') ? readBand(href('visual')!, box, 3).then((r) => r.bands).catch(() => null) : null,
  ]);
  // Arşiv 04.00+ kaymasını çoğu karede zaten çıkarmış; çıkarmadığı karede burada çıkarılır.
  const off = scene.boaOffsetApplied === false && Number(scene.processingBaseline ?? 0) >= 4 ? 1000 : 0;
  const refl = (b: Band | null, x: number, y: number) => (b ? Math.max(0, b.at(x, y) - off) / 10000 : NaN);

  // Sayılar 10 m'lik uydu hücrelerinin merkezinde; çok küçük parselde 2,5 m örnekleme.
  const ringsUtm = rings.map((r) => r.map(([x, y]) => toUtm(x, y, zone)));
  const measure = (step: number) => {
    const sum = { n: 0, total: 0, ndvi: 0, min: 1, max: -1, ndmi: 0, ndre: 0, gndvi: 0, savi: 0, m: 0, r: 0, g: 0 };
    const start = (v: number) => Math.floor(v / 10) * 10 + step / 2;
    for (let y = start(box[1]); y < box[3]; y += step) for (let x = start(box[0]); x < box[2]; x += step) {
      if (!inside(x, y, ringsUtm)) continue;
      sum.total += 1;
      if (!(scl.at(x, y) >= 0) || BAD_SCL.has(scl.at(x, y)) || !(red.at(x, y) > 0 || nir.at(x, y) > 0)) continue;
      const R = refl(red, x, y); const N = refl(nir, x, y); const v = ratio(N, R);
      if (!Number.isFinite(v)) continue;
      sum.n += 1; sum.ndvi += v; sum.min = Math.min(sum.min, v); sum.max = Math.max(sum.max, v); sum.savi += (1.5 * (N - R)) / (N + R + 0.5);
      const add = (b: Band | null, key: 'ndmi' | 'ndre' | 'gndvi', count: 'm' | 'r' | 'g') => { const q = ratio(N, refl(b, x, y)); if (b && Number.isFinite(q)) { sum[key] += q; sum[count] += 1; } };
      add(swir, 'ndmi', 'm'); add(re1, 'ndre', 'r'); add(green, 'gndvi', 'g');
    }
    return sum;
  };
  let s = measure(10); if (s.total < 30) s = measure(2.5);
  if (!s.n || s.n / s.total < 0.1) return null;

  const size = 512;
  const out: OpenNdvi = {
    sceneId: scene.id, date: scene.datetime.slice(0, 10), datetime: scene.datetime, cloudCover: scene.cloudCover, bbox,
    average: s.ndvi / s.n, min: s.min, max: s.max, valid: s.n, total: s.total, savi: s.savi / s.n,
    ndmi: s.m ? s.ndmi / s.m : null, ndre: s.r ? s.ndre / s.r : null, gndvi: s.g ? s.gndvi / s.g : null,
    ndviPixels: null, colorPixels: null, size,
  };
  if (mode === 'stats') return out;
  out.ndviPixels = new Uint8ClampedArray(size * size * 4);
  if (rgb) out.colorPixels = new Uint8ClampedArray(size * size * 4);
  for (let r = 0; r < size; r += 1) {
    const lat = bbox[3] - ((r + 0.5) / size) * (bbox[3] - bbox[1]);
    for (let c = 0; c < size; c += 1) {
      const lon = bbox[0] + ((c + 0.5) / size) * (bbox[2] - bbox[0]);
      if (!inside(lon, lat, rings)) continue;
      const [x, y] = toUtm(lon, lat, zone); const cls = scl.at(x, y);
      if (!(cls >= 0) || BAD_SCL.has(cls)) continue;
      const v = ratio(refl(nir, x, y), refl(red, x, y)); const i = (r * size + c) * 4;
      if (Number.isFinite(v)) { out.ndviPixels.set(ndviRgb(v), i); out.ndviPixels[i + 3] = 255; }
      if (rgb && out.colorPixels) { out.colorPixels.set(rgb.map((b) => b.at(x, y)), i); out.colorPixels[i + 3] = 255; }
    }
  }
  return out;
}

/** Bir karede bütün bölgenin en çok bu kadarı bulutlu olabilir; parselin kendisi ayrıca sınıf haritasından bakılır. */
export const MAX_SCENE_CLOUD = 60;
const CLEAR = 0.6; // kullanılabilir
const FULL = 0.9; // tarla neredeyse tam görünüyor; önce bunlar seçilir
const probes = new Map<string, Promise<number>>();

/** Parselin bulutsuz ve karsız payı (0–1). Yalnız küçük sınıf haritasını okur; ağ hatasında -1. */
export function clearShare(scene: EarthSearchScene, rings: Position[][]): Promise<number> {
  const key = `${scene.id}|${ringBounds(rings).join(',')}`; const known = probes.get(key); if (known) return known;
  const job = (async () => {
    if (!scene.sclUrl) return 0;
    const zone = Number(/_(\d{1,2})[A-Z]{3}_/.exec(scene.id)?.[1] ?? NaN) || Math.floor((rings[0][0][0] + 180) / 6) + 1;
    const utm = rings.map((r) => r.map(([x, y]) => toUtm(x, y, zone))); const box = ringBounds(utm);
    const scl = (await readBand(scene.sclUrl, box)).bands[0];
    const step = Math.max(2.5, Math.min(20, (box[2] - box[0]) / 12, (box[3] - box[1]) / 12)); let n = 0; let ok = 0;
    for (let y = box[1] + step / 2; y < box[3]; y += step) for (let x = box[0] + step / 2; x < box[2]; x += step) {
      if (!inside(x, y, utm)) continue;
      n += 1; if (scl.at(x, y) >= 0 && !BAD_SCL.has(scl.at(x, y))) ok += 1;
    }
    return n ? ok / n : 0;
  })().catch(() => { probes.delete(key); return -1; });
  probes.set(key, job); return job;
}

/** En yeniden eskiye, parseli açık gösteren kareler. Yeterince bulununca durur. */
export async function clearScenes(scenes: EarthSearchScene[], rings: Position[][], want = Infinity): Promise<Array<{ scene: EarthSearchScene; share: number }>> {
  const seen: Array<{ scene: EarthSearchScene; share: number }> = [];
  for (let i = 0; i < scenes.length; i += 6) {
    const part = scenes.slice(i, i + 6); const shares = await Promise.all(part.map((s) => clearShare(s, rings)));
    part.forEach((scene, k) => seen.push({ scene, share: shares[k] }));
    if (seen.filter((x) => x.share >= FULL).length >= want) break;
  }
  if (seen.length && seen.every((x) => x.share < 0)) throw new Error('Uydu arşivine ulaşılamadı.');
  return seen;
}

/** Parseli açık gösteren en yeni kare. Kışın kar ve bulut uzun sürebildiği için 45 günde yoksa 150 güne bakar. */
export async function latestOpenNdvi(geometry: unknown, options: { date?: string } = {}): Promise<OpenNdvi | null> {
  const rings = outerRings(geometry);
  if (!rings.length) throw new Error('Tarla sınırı okunamadı.');
  let failed: unknown = null; let partial: Array<{ scene: EarthSearchScene; share: number }> = [];
  for (const daysBack of options.date ? [0] : [45, 150]) {
    const scenes = await findSentinel2Scenes({ ring: rings[0], date: options.date, daysBack, maxCloudCover: options.date ? 100 : MAX_SCENE_CLOUD, limit: 60 });
    const seen = await clearScenes(scenes, rings, options.date ? Infinity : 2);
    partial = seen.filter((x) => x.share >= 0.1 && x.share < CLEAR);
    const open = seen.filter((x) => x.share >= CLEAR); open.sort((a, b) => (options.date ? b.share - a.share : Number(b.share >= FULL) - Number(a.share >= FULL)));
    for (const { scene } of open) {
      try { const r = await readOpenScene(scene, rings); if (r) return r; } catch (error) { failed = error; }
    }
  }
  // Hiç açık gün yoksa parselin bir bölümünü gösteren en iyi kare.
  for (const { scene } of partial.sort((a, b) => b.share - a.share).slice(0, 2)) {
    try { const r = await readOpenScene(scene, rings); if (r) return r; } catch (error) { failed = error; }
  }
  if (failed) throw failed;
  return null;
}
