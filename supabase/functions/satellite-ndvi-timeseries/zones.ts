// Tarlanın kalıcı güçlü/zayıf bölgeleri: son 6 yılın Sentinel-2 NDVI'ından (Element 84 / AWS açık arşivi).
// Copernicus kotası harcanmaz. Yöntem Waxwing'den esinlendi (MIT, github.com/Dozer3530/Waxwing):
// her yılın görüntüsü tarlanın kendi ortalamasına göre ölçeklenir, yıllar birleştirilir, alan üç bölgeye ayrılır.
type Ring = Array<[number, number]>;
export type Geometry = { type: 'Polygon' | 'MultiPolygon'; coordinates: any };
export type ZoneResult = {
  status: 'ready' | 'uniform' | 'too_small' | 'no_images';
  years: number[];
  /** Yıllar arasındaki ortalama benzerlik (−1…1); düşükse fark kalıcı değildir. */
  agreement: number | null;
  width: number; height: number;
  /** Satır satır hücreler: 0 tarla dışı, 1 zayıf, 2 orta, 3 güçlü. */
  cells: string;
  /** Izgaranın köşeleri [boylam, enlem]: sol üst, sağ üst, sağ alt, sol alt. */
  corners: Array<[number, number]>;
  areas: { weak: number; mid: number; strong: number };
  points: Array<{ n: number; zone: 1 | 2 | 3; lon: number; lat: number }>;
};
type Scene = { id: string; year: number; cloud: number; grid: string; offset: number; red: string; nir: string; scl: string };
export type Tiff = { getImage(): Promise<any> };

const STAC = 'https://earth-search.aws.element84.com/v1/search';
const PIXEL_DA = 0.1;
const MIN_PIXELS = 40;
const MIN_AGREEMENT = 0.4;

export function toUtm(lat: number, lon: number, zone: number): [number, number] {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep = e2 / (1 - e2);
  const p = (lat * Math.PI) / 180, l = ((lon - (zone * 6 - 183)) * Math.PI) / 180;
  const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p) ** 2, C = ep * c * c, A = l * c;
  const N = a / Math.sqrt(1 - e2 * s * s);
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  return [
    500000 + k0 * N * (A + ((1 - t + C) * A ** 3) / 6 + ((5 - 18 * t + t * t + 72 * C - 58 * ep) * A ** 5) / 120),
    k0 * (M + N * Math.tan(p) * ((A * A) / 2 + ((5 - t + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * t + t * t + 600 * C - 330 * ep) * A ** 6) / 720)),
  ];
}

/** UTM'den enlem/boylama: tarla küçüktür, birkaç Newton adımı santimetre altına iner. */
function fromUtm(x: number, y: number, zone: number, near: [number, number]): [number, number] {
  let [lon, lat] = near;
  for (let i = 0; i < 5; i++) {
    const [x0, y0] = toUtm(lat, lon, zone), [xl, yl] = toUtm(lat, lon + 1e-4, zone), [xp, yp] = toUtm(lat + 1e-4, lon, zone);
    const a = (xl - x0) / 1e-4, b = (xp - x0) / 1e-4, c = (yl - y0) / 1e-4, d = (yp - y0) / 1e-4, det = a * d - b * c;
    lon += (d * (x - x0) - b * (y - y0)) / det;
    lat += (a * (y - y0) - c * (x - x0)) / det;
  }
  return [Number(lon.toFixed(6)), Number(lat.toFixed(6))];
}

