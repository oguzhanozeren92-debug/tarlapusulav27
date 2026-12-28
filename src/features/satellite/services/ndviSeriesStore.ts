// NDVI geçmişi uygulamada tek yerden istenir: aynı tarla için ekranların hepsi aynı cevabı kullanır.
// Uydu birkaç günde bir geçtiği için cevap telefonda tutulur, ana sayfaya her dönüşte sorulmaz.
import type { NdviTimeSeriesResult } from '../types/ndviTimeSeries';

const PREFIX = 'tp_ndvi_series_v1:';
const HOUR = 3_600_000;
/** Ölçüm bulunamayan cevap kısa süre tutulur. */
const KEEP = { full: 20 * HOUR, empty: 2 * HOUR };
type Saved = { at: number; data: NdviTimeSeriesResult };

const memory = new Map<string, Saved>();
const running = new Map<string, Promise<NdviTimeSeriesResult>>();

export function seriesKey(geometry: any): string {
  const text = JSON.stringify((geometry?.geometry ?? geometry)?.coordinates ?? '');
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${(h >>> 0).toString(36)}${text.length.toString(36)}`;
}

export function readSeries(key: string, now = Date.now()): NdviTimeSeriesResult | null {
  let saved = memory.get(key);
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') ?? undefined; } catch { /* bozuk kayıt yok sayılır */ }
    if (saved) memory.set(key, saved);
  }
  if (!saved?.data || !Array.isArray(saved.data.points)) return null;
  const age = now - saved.at;
  return age >= 0 && age < (saved.data.points.length ? KEEP.full : KEEP.empty) ? saved.data : null;
}

function saveSeries(key: string, data: NdviTimeSeriesResult) {
  const saved = { at: Date.now(), data };
  memory.set(key, saved);
  try { localStorage.setItem(PREFIX + key, JSON.stringify(saved)); } catch { /* yer yoksa oturum boyunca bellekte kalır */ }
}

/** Kayıt varsa onu, yoksa süren isteği paylaşır; ikisi de yoksa bir kez sorar. */
export function sharedSeries(key: string, load: () => Promise<NdviTimeSeriesResult>): Promise<NdviTimeSeriesResult> {
  const saved = readSeries(key);
  if (saved) return Promise.resolve(saved);
  const known = running.get(key);
  if (known) return known;
  const job = load().then((data) => { saveSeries(key, data); return data; }).finally(() => { running.delete(key); });
  running.set(key, job);
  return job;
}
