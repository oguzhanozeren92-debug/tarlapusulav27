// AlphaEarth Foundations Satellite Embedding (Google / Google DeepMind, CC-BY 4.0)
// Her 10 m piksel için 64 boyutlu yıllık "uydu parmak izi". Tarla pikselleri ortalanır,
// yıllar arası benzerlik ve (yeterli örnek varsa) benzer tarlaların ürünleri çıkarılır.
import { createClient } from 'npm:@supabase/supabase-js@2.112.4';

const AEF = 'https://storage.googleapis.com/alphaearth_foundations/satellite_embedding/v1/annual';
export const AEF_ATTRIBUTION = 'The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind.';
const TURKEY_ZONES = ['35N', '36N', '37N', '38N'];
const TR = { w: 25.4, s: 35.5, e: 45.0, n: 42.6 };
export const AEF_LATEST_YEAR = 2025;
export let lastDebug: Record<string, unknown> = {};

type Db = ReturnType<typeof createClient>;
type Geometry = { type: 'Polygon' | 'MultiPolygon'; coordinates: any };

// ── UTM (WGS84) ileri dönüşüm, kuzey yarımküre ──
export function toUtm(lat: number, lon: number, zone: number): [number, number] {
  const a = 6378137; const f = 1 / 298.257223563; const k0 = 0.9996;
  const e2 = f * (2 - f); const ep2 = e2 / (1 - e2);
  const lon0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const p = lat * Math.PI / 180; const l = lon * Math.PI / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  const T = Math.tan(p) ** 2; const C = ep2 * Math.cos(p) ** 2; const A = Math.cos(p) * (l - lon0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p
    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  const y = k0 * (M + N * Math.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24
    + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  return [x, y];
}

function outerRings(g: Geometry): Array<Array<[number, number]>> {
  if (g.type === 'Polygon') return [g.coordinates[0]];
  return (g.coordinates as any[]).map((poly) => poly[0]);
}
function inRing(x: number, y: number, ring: Array<[number, number]>) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ── Türkiye dizinini Parquet'ten bir kez içe aktar ──
export async function importTurkeyTiles(db: Db) {
  const t0 = Date.now();
  const hp = await import('npm:hyparquet@1');
  let compressors: unknown = undefined;
  try { compressors = (await import('npm:hyparquet-compressors@1')).compressors; } catch { /* snappy yerleşik */ }
  const file = await hp.asyncBufferFromUrl({ url: `${AEF}/aef_index.parquet` });
  const rows: any[] = await hp.parquetReadObjects({
    file, compressors,
    columns: ['path', 'year', 'utm_zone', 'crs', 'utm_west', 'utm_south', 'utm_east', 'utm_north',
      'wgs84_west', 'wgs84_south', 'wgs84_east', 'wgs84_north'],
  } as any);
  const tr = rows.filter((r) => TURKEY_ZONES.includes(String(r.utm_zone))
    && Number(r.wgs84_east) >= TR.w && Number(r.wgs84_west) <= TR.e
    && Number(r.wgs84_north) >= TR.s && Number(r.wgs84_south) <= TR.n)
    .map((r) => ({
      path: String(r.path), year: Number(r.year), utm_zone: String(r.utm_zone), crs: r.crs ? String(r.crs) : null,
      utm_west: Number(r.utm_west), utm_south: Number(r.utm_south), utm_east: Number(r.utm_east), utm_north: Number(r.utm_north),
      wgs84_west: Number(r.wgs84_west), wgs84_south: Number(r.wgs84_south), wgs84_east: Number(r.wgs84_east), wgs84_north: Number(r.wgs84_north),
    }));
  for (let i = 0; i < tr.length; i += 500) {
    const { error } = await db.from('aef_tiles').upsert(tr.slice(i, i + 500), { onConflict: 'path' });
    if (error) throw error;
  }
  return { totalRows: rows.length, turkeyTiles: tr.length, ms: Date.now() - t0 };
}

// AlphaEarth COG'ları ZSTD (50000) sıkıştırmalı; geotiff 2.1.3 bunu yerleşik çözemez.
let zstdReady = false;
async function registerZstd(geo: any) {
  if (zstdReady) return;
  const { decompress } = await import('npm:fzstd@0.1.1');
  class ZstdDecoder extends geo.BaseDecoder {
    decodeBlock(buffer: ArrayBuffer) {
      const out: Uint8Array = decompress(new Uint8Array(buffer));
      return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    }
  }
  geo.addDecoder(50000, () => Promise.resolve(ZstdDecoder));
  zstdReady = true;
}

// ── Bir tarla + yıl için ortalama vektör ──
export async function fieldYearVector(db: Db, geometry: Geometry, lat: number, lon: number, year: number) {
  const zone = Math.floor((lon + 180) / 6) + 1;
  const [cx, cy] = toUtm(lat, lon, zone);
  const { data: tile, error } = await db.from('aef_tiles').select('path,utm_south,utm_north')
    .eq('year', year).eq('utm_zone', `${zone}N`)
    .lte('utm_west', cx).gte('utm_east', cx).lte('utm_south', cy).gte('utm_north', cy)
    .limit(1).maybeSingle();
  if (error) throw error;
  if (!tile) { lastDebug = { noTile: true, zone, cx, cy }; return null; }
  const url = String(tile.path).replace('gs://', 'https://storage.googleapis.com/');

  const geo: any = await import('npm:geotiff@2.1.3');
  await registerZstd(geo);
  const tiff = await geo.fromUrl(url);
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx, ryRaw] = img.getResolution();
  // AlphaEarth COG'larında köşe noktası güney kenarda olabilir (satırlar güneyden kuzeye).
  // geotiff.js yönü her zaman kuzey→güney varsaydığı için işaret dizindeki sınırlara göre düzeltilir.
  let ry = ryRaw;
  if (Math.abs(oy - Number(tile.utm_south)) < 1) ry = Math.abs(ryRaw);
  else if (Math.abs(oy - Number(tile.utm_north)) < 1) ry = -Math.abs(ryRaw);
  const W = img.getWidth(); const H = img.getHeight();

  const rings = outerRings(geometry).map((ring) => ring.map(([lo, la]) => toUtm(la, lo, zone)));
  const xs = rings.flat().map((p) => p[0]); const ys = rings.flat().map((p) => p[1]);
  // Satır yönü dosyaya göre kuzey→güney ya da güney→kuzey olabilir; iki uç da hesaplanır.
  const cA = (Math.min(...xs) - ox) / rx; const cB = (Math.max(...xs) - ox) / rx;
  const rA = (Math.max(...ys) - oy) / ry; const rB = (Math.min(...ys) - oy) / ry;
  const c0 = Math.max(0, Math.floor(Math.min(cA, cB)));
  const c1 = Math.min(W, Math.ceil(Math.max(cA, cB)) + 1);
  const r0 = Math.max(0, Math.floor(Math.min(rA, rB)));
  const r1 = Math.min(H, Math.ceil(Math.max(rA, rB)) + 1);
  lastDebug = { origin: [ox, oy], res: [rx, ry], size: [W, H], window: [c0, r0, c1, r1] };
  if (c1 <= c0 || r1 <= r0) return null;

  const bands = await img.readRasters({ window: [c0, r0, c1, r1] }) as unknown as ArrayLike<number>[];
  const nb = bands.length; const ww = c1 - c0;
  const sum = new Float64Array(nb); let count = 0;
  for (let r = r0; r < r1; r++) {
    const py = oy + (r + 0.5) * ry;
    for (let c = c0; c < c1; c++) {
      const px = ox + (c + 0.5) * rx;
      if (!rings.some((ring) => inRing(px, py, ring as Array<[number, number]>))) continue;
      const k = (r - r0) * ww + (c - c0);
      if (bands[0][k] === -128) continue;
      for (let b = 0; b < nb; b++) {
        const v = bands[b][k];
        sum[b] += Math.sign(v) * (v / 127.5) ** 2;
      }
      count++;
    }
  }
  lastDebug = { ...lastDebug, bandCount: nb, firstValues: Array.from({ length: 4 }, (_, b) => bands[b]?.[0]), insideCount: count };
  if (!count) return null;
  const norm = Math.sqrt(sum.reduce((s, v) => s + v * v, 0)) || 1;
  return { vector: Array.from(sum, (v) => Number((v / norm).toFixed(5))), pixelCount: count };
}

export const cosine = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0);