export const polygons = (g: Geometry): Ring[][] => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
export function inRing(x: number, y: number, ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Tahılda bitkinin en yeşil olduğu ilkbahar, diğer ürünlerde kuru yaz: otlar kurur, geriye asıl bitki kalır. */
export const seasonOf = (crop: string): [string, string] =>
  /buğday|bugday|arpa|yulaf|çavdar|cavdar|tritikale|nohut|mercimek|kanola/i.test(crop) ? ['04-20', '06-05'] : ['07-01', '09-10'];

async function findScenes(bbox: number[], [from, to]: [string, string], years: number[], fetcher: typeof fetch): Promise<Scene[]> {
  const perYear = await Promise.all(years.map(async (year): Promise<Scene[]> => {
    const res = await fetcher(STAC, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        collections: ['sentinel-2-l2a'], bbox, datetime: `${year}-${from}T00:00:00Z/${year}-${to}T23:59:59Z`, limit: 8,
        query: { 'eo:cloud_cover': { lt: 15 } }, sortby: [{ field: 'properties.eo:cloud_cover', direction: 'asc' }],
        fields: { include: ['id', 'properties.eo:cloud_cover', 'properties.earthsearch:boa_offset_applied', 'properties.s2:processing_baseline', 'assets.red.href', 'assets.nir.href', 'assets.scl.href'], exclude: ['geometry', 'links'] },
      }),
    });
    if (!res.ok) throw new Error(`Görüntü arşivi ${res.status}`);
    return ((await res.json()).features ?? []).flatMap((f: any): Scene[] => {
      const a = f.assets ?? {}, p = f.properties ?? {};
      if (![a.red, a.nir, a.scl].every((x) => String(x?.href ?? '').startsWith('https://'))) return [];
      return [{
        id: f.id, year, cloud: Number(p['eo:cloud_cover'] ?? 99), grid: String(f.id).split('_')[1] ?? '',
        offset: p['earthsearch:boa_offset_applied'] || Number(p['s2:processing_baseline'] ?? 0) < 4 ? 0 : 1000,
        red: a.red.href, nir: a.nir.href, scl: a.scl.href,
      }];
    });
  }));
  // Tarla iki uydu karesine birden düşebilir; ızgara aynı kalsın diye en çok yılı kapsayan kare kullanılır.
  const all = perYear.flat();
  const cover = new Map<string, Set<number>>();
  all.forEach((s) => cover.set(s.grid, (cover.get(s.grid) ?? new Set()).add(s.year)));
  const grid = [...cover].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0]?.[0];
  return all.filter((s) => s.grid === grid).sort((a, b) => a.cloud - b.cloud);
}

type Grid = { zone: number; x0: number; y0: number; width: number; height: number; mask: Uint8Array; count: number };
export function makeGrid(g: Geometry, epsg: number): Grid {
  const zone = epsg % 100;
  const polys = polygons(g).map((p) => p.map((ring) => ring.map(([lo, la]) => toUtm(la, lo, zone)) as Ring));
  const outer = polys.flatMap((p) => p[0]);
  const x0 = Math.floor(Math.min(...outer.map((p) => p[0])) / 20) * 20, y0 = Math.ceil(Math.max(...outer.map((p) => p[1])) / 20) * 20;
  const width = Math.ceil((Math.max(...outer.map((p) => p[0])) - x0) / 20) * 2, height = Math.ceil((y0 - Math.min(...outer.map((p) => p[1]))) / 20) * 2;
  const mask = new Uint8Array(width * height);
  let count = 0;
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const x = x0 + c * 10 + 5, y = y0 - r * 10 - 5;
    if (polys.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((hole) => inRing(x, y, hole)))) { mask[r * width + c] = 1; count++; }
  }
  return { zone, x0, y0, width, height, mask, count };
}

export async function readWindow(open: (url: string) => Promise<Tiff>, url: string, g: Grid, size: 10 | 20): Promise<ArrayLike<number>> {
  const img = await (await open(url)).getImage();
  const [ox, oy] = img.getOrigin();
  const c0 = Math.round((g.x0 - ox) / size), r0 = Math.round((oy - g.y0) / size), w = (g.width * 10) / size, h = (g.height * 10) / size;
  const [band] = await img.readRasters({ window: [c0, r0, c0 + w, r0 + h] });
  if (band.length !== w * h) throw new Error('Görüntü tarlayı tam kapsamıyor.');
  return band;
}

