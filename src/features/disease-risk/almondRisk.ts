// Badem için havaya göre hastalık/zararlı uygunluğu.
// Hesap ve eşikler: Agrobit iAgro PDM 3.0 – OpenAgri Pest & Disease Management (Apache-2.0),
// https://github.com/agstack/OpenAgri-PestAndDiseaseManagement. Beş badem modelinden üçü alındı:
// yaprak kıvırcıklığı aynen, monilya çiçek dönemine bağlanarak, dip kurdu yalnız mevsim notu olarak.
// Şeftali yaprakbiti ve badem kaplanı alınmadı (nem %60 üstü ister; bölgemizin yazına uymuyor).
// Model tarlada doğrulanmadı: "hava uygun" der, "hastalık var" demez; ilaç ya da doz önermez.

export type RiskDay = { date: string; tmax: number | null; tmin: number | null; rh: number | null; rain?: number | null };
export type RiskClass = 'high' | 'moderate' | 'low' | 'out';
export type RiskKey = 'curl' | 'monilia' | 'capnodis';

type Rule = { h: [number, number]; t: [number, number]; rain?: number; score: 100 | 50 | 10 };
type Model = {
  pathogen: boolean; window: [number, number]; lethalMin?: number; lethalMax: number; wetHours?: number; rules: Rule[];
};

const ANY = 999;
const MODELS: Record<RiskKey, Model> = {
  // Rossi ve ark. 2006, Phytopathology 96:155–163 (şeftali)
  curl: {
    pathogen: true, window: [55, 520], lethalMax: 30, wetHours: 15,
    rules: [
      { h: [70, 100], t: [3, 16], rain: 3, score: 100 }, { h: [70, 100], t: [16, 19], rain: 3, score: 50 },
      { h: [70, 100], t: [0, 3], rain: 3, score: 50 }, { h: [0, 60], t: [19, ANY], score: 10 }, { h: [0, 60], t: [-ANY, 0], score: 10 },
    ],
  },
  // Luo, Morgan & Michailides 2001, Phytopathology 91:759–768; Oregon IPM Center kahverengi çürüklük modeli
  monilia: {
    pathogen: true, window: [70, 1625], lethalMax: 35, wetHours: 10,
    rules: [
      { h: [60, 100], t: [15, 25], score: 100 }, { h: [60, 100], t: [10, 15], score: 50 }, { h: [60, 100], t: [25, 30], score: 50 },
      { h: [0, 60], t: [-ANY, 10], score: 10 }, { h: [0, 60], t: [30, ANY], score: 10 },
    ],
  },
  capnodis: {
    pathogen: false, window: [420, 1925], lethalMin: 0, lethalMax: 42,
    rules: [
      { h: [0, 65], t: [25, 35], score: 100 }, { h: [50, 80], t: [15, 25], score: 50 },
      { h: [50, 80], t: [35, ANY], score: 10 }, { h: [50, 80], t: [-ANY, 15], score: 10 },
    ],
  },
};

/** 5 °C üstü gün-derece, günlük en düşük ve en yüksekten sinüs yöntemiyle. */
function degreeDays(tmin: number, tmax: number, base = 5) {
  if (tmax <= base) return 0;
  const mean = (tmax + tmin) / 2;
  if (tmin >= base) return mean - base;
  const a = (tmax - tmin) / 2;
  const th = Math.asin((base - mean) / a);
  return ((mean - base) * (Math.PI / 2 - th) + a * Math.cos(th)) / Math.PI;
}

function ramp(x: number, lo: number, hi: number, edge: number) {
  if (x <= lo - edge || x >= hi + edge) return 0;
  if (x < lo) return (x - lo + edge) / edge;
  if (x > hi) return (hi + edge - x) / edge;
  return 1;
}
const tempFit = (t: number, [lo, hi]: [number, number]) => ramp(t, lo, hi, Math.max(Math.min(Math.max(hi - lo, 2), 30) * 0.15, 1.5));
const humidityFit = (h: number, [lo, hi]: [number, number]) => ramp(h, lo, hi, Math.max(Math.min(Math.max(hi - lo, 5), 30) * 0.15, 5));
const rainFit = (r: number, min?: number) => !min || r >= min ? 1 : r <= min * 0.4 ? 0 : (r - min * 0.4) / (min * 0.6);

function windowFit(gdd: number, [lo, hi]: [number, number]) {
  if (gdd >= lo && gdd <= hi) return 1;
  const margin = (hi - lo) * 0.12;
  const low = Math.min(margin, Math.max(lo * 0.25, 50), lo);
  const high = Math.min(margin, Math.max(hi * 0.25, 50));
  if (gdd < lo) return gdd > lo - low ? (gdd - lo + low) / low : 0;
  return gdd < hi + high ? (hi + high - gdd) / high : 0;
}

/** Yaprağın ıslak kaldığı süre: günlük nem ve yağıştan tahmin. */
function wetness(rh: number, rain: number) {
  const byHumidity = rh >= 92 ? 20 : rh >= 85 ? 16 : rh >= 75 ? 10 : rh >= 65 ? 5 : 0;
  const byRain = rain >= 5 ? 6 : rain >= 1 ? 4 : rain >= 0.1 ? 2 : 0;
  return Math.min(24, byHumidity + byRain);
}