// ── Kullanıcı rotası: yıllık değişim + benzer tarlalar ──
export async function alphaEarthForField(db: Db, field: any, geometry: Geometry, lat: number, lon: number) {
  const years = [AEF_LATEST_YEAR - 2, AEF_LATEST_YEAR - 1, AEF_LATEST_YEAR];
  const { data: stored } = await db.from('field_embeddings').select('year,vector,pixel_count')
    .eq('field_id', field.id).in('year', years);
  const byYear = new Map<number, number[]>((stored ?? []).map((r: any) => [Number(r.year), r.vector as number[]]));
  let pixels = (stored ?? [])[0]?.pixel_count ?? null;
  for (const y of years) {
    if (byYear.has(y)) continue;
    const v = await fieldYearVector(db, geometry, lat, lon, y);
    if (!v) continue;
    byYear.set(y, v.vector); pixels = v.pixelCount;
    await db.from('field_embeddings').upsert({
      field_id: field.id, user_id: field.user_id, year: y, vector: v.vector, pixel_count: v.pixelCount,
      crop: field.crop ?? null, computed_at: new Date().toISOString(),
    }, { onConflict: 'field_id,year' });
  }
  const changes = years.slice(1).filter((y) => byYear.has(y) && byYear.has(y - 1)).map((y) => {
    const sim = cosine(byYear.get(y)!, byYear.get(y - 1)!);
    const level = sim >= 0.9 ? 'same' : sim >= 0.75 ? 'partial' : 'changed';
    return { from: y - 1, to: y, similarity: Number(sim.toFixed(3)), level };
  });

  // Benzer tarlalar: başka tarlaların aynı yıl vektörleri (kimlik paylaşılmaz, yalnız ürün adı).
  let neighbors: { crop: string; similarity: number }[] = [];
  const latest = byYear.get(AEF_LATEST_YEAR) ?? null;
  if (latest) {
    const { data: others } = await db.from('field_embeddings').select('field_id,vector,crop')
      .eq('year', AEF_LATEST_YEAR).neq('field_id', field.id).not('crop', 'is', null).limit(2000);
    neighbors = (others ?? []).map((o: any) => ({ crop: String(o.crop), similarity: cosine(latest, o.vector) }))
      .sort((a, b) => b.similarity - a.similarity).slice(0, 5)
      .map((n) => ({ crop: n.crop, similarity: Number(n.similarity.toFixed(3)) }));
  }
  const strong = neighbors.filter((n) => n.similarity >= 0.85);
  let cropGuess: { crop: string; share: number } | null = null;
  if (strong.length >= 3) {
    const counts = new Map<string, number>();
    for (const n of strong) counts.set(n.crop, (counts.get(n.crop) ?? 0) + 1);
    const [crop, c] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (c / strong.length >= 0.6) cropGuess = { crop, share: Number((c / strong.length).toFixed(2)) };
  }
  return {
    success: true,
    source: 'Google AlphaEarth Foundations · Satellite Embedding (yıllık, 10 m)',
    attribution: AEF_ATTRIBUTION,
    years: [...byYear.keys()].sort(),
    pixelCount: pixels,
    changes,
    neighbors: strong.length,
    cropGuess,
    generatedAt: new Date().toISOString(),
  };
}