async function sceneScore(open: (url: string) => Promise<Tiff>, s: Scene, g: Grid): Promise<Float64Array | null> {
  const scl = await readWindow(open, s.scl, g, 20);
  const clear = (r: number, c: number) => [4, 5, 6, 7].includes(scl[(r >> 1) * (g.width / 2) + (c >> 1)]);
  let good = 0;
  for (let i = 0; i < g.mask.length; i++) if (g.mask[i] && clear(Math.floor(i / g.width), i % g.width)) good++;
  if (good < g.count * 0.97) return null;
  const [red, nir] = await Promise.all([readWindow(open, s.red, g, 10), readWindow(open, s.nir, g, 10)]);
  const nd = new Float64Array(g.mask.length);
  let sum = 0, sq = 0;
  for (let i = 0; i < nd.length; i++) {
    if (!g.mask[i]) continue;
    const r = Math.max(1, red[i] - s.offset), n = Math.max(1, nir[i] - s.offset);
    nd[i] = (n - r) / (n + r); sum += nd[i]; sq += nd[i] ** 2;
  }
  const mean = sum / g.count, sd = Math.sqrt(Math.max(1e-9, sq / g.count - mean * mean));
  for (let i = 0; i < nd.length; i++) nd[i] = g.mask[i] ? (nd[i] - mean) / sd : 0;
  return nd;
}