type Feature = { date: string; t: number; t7: number; h: number; h3: number; rain3: number; vpd7: number; wet: number; gdd: number };

/** Günler 1 Ocak'tan başlamalı; gün-derece yıl başından toplanır. Eksik günde önceki değer sürer. */
function features(days: RiskDay[]): Feature[] {
  let gdd = 0, prev = { tmax: 0, tmin: 0, rh: 60 }, year = '';
  const rows: Array<{ t: number; h: number; r: number; v: number }> = [];
  const avg = (n: number, pick: (r: (typeof rows)[number]) => number) => {
    const last = rows.slice(-n);
    return last.reduce((s, r) => s + pick(r), 0) / last.length;
  };
  return days.map((d) => {
    prev = { tmax: d.tmax ?? prev.tmax, tmin: d.tmin ?? prev.tmin, rh: d.rh ?? prev.rh };
    if (d.date.slice(0, 4) !== year) { year = d.date.slice(0, 4); gdd = 0; }
    gdd += degreeDays(prev.tmin, prev.tmax);
    const t = (prev.tmax + prev.tmin) / 2, r = Math.max(0, d.rain ?? 0);
    rows.push({ t, h: prev.rh, r, v: Math.max(0, (1 - prev.rh / 100) * 0.6108 * Math.exp((17.27 * t) / (t + 237.3))) });
    return {
      date: d.date, t, t7: avg(7, (x) => x.t), h: prev.rh, h3: avg(3, (x) => x.h),
      rain3: rows.slice(-3).reduce((s, x) => s + x.r, 0), vpd7: avg(7, (x) => x.v), wet: wetness(prev.rh, r), gdd,
    };
  });
}

function scoreDay(f: Feature, m: Model): { score: number; cls: RiskClass } {
  const season = windowFit(f.gdd, m.window);
  if (season === 0) return { score: 0, cls: 'out' };
  if (f.t >= m.lethalMax + 3 || (m.lethalMin !== undefined && f.t <= m.lethalMin - 3)) return { score: 0, cls: 'low' };
  const lethal = Math.min(1, (m.lethalMax + 3 - f.t) / 3, m.lethalMin === undefined ? 1 : (f.t - m.lethalMin + 3) / 3);
  const t = m.pathogen ? f.t7 : f.t, h = m.pathogen ? f.h3 : f.h;
  const best = new Map<number, number>();
  for (const rule of m.rules) {
    const mu = Math.min(tempFit(t, rule.t), humidityFit(h, rule.h), rainFit(f.rain3, rule.rain));
    if (mu > 0.01) best.set(rule.score, Math.max(best.get(rule.score) ?? 0, mu));
  }
  let sum = 0, weight = 0;
  best.forEach((mu, value) => { sum += mu * value; weight += mu; });
  const rest = Math.max(0, 1 - weight);
  let score = (sum + rest * 10) / (weight + rest);
  if (m.pathogen) score = f.vpd7 < 0.43 ? Math.min(100, score * 1.15) : f.vpd7 > 1.5 ? score * 0.85 : score;
  score *= lethal;
  if (m.wetHours && score >= 65 && f.wet < m.wetHours) score = 64.9;
  score = Math.min(100, Math.round(score * season * 10) / 10);
  return { score, cls: score >= 65 ? 'high' : score >= 30 ? 'moderate' : 'low' };
}

export function almondSeries(days: RiskDay[], key: RiskKey) {
  return features(days).map((f) => ({ date: f.date, ...scoreDay(f, MODELS[key]) }));
}

export type AlmondRisk = {
  /** Son 3 gün ve önümüzdeki günlerde havanın uygun olduğu tarihler. */
  curl: { days: string[]; inSeason: boolean };
  monilia: { days: string[]; inBloom: boolean };
  /** Dip kurdu için yılın ilk çok uygun günü. */
  capnodisStart: string | null;
};

const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Çiçek aralığı bilinmiyorsa 1 Şubat–15 Nisan alınır (Bakanlık takvimi şubat–mart; yüksek yerde nisan ortası). */
export function evaluateAlmondRisk(days: RiskDay[], today: string, bloom: { earliest: string; latest: string } | null): AlmondRisk {
  const near = (date: string) => date >= shift(today, -3);
  const inBloom = (date: string) => bloom
    ? date >= bloom.earliest && date <= shift(bloom.latest, 7)
    : (date.slice(5) >= '02-01' && date.slice(5) <= '04-15');
  const curl = almondSeries(days, 'curl');
  const monilia = almondSeries(days, 'monilia');
  return {
    curl: {
      days: curl.filter((d) => near(d.date) && d.cls === 'high').map((d) => d.date),
      inSeason: (curl.find((d) => d.date === today) ?? curl.at(-1))?.cls !== 'out',
    },
    monilia: {
      days: monilia.filter((d) => near(d.date) && inBloom(d.date) && (d.cls === 'high' || d.cls === 'moderate')).map((d) => d.date),
      inBloom: inBloom(today),
    },
    capnodisStart: almondSeries(days, 'capnodis').find((d) => d.date.slice(0, 4) === today.slice(0, 4) && d.date <= today && d.cls === 'high')?.date ?? null,
  };
}
