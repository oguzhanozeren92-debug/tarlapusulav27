// Uzun yıllar ortalaması, rekorlar ve son 12 ayın karşılaştırması — saf hesap (ağ yok).
export type Day = { date: string; mean: number | null; min: number | null; max: number | null; rain: number | null };
export type Extreme = { value: number; date: string };
export type LongTerm = {
  period: string; // ortalama dönemi
  recordPeriod: string; // rekorların arandığı yıllar
  elevationAdjusted: boolean;
  monthlyC: number[];
  monthlyRainMm: number[];
  /** yıl → 12 aylık yağış; aylık sıralama için */
  rainByYear: Record<string, number[]>;
  coldest: Extreme | null;
  hottest: Extreme | null;
  wettestYear: { year: number; mm: number } | null;
  driestYear: { year: number; mm: number } | null;
  /** Ay-gün; yılların yarısından azında don varsa null. */
  lastFrost: { median: string; latest: string } | null;
  firstFrost: { median: string; earliest: string } | null;
  frostFreeDays: number | null;
};
export type RecentMonth = { month: string; meanC: number | null; rainMm: number; complete: boolean; until: string };

const r1 = (x: number) => Math.round(x * 10) / 10;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Artık yılda gün kaymasın diye her tarih aynı (365 günlük) yılda sayılır. */
const doy = (date: string) => Math.round((Date.parse(`2025-${date.slice(5) === '02-29' ? '02-28' : date.slice(5)}`) - Date.parse('2025-01-01')) / 86_400_000);
const fromDoy = (n: number) => new Date(Date.UTC(2025, 0, 1 + n)).toISOString().slice(5, 10);
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];

type Bucket = { t: number; tn: number; rain: number; rn: number; last: string };
function byMonth(days: Day[]) {
  const out = new Map<string, Bucket>();
  for (const d of days) {
    const key = d.date.slice(0, 7);
    const b = out.get(key) ?? { t: 0, tn: 0, rain: 0, rn: 0, last: d.date };
    if (d.mean !== null) { b.t += d.mean; b.tn++; }
    if (d.rain !== null) { b.rain += d.rain; b.rn++; b.last = d.date; }
    out.set(key, b);
  }
  return out;
}

export function longTerm(days: Day[], opts: { normalFrom: number; normalTo: number; elevationAdjusted: boolean }): LongTerm | null {
  const months = byMonth(days);
  const years = [...new Set(days.map((d) => Number(d.date.slice(0, 4))))].sort((a, b) => a - b)
    .filter((y) => Array.from({ length: 12 }, (_, i) => months.get(`${y}-${String(i + 1).padStart(2, '0')}`)).every((b, i) => b && b.rn >= daysIn(y, i + 1) - 3 && b.tn >= daysIn(y, i + 1) - 3));
  const base = years.filter((y) => y >= opts.normalFrom && y <= opts.normalTo);
  if (base.length < 20) return null;
  const cell = (y: number, i: number) => months.get(`${y}-${String(i + 1).padStart(2, '0')}`)!;
  const monthly = (f: (b: Bucket) => number) => Array.from({ length: 12 }, (_, i) => base.reduce((s, y) => s + f(cell(y, i)), 0) / base.length);
  const rainByYear: Record<string, number[]> = {};
  for (const y of years) rainByYear[y] = Array.from({ length: 12 }, (_, i) => Math.round(cell(y, i).rain));
  const totals = years.map((year) => ({ year, mm: Math.round(Array.from({ length: 12 }, (_, i) => cell(year, i).rain).reduce((a, b) => a + b, 0)) }));

  let coldest: Extreme | null = null; let hottest: Extreme | null = null;
  const spring = new Map<number, number>(); const autumn = new Map<number, number>();
  const ok = new Set(years);
  for (const d of days) {
    const y = Number(d.date.slice(0, 4));
    if (!ok.has(y)) continue;
    if (d.min !== null && (!coldest || d.min < coldest.value)) coldest = { value: r1(d.min), date: d.date };
    if (d.max !== null && (!hottest || d.max > hottest.value)) hottest = { value: r1(d.max), date: d.date };
    if (d.min !== null && d.min <= 0) {
      if (d.date.slice(5) < '07-01') spring.set(y, doy(d.date));
      else if (!autumn.has(y)) autumn.set(y, doy(d.date));
    }
  }
  const s = [...spring.values()]; const a = [...autumn.values()];
  const lastFrost = s.length > years.length / 2 ? { median: fromDoy(median(s)), latest: fromDoy(Math.max(...s)) } : null;
  const firstFrost = a.length > years.length / 2 ? { median: fromDoy(median(a)), earliest: fromDoy(Math.min(...a)) } : null;
  return {
    period: `${opts.normalFrom}–${opts.normalTo}`, recordPeriod: `${years[0]}–${years.at(-1)}`, elevationAdjusted: opts.elevationAdjusted,
    monthlyC: monthly((b) => b.t / b.tn).map(r1), monthlyRainMm: monthly((b) => b.rain).map(Math.round), rainByYear, coldest, hottest,
    wettestYear: totals.reduce((x, y) => (y.mm > x.mm ? y : x)), driestYear: totals.reduce((x, y) => (y.mm < x.mm ? y : x)),
    lastFrost, firstFrost, frostFreeDays: lastFrost && firstFrost ? median(a) - median(s) : null,
  };
}

/** Son 12 ay; içinde olunan ay eksik günleriyle "complete: false" döner. */
export function recentMonths(days: Day[]): RecentMonth[] {
  return [...byMonth(days)].filter(([, b]) => b.rn > 0).sort((a, b) => a[0].localeCompare(b[0])).slice(-12).map(([month, b]) => ({
    month, meanC: b.tn >= 5 ? r1(b.t / b.tn) : null, rainMm: Math.round(b.rain),
    complete: b.rn >= daysIn(Number(month.slice(0, 4)), Number(month.slice(5))) - 1, until: b.last,
  }));
}