function smooth(v: Float64Array, g: Grid) {
  const out = new Float64Array(v.length);
  for (let r = 0; r < g.height; r++) for (let c = 0; c < g.width; c++) {
    if (!g.mask[r * g.width + c]) continue;
    let s = 0, n = 0;
    for (let y = Math.max(0, r - 1); y <= Math.min(g.height - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(g.width - 1, c + 1); x++) {
      const k = y * g.width + x;
      if (g.mask[k]) { s += v[k]; n++; }
    }
    out[r * g.width + c] = s / n;
  }
  return out;
}

/** Bölge sınırından en uzak hücreler: numune komşu bölgeyle karışmaz. */
function samplePoints(zone: Uint8Array, g: Grid, near: [number, number]): ZoneResult['points'] {
  const out: ZoneResult['points'] = [];
  for (const z of [1, 2, 3] as const) {
    const dist = new Float64Array(zone.length);
    const at = (r: number, c: number) => (r < 0 || c < 0 || r >= g.height || c >= g.width ? 0 : dist[r * g.width + c]);
    for (let r = 0; r < g.height; r++) for (let c = 0; c < g.width; c++) {
      if (zone[r * g.width + c] === z) dist[r * g.width + c] = Math.min(at(r - 1, c) + 1, at(r, c - 1) + 1, at(r - 1, c - 1) + 1.41, at(r - 1, c + 1) + 1.41);
    }
    for (let r = g.height - 1; r >= 0; r--) for (let c = g.width - 1; c >= 0; c--) {
      const k = r * g.width + c;
      if (dist[k]) dist[k] = Math.min(dist[k], at(r + 1, c) + 1, at(r, c + 1) + 1, at(r + 1, c + 1) + 1.41, at(r + 1, c - 1) + 1.41);
    }
    const apart = Math.max(3, Math.min(8, Math.sqrt(g.count) / 4));
    for (let k = 0; k < 3; k++) {
      let best = 0;
      dist.forEach((d, i) => { if (d > dist[best]) best = i; });
      if (dist[best] < 1.5 && k > 0) break;
      if (!dist[best]) break;
      const r = Math.floor(best / g.width), c = best % g.width;
      const [lon, lat] = fromUtm(g.x0 + c * 10 + 5, g.y0 - r * 10 - 5, g.zone, near);
      out.push({ n: out.length + 1, zone: z, lon, lat });
      dist.forEach((_, i) => { if (Math.hypot(Math.floor(i / g.width) - r, (i % g.width) - c) < apart) dist[i] = 0; });
    }
  }
  return out;
}

export async function computeZones(
  geometry: Geometry, crop: string, thisYear: number, open: (url: string) => Promise<Tiff>, fetcher: typeof fetch = fetch,
): Promise<ZoneResult> {
  const pts = polygons(geometry).flatMap((p) => p[0]);
  const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
  const bbox = [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
  const near: [number, number] = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
  const empty = (status: ZoneResult['status']): ZoneResult => ({
    status, years: [], agreement: null, width: 0, height: 0, cells: '', corners: [], areas: { weak: 0, mid: 0, strong: 0 }, points: [],
  });
  const rough = makeGrid(geometry, 32600 + Math.floor((near[0] + 180) / 6) + 1);
  if (rough.count < MIN_PIXELS) return empty('too_small');
  if (rough.width * rough.height > 250_000) throw new Error('Tarla bu hesap için çok büyük.');

  const scenes = await findScenes(bbox, seasonOf(crop), Array.from({ length: 6 }, (_, i) => thisYear - i), fetcher);
  if (!scenes.length) return empty('no_images');
  const epsg = Number((await (await open(scenes[0].scl)).getImage()).getGeoKeys()?.ProjectedCSTypeGeoKey);
  const grid = makeGrid(geometry, epsg);

  // Yıllar sırayla işlenir: bellek küçük kalır. Yılın en temiz görüntüsü yoksa sıradakine geçilir (en çok 3).
  const byYear: Array<{ year: number; v: Float64Array }> = [];
  for (const year of [...new Set(scenes.map((s) => s.year))].sort()) {
    for (const s of scenes.filter((x) => x.year === year).slice(0, 3)) {
      const v = await sceneScore(open, s, grid).catch(() => null);
      if (v) { byYear.push({ year, v }); break; }
    }
  }
  if (byYear.length < 3) return empty('no_images');

  let pair = 0, pairs = 0;
  const soft = byYear.map((y) => smooth(y.v, grid));
  for (let a = 0; a < soft.length; a++) for (let b = a + 1; b < soft.length; b++) {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < grid.mask.length; i++) { ab += soft[a][i] * soft[b][i]; aa += soft[a][i] ** 2; bb += soft[b][i] ** 2; }
    pair += ab / Math.sqrt(aa * bb || 1); pairs++;
  }
  const agreement = Math.round((pair / pairs) * 100) / 100;

  const mean = new Float64Array(grid.mask.length);
  byYear.forEach(({ v }) => v.forEach((x, i) => { mean[i] += x / byYear.length; }));
  const final = smooth(mean, grid);
  const sorted = Array.from(final).filter((_, i) => grid.mask[i]).sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length / 3)], high = sorted[Math.floor((sorted.length * 2) / 3)];
  const zone = Uint8Array.from(final, (v, i) => (!grid.mask[i] ? 0 : v < low ? 1 : v < high ? 2 : 3));
  // Tek başına kalan hücreleri çevresine kat: haritada benek, tarlada iş görmez.
  for (let pass = 0; pass < 2; pass++) {
    const prev = Uint8Array.from(zone);
    for (let r = 0; r < grid.height; r++) for (let c = 0; c < grid.width; c++) {
      const k = r * grid.width + c;
      if (!prev[k]) continue;
      const n = [0, 0, 0, 0];
      for (let y = Math.max(0, r - 1); y <= Math.min(grid.height - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(grid.width - 1, c + 1); x++) n[prev[y * grid.width + x]]++;
      n[0] = 0;
      if (n[prev[k]] <= 2) zone[k] = n.indexOf(Math.max(...n));
    }
  }
  const area = (z: number) => Math.round(zone.reduce((s, v) => s + (v === z ? 1 : 0), 0) * PIXEL_DA * 10) / 10;
  const corner = (c: number, r: number) => fromUtm(grid.x0 + c * 10, grid.y0 - r * 10, grid.zone, near);
  return {
    status: agreement < MIN_AGREEMENT ? 'uniform' : 'ready', years: byYear.map((y) => y.year), agreement,
    width: grid.width, height: grid.height, cells: Array.from(zone).join(''),
    corners: [corner(0, 0), corner(grid.width, 0), corner(grid.width, grid.height), corner(0, grid.height)],
    areas: { weak: area(1), mid: area(2), strong: area(3) },
    points: samplePoints(zone, grid, near),
  };
}
