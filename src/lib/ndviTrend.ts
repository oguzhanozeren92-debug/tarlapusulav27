// NDVI eğilimi: en az 3 gözlem ve 12 gün; eşikler satellite-ndvi-timeseries ile aynı.
import type { NdviTimeSeriesPoint, NdviTimeSeriesTrend } from '../features/satellite/types/ndviTimeSeries';

export function trendOf(points: NdviTimeSeriesPoint[]): NdviTimeSeriesTrend {
  const day = (d: string) => Date.parse(d) / 86400000; const r4 = (v: number) => Number(v.toFixed(4));
  const first = points[0]; const latest = points.at(-1); const previous = points.at(-2);
  const spanDays = first && latest ? Math.round(day(latest.date) - day(first.date)) : null;
  const base: NdviTimeSeriesTrend = {
    direction: 'unknown', quality: 'insufficient', slopePerDay: null, observationCount: points.length, spanDays,
    changeFromPrevious: latest && previous ? r4(latest.average - previous.average) : null, changeFromFirst: latest && first ? r4(latest.average - first.average) : null,
    latestAverage: latest?.average ?? null, previousAverage: previous?.average ?? null, firstAverage: first?.average ?? null,
  };
  if (points.length < 3 || spanDays === null || spanDays < 12) return base;
  const mx = points.reduce((s, p) => s + day(p.date), 0) / points.length; const my = points.reduce((s, p) => s + p.average, 0) / points.length;
  const slope = points.reduce((s, p) => s + (day(p.date) - mx) * (p.average - my), 0) / points.reduce((s, p) => s + (day(p.date) - mx) ** 2, 0);
  if (!Number.isFinite(slope)) return base;
  return { ...base, quality: 'usable', slopePerDay: Number(slope.toFixed(5)), direction: slope >= 0.0015 ? 'rising' : slope <= -0.0015 ? 'falling' : 'stable' };
}
