// Açık Sentinel-2 arşivinin (kotasız) sonuçlarını uygulamanın beklediği biçime çevirir.
import type { SatelliteHealthResult } from './satelliteService';
import type { NdviTimeSeriesPoint, NdviTimeSeriesTrend } from '../features/satellite/types/ndviTimeSeries';
import { findSentinel2Scenes } from '../services/earthSearchService';
import { clearScenes, latestOpenNdvi, MAX_SCENE_CLOUD, outerRings, readOpenScene, type OpenNdvi } from './openSentinelRaster';
import { trendOf } from './ndviTrend';

export const OPEN_SOURCE = 'Sentinel-2 L2A · AWS açık arşivi';
const r3 = (v: number | null) => (v === null || !Number.isFinite(v) ? null : Number(v.toFixed(3)));

function png(pixels: Uint8ClampedArray | null, size: number): string | null {
  if (!pixels) return null;
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  const data = ctx.createImageData(size, size); data.data.set(pixels); ctx.putImageData(data, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Yorum cümleleri ve sınırlar sunucudaki analizle aynıdır. */
function verdict(avg: number, min: number) {
  if (avg >= 0.55 && min >= 0.25) return { status: 'good' as const, label: 'İyi', summary: 'Parsel genelinde bitki gelişimi dengeli görünüyor.', tips: ['Planlı saha kontrollerini sürdür.', 'Uydu değişimini periyodik takip et.'] };
  if (avg >= 0.35) return {
    status: 'check' as const, label: 'Kontrol Öneriliyor',
    summary: avg >= 0.55 ? 'Parselin genel durumu iyi ancak bazı bölgelerde belirgin gelişim farkı görülüyor.' : 'Parselde bitki gelişim farklılıkları görülüyor. Sarı ve turuncu bölgelerin sahada kontrol edilmesi önerilir.',
    tips: ['Sarı ve turuncu bölgeleri sahada kontrol et.', 'Toprak nemi ve sulama durumunu değerlendir.', 'Besleme planını gözden geçir.'],
  };
  return { status: 'alert' as const, label: 'Dikkat Gerekiyor', summary: 'Parselde belirgin gelişim zayıflığı görülüyor. Kırmızı bölgelerin öncelikli saha kontrolüne alınması önerilir.', tips: ['Kırmızı bölgeleri öncelikli saha kontrolüne al.', 'Sulama, besin ve hastalık belirtilerini kontrol et.', 'Gerekirse fotoğraf analizi ile ikinci kontrol yap.'] };
}

function toResult(n: OpenNdvi): SatelliteHealthResult {
  const v = verdict(n.average, n.min);
  return {
    success: true, source: OPEN_SOURCE, status: v.status, statusLabel: v.label, summary: v.summary, recommendations: v.tips,
    bbox: n.bbox, latestImageDate: n.date, ndviAverage: r3(n.average), ndviMin: r3(n.min), ndviMax: r3(n.max),
    ndmiAverage: r3(n.ndmi), ndreAverage: r3(n.ndre), saviAverage: r3(n.savi), gndviAverage: r3(n.gndvi),
    ndviImage: png(n.ndviPixels, n.size), trueColorImage: png(n.colorPixels, n.size),
    healthyPercent: null, warningPercent: null, stressedPercent: null, generatedAt: new Date().toISOString(),
  };
}

/** Aynı tarla için ekranın farklı yerlerinden gelen istekler tek okumayı paylaşır (30 dakika). */
const shared = new Map<string, { at: number; job: Promise<unknown> }>();
function once<T>(key: string, run: () => Promise<T | null>): Promise<T | null> {
  const known = shared.get(key);
  if (known && Date.now() - known.at < 30 * 60_000) return known.job as Promise<T | null>;
  const job = run(); shared.set(key, { at: Date.now(), job });
  void job.then((value) => { if (!value) shared.delete(key); }, () => shared.delete(key));
  if (shared.size > 40) shared.delete(shared.keys().next().value!);
  return job;
}
let images = 0;
/** Harita görüntüsü önce gelsin; geçmiş grafiği arkasından okunur. */
async function afterImages() { for (let i = 0; i < 40 && images > 0; i += 1) await new Promise((r) => setTimeout(r, 250)); }

export function openSatelliteAnalysis(geometry: unknown, date?: string): Promise<SatelliteHealthResult | null> {
  return once(`goruntu|${date ?? ''}|${JSON.stringify(outerRings(geometry))}`, async () => {
    images += 1; try { return await analysis(geometry, date); } finally { images -= 1; }
  });
}
async function analysis(geometry: unknown, date?: string): Promise<SatelliteHealthResult | null> {
  const found = await latestOpenNdvi(geometry, date ? { date } : {});
  const result = found ? toResult(found) : null;
  return result?.ndviImage ? result : null;
}

/** Seçilebilir günler: yalnız parselin gerçekten göründüğü tarihler (karlı ve bulutlu günler listelenmez). */
export async function openSatelliteDates(geometry: unknown, daysBack = 180): Promise<string[]> {
  const rings = outerRings(geometry); if (!rings.length) return [];
  const scenes = await findSentinel2Scenes({ ring: rings[0], daysBack, maxCloudCover: MAX_SCENE_CLOUD, limit: 100 });
  const open = (await clearScenes(scenes, rings)).filter((x) => x.share >= 0.6);
  return [...new Set(open.map((x) => x.scene.datetime.slice(0, 10)))].sort().reverse();
}

/** Telefonu yormamak için dönem boyunca en çok 9 kare okunur; en yenisi hep dahildir. */
type Series = { points: NdviTimeSeriesPoint[]; trend: NdviTimeSeriesTrend };
export function openNdviSeries(geometry: unknown, daysBack: number, maxCloud: number): Promise<Series | null> {
  return once(`seri|${daysBack}|${JSON.stringify(outerRings(geometry))}`, async () => { await afterImages(); return series(geometry, daysBack, maxCloud); });
}
async function series(geometry: unknown, daysBack: number, maxCloud: number): Promise<Series | null> {
  const rings = outerRings(geometry); if (!rings.length) return null;
  const all = await findSentinel2Scenes({ ring: rings[0], daysBack, maxCloudCover: Math.max(maxCloud, MAX_SCENE_CLOUD), limit: 100 });
  // En çok 24 kareye bakılır; aralıklar eşit, en yenisi dahil.
  const gap = Math.max(1, (all.length - 1) / 23);
  const tried = [...new Set(Array.from({ length: Math.min(24, all.length) }, (_, i) => all[Math.round(i * gap)]))].filter(Boolean);
  const open = (await clearScenes(tried, rings)).filter((x) => x.share >= 0.6).map((x) => x.scene);
  const byDate = [...new Map(open.map((s) => [s.datetime.slice(0, 10), s])).values()];
  const step = Math.max(1, (byDate.length - 1) / 8);
  const picked = [...new Set(Array.from({ length: Math.min(9, byDate.length) }, (_, i) => byDate[Math.round(i * step)]))].filter(Boolean);
  const points: NdviTimeSeriesPoint[] = [];
  for (let i = 0; i < picked.length; i += 3) {
    const part = await Promise.all(picked.slice(i, i + 3).map((s) => readOpenScene(s, rings, 'stats').catch(() => null)));
    for (const n of part) if (n) points.push({ date: n.date, average: Number(n.average.toFixed(4)), min: Number(n.min.toFixed(4)), max: Number(n.max.toFixed(4)), sampleCount: n.total, noDataCount: n.total - n.valid });
  }
  if (!points.length) return null;
  points.sort((a, b) => a.date.localeCompare(b.date));
  return { points, trend: trendOf(points) };
}
