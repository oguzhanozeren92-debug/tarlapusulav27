// Bahçe ürünlerinde havaya göre hastalık/zararlı uygunluğu.
// Hesap ve eşikler: Agrobit iAgro PDM 3.0 – OpenAgri Pest & Disease Management (Apache-2.0),
// https://github.com/agstack/OpenAgri-PestAndDiseaseManagement.
// Modeller Elazığ, İzmir, Bursa, Gaziantep, Şanlıurfa, Kahramanmaraş ve Adana'nın 2023–2026 havasında denendi;
// hiç uyarmayan, her gün uyaran ya da Bakanlık takvimiyle uyuşmayanlar alınmadı (turunçgilin tamamı, badem kaplanı,
// yaprakbitleri, zeytin dal kanseri, fıstık Alternaria, kiraz sirke sineği vb.).
// Sahada doğrulanmadı: "hava uygun" der, "hastalık var" demez; ilaç ya da doz önermez.

export type RiskDay = { date: string; tmax: number | null; tmin: number | null; rh: number | null; rain?: number | null };
export type RiskClass = 'high' | 'moderate' | 'low' | 'out';
export type RiskCrop = 'almond' | 'grape' | 'olive' | 'pistachio' | 'cherry' | 'apricot';
export type RiskId = 'curl' | 'monilia' | 'capnodis' | 'downy' | 'powdery' | 'phomopsis' | 'botrytis' | 'leafspot' | 'olivefly' | 'psylla' | 'cherryfly' | 'twigborer';

type Range = [number, number];
type Rule = { h?: Range; t?: Range; rain?: number; score: 100 | 50 | 10 };
type Model = {
  id: RiskId;
  /** alert: çok uygun günler · bloom: çiçekte orta risk de sayılır · season: yalnız mevsim başlangıcı */
  mode: 'alert' | 'bloom' | 'season';
  pathogen: boolean; base: number; window: Range; margin?: number; lethalMin?: number; lethalMax?: number;
  wetHours?: number; dailyRain?: boolean; moth?: boolean; rules: Rule[];
  /** Uyarının anlamlı olduğu aylar (AA-GG). */
  from?: string; to?: string;
};

const ANY = 999;
/** Şeftali güvesi dölleri (gün-derece, 10–31,1 °C): Emilia-Romagna modellerine göre ayarlı, 3. döl tahmini. */
const MOTH = { lower: 10, upper: 31.1, flight: [289, 31], larvae: [[483, 57], [1097, 96], [1698, 96]] };

const monilia = (window: Range): Model => ({
  id: 'monilia', mode: 'bloom', pathogen: true, base: 5, window, lethalMax: 35, wetHours: 10,
  rules: [
    { h: [60, 100], t: [15, 25], score: 100 }, { h: [60, 100], t: [10, 15], score: 50 }, { h: [60, 100], t: [25, 30], score: 50 },
    { h: [0, 60], t: [-ANY, 10], score: 10 }, { h: [0, 60], t: [30, ANY], score: 10 },
  ],
});

export const RISK_MODELS: Record<RiskCrop, Model[]> = {
  almond: [
    { id: 'curl', mode: 'alert', pathogen: true, base: 5, window: [55, 520], lethalMax: 30, wetHours: 15,
      rules: [
        { h: [70, 100], t: [3, 16], rain: 3, score: 100 }, { h: [70, 100], t: [16, 19], rain: 3, score: 50 },
        { h: [70, 100], t: [0, 3], rain: 3, score: 50 }, { h: [0, 60], t: [19, ANY], score: 10 }, { h: [0, 60], t: [-ANY, 0], score: 10 },
      ] },
    monilia([70, 1625]),
    { id: 'capnodis', mode: 'season', pathogen: false, base: 5, window: [420, 1925], lethalMin: 0, lethalMax: 42, to: '08-31',
      rules: [
        { h: [0, 65], t: [25, 35], score: 100 }, { h: [50, 80], t: [15, 25], score: 50 },
        { h: [50, 80], t: [35, ANY], score: 10 }, { h: [50, 80], t: [-ANY, 15], score: 10 },
      ] },
  ],
  grape: [
    { id: 'downy', mode: 'alert', pathogen: true, base: 10, window: [165, 1480], lethalMax: 33, dailyRain: true,
      rules: [
        { h: [60, 100], t: [10, 25], rain: 5, score: 100 }, { h: [50, 100], t: [5, 10], rain: 5, score: 50 }, { h: [50, 100], t: [25, 30], rain: 5, score: 50 },
        { h: [0, 50], t: [-ANY, 5], rain: 10, score: 10 }, { h: [0, 50], t: [30, ANY], rain: 10, score: 10 },
      ] },
    { id: 'powdery', mode: 'alert', pathogen: true, base: 10, window: [145, 1480], lethalMax: 36,
      rules: [
        { h: [40, 90], t: [20, 28], score: 100 }, { h: [40, 90], t: [15, 20], score: 50 }, { h: [40, 90], t: [28, 35], score: 50 },
        { t: [-ANY, 5], score: 10 }, { t: [35, ANY], score: 10 },
      ] },
    { id: 'phomopsis', mode: 'alert', pathogen: true, base: 10, window: [120, 575],
      rules: [
        { h: [70, 100], t: [15, 20], rain: 5, score: 100 }, { h: [70, 100], t: [5, 15], rain: 2, score: 50 }, { h: [70, 100], t: [20, 30], rain: 2, score: 50 },
        { h: [0, 70], t: [-ANY, 5], score: 10 }, { h: [0, 70], t: [30, ANY], score: 10 },
      ] },
    { id: 'botrytis', mode: 'alert', pathogen: true, base: 10, window: [475, 2180], lethalMax: 35, wetHours: 12, to: '09-30',
      rules: [
        { h: [70, 100], t: [15, 25], score: 100 }, { h: [70, 100], t: [5, 15], score: 50 }, { h: [70, 100], t: [25, 30], score: 50 },
        { h: [0, 70], t: [-ANY, 5], score: 10 }, { h: [0, 70], t: [30, ANY], score: 10 },
      ] },
  ],
  olive: [
    { id: 'leafspot', mode: 'alert', pathogen: true, base: 5, window: [0, 9999], wetHours: 12,
      rules: [
        { h: [70, 100], t: [10, 20], score: 100 }, { h: [70, 100], t: [5, 10], score: 50 }, { h: [70, 100], t: [20, 25], score: 50 },
        { t: [25, ANY], score: 10 }, { t: [-ANY, 5], score: 10 }, { h: [0, 65], score: 10 },
      ] },
    { id: 'olivefly', mode: 'alert', pathogen: false, base: 5, window: [1445, 8000], margin: 260, lethalMin: 5, lethalMax: 35, to: '11-15',
      rules: [
        { h: [60, 100], t: [20, 28], score: 100 }, { h: [60, 100], t: [15, 20], score: 50 }, { h: [60, 100], t: [28, 31], score: 50 },
        { t: [31, ANY], score: 10 }, { t: [-ANY, 15], score: 10 },
      ] },
  ],
  pistachio: [
    { id: 'psylla', mode: 'season', pathogen: false, base: 8, window: [300, 2265], to: '09-30',
      rules: [
        { h: [0, 60], t: [20, 30], score: 100 }, { h: [0, 60], t: [15, 20], score: 50 }, { h: [0, 60], t: [30, 35], score: 50 },
        { h: [60, 100], t: [-ANY, 10], score: 10 }, { h: [60, 100], t: [35, ANY], score: 10 },
      ] },
  ],
  cherry: [
    monilia([90, 1075]),
    { id: 'cherryfly', mode: 'season', pathogen: false, base: 5, window: [600, 1450], to: '07-15',
      rules: [
        { h: [0, 70], t: [18, 25], score: 100 }, { h: [0, 70], t: [15, 18], score: 50 }, { h: [0, 70], t: [25, 30], score: 50 },
        { h: [70, 100], t: [-ANY, 15], score: 10 }, { h: [70, 100], t: [30, ANY], score: 10 },
      ] },
  ],
  apricot: [
    monilia([90, 1625]),
    { id: 'twigborer', mode: 'alert', pathogen: false, base: 5, window: [420, 2430], lethalMin: -5, lethalMax: 38, moth: true, to: '08-15',
      rules: [
        { h: [50, 100], t: [20, 30], score: 100 }, { h: [50, 100], t: [15, 20], score: 50 },
        { h: [0, 50], t: [-ANY, 15], score: 10 }, { h: [0, 50], t: [30, ANY], score: 10 },
      ] },
  ],
};

export function riskCropOf(crop: string | null | undefined): RiskCrop | null {
  const c = String(crop ?? '').trim().toLocaleLowerCase('tr-TR');
  if (/badem/.test(c)) return 'almond';
  if (/üzüm|uzum|^bağ|^bag\b|asma/.test(c)) return 'grape';
  if (/zeytin/.test(c)) return 'olive';
  if (/antep/.test(c) || /^(fıstık|fistik)$/.test(c)) return 'pistachio';
  if (/kiraz|vişne|visne/.test(c)) return 'cherry';
  return /kayısı|kayisi|zerdali/.test(c) ? 'apricot' : null;
}

/** Taban üstü gün-derece, günlük en düşük ve en yüksekten sinüs yöntemiyle. */
function degreeDays(tmin: number, tmax: number, base: number) {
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
const tempFit = (t: number, [lo, hi]: Range) => ramp(t, lo, hi, Math.max(Math.min(Math.max(hi - lo, 2), 30) * 0.15, 1.5));
const humidityFit = (h: number, [lo, hi]: Range) => ramp(h, lo, hi, Math.max(Math.min(Math.max(hi - lo, 5), 30) * 0.15, 5));
const rainFit = (r: number, min?: number) => !min || r >= min ? 1 : r <= min * 0.4 ? 0 : (r - min * 0.4) / (min * 0.6);

function windowFit(gdd: number, [lo, hi]: Range, fixed?: number) {
  if (hi >= 9000 || (gdd >= lo && gdd <= hi)) return 1;
  const margin = fixed ?? (hi - lo) * 0.12;
  const low = Math.min(fixed ?? Math.min(margin, Math.max(lo * 0.25, 50)), lo);
  const high = fixed ?? Math.min(margin, Math.max(hi * 0.25, 50));
  if (gdd < lo) return gdd > lo - low ? (gdd - lo + low) / low : 0;
  return gdd < hi + high ? (hi + high - gdd) / high : 0;
}

/** Yaprağın ıslak kaldığı süre: günlük nem ve yağıştan tahmin. */
function wetness(rh: number, rain: number) {
  const byHumidity = rh >= 92 ? 20 : rh >= 85 ? 16 : rh >= 75 ? 10 : rh >= 65 ? 5 : 0;
  const byRain = rain >= 5 ? 6 : rain >= 1 ? 4 : rain >= 0.1 ? 2 : 0;
  return Math.min(24, byHumidity + byRain);
}

type Feature = { date: string; t: number; t7: number; h: number; h3: number; rain: number; rain3: number; vpd7: number; wet: number; gdd: number; moth: number; moth7: number };

/** Günler 1 Ocak'tan başlamalı; gün-derece yıl başından toplanır. Eksik günde önceki değer sürer. */
function features(days: RiskDay[], base: number): Feature[] {
  let gdd = 0, moth = 0, prev = { tmax: 0, tmin: 0, rh: 60 }, year = '';
  const rows: Array<{ t: number; h: number; r: number; v: number; m: number }> = [];
  const avg = (n: number, pick: (r: (typeof rows)[number]) => number) => {
    const last = rows.slice(-n);
    return last.reduce((s, r) => s + pick(r), 0) / last.length;
  };
  return days.map((d) => {
    prev = { tmax: d.tmax ?? prev.tmax, tmin: d.tmin ?? prev.tmin, rh: d.rh ?? prev.rh };
    if (d.date.slice(0, 4) !== year) { year = d.date.slice(0, 4); gdd = 0; moth = 0; }
    gdd += degreeDays(prev.tmin, prev.tmax, base);
    const m = degreeDays(prev.tmin, prev.tmax, MOTH.lower) - degreeDays(prev.tmin, prev.tmax, MOTH.upper);
    moth += m;
    const t = (prev.tmax + prev.tmin) / 2, r = Math.max(0, d.rain ?? 0);
    rows.push({ t, h: prev.rh, r, v: Math.max(0, (1 - prev.rh / 100) * 0.6108 * Math.exp((17.27 * t) / (t + 237.3))), m });
    return {
      date: d.date, t, t7: avg(7, (x) => x.t), h: prev.rh, h3: avg(3, (x) => x.h),
      rain: r, rain3: rows.slice(-3).reduce((s, x) => s + x.r, 0), vpd7: avg(7, (x) => x.v), wet: wetness(prev.rh, r), gdd, moth, moth7: rows.slice(-7).reduce((s, x) => s + x.m, 0),
    };
  });
}

const normalCdf = (x: number) => {
  const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + Math.sign(x) * erf);
};
/** Döllerin larva çıkışı: %5–25 yüksek (çıkış başlıyor), %25–95 orta. Son dölden sonra hava kuralları geçerlidir. */
function mothDay(f: Feature): { score: number; cls: RiskClass } | null {
  if (normalCdf((f.moth - MOTH.flight[0]) / MOTH.flight[1]) < 0.05) return { score: 0, cls: 'out' };
  let going = false, last = 0;
  for (const [centre, spread] of MOTH.larvae) {
    last = normalCdf((f.moth - centre) / spread);
    if (last >= 0.05 && last < 0.95 && f.moth7 < 7) return { score: 10, cls: 'low' };
    if (last >= 0.05 && last < 0.25) return { score: 85, cls: 'high' };
    if (last >= 0.25 && last < 0.95) going = true;
  }
  return going ? { score: 50, cls: 'moderate' } : last >= 0.95 ? null : { score: 10, cls: 'low' };
}

function scoreDay(f: Feature, m: Model): { score: number; cls: RiskClass } {
  const moth = m.moth ? mothDay(f) : null;
  if (moth) return moth;
  const season = windowFit(f.gdd, m.window, m.margin);
  if (season === 0) return { score: 0, cls: 'out' };
  if ((m.lethalMax !== undefined && f.t >= m.lethalMax + 3) || (m.lethalMin !== undefined && f.t <= m.lethalMin - 3)) return { score: 0, cls: 'low' };
  const lethal = Math.min(1, m.lethalMax === undefined ? 1 : (m.lethalMax + 3 - f.t) / 3, m.lethalMin === undefined ? 1 : (f.t - m.lethalMin + 3) / 3);
  const t = m.pathogen ? f.t7 : f.t, h = m.pathogen ? f.h3 : f.h;
  const best = new Map<number, number>();
  for (const rule of m.rules) {
    const mu = Math.min(rule.t ? tempFit(t, rule.t) : 1, rule.h ? humidityFit(h, rule.h) : 1, rainFit(m.dailyRain ? f.rain : f.rain3, rule.rain));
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

export function riskSeries(days: RiskDay[], crop: RiskCrop, id: RiskId) {
  const model = RISK_MODELS[crop].find((m) => m.id === id)!;
  return features(days, model.base).map((f) => ({ date: f.date, ...scoreDay(f, model) }));
}

export type RiskState = {
  id: RiskId;
  /** Son 3 gün ve önümüzdeki günlerde havanın uygun olduğu tarihler (mevsim notunda boş). */
  days: string[];
  inSeason: boolean;
  /** Son 30 günün en az 21'i uygunsa günlük uyarı anlamını yitirir. */
  constant: boolean;
  /** Mevsim notunda yılın ilk çok uygun günü. */
  start: string | null;
};
export type CropRisk = { crop: RiskCrop; states: RiskState[] };

/** Çiçek tarihi bilinmiyorsa kullanılan geniş aralık. */
const BLOOM: Partial<Record<RiskCrop, [string, string]>> = {
  almond: ['02-01', '04-15'], apricot: ['03-01', '04-20'], cherry: ['03-20', '05-10'],
};
const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function evaluateCropRisk(crop: RiskCrop, days: RiskDay[], today: string, bloom: { earliest: string; latest: string } | null): CropRisk {
  const [bloomFrom, bloomTo] = BLOOM[crop] ?? ['', ''];
  const inBloom = (date: string) => bloom ? date >= bloom.earliest && date <= shift(bloom.latest, 7) : date.slice(5) >= bloomFrom && date.slice(5) <= bloomTo;
  return {
    crop,
    states: RISK_MODELS[crop].map((model) => {
      const series = riskSeries(days, crop, model.id);
      const inMonths = (date: string) => (!model.from || date.slice(5) >= model.from) && (!model.to || date.slice(5) <= model.to);
      const active = (d: (typeof series)[number]) => inMonths(d.date) && (model.mode === 'bloom'
        ? inBloom(d.date) && (d.cls === 'high' || d.cls === 'moderate') : d.cls === 'high');
      const now = series.find((d) => d.date === today) ?? series.at(-1);
      const start = model.mode === 'season'
        ? series.find((d) => d.date.slice(0, 4) === today.slice(0, 4) && d.date <= today && d.cls === 'high')?.date ?? null : null;
      return {
        id: model.id,
        days: model.mode === 'season' ? [] : series.filter((d) => d.date >= shift(today, -3) && active(d)).map((d) => d.date),
        inSeason: model.mode === 'season' ? start !== null && inMonths(today)
          : model.mode === 'bloom' ? inBloom(today) : Boolean(now) && now!.cls !== 'out' && inMonths(today),
        constant: model.mode === 'alert' && series.filter((d) => d.date <= today && d.date > shift(today, -30) && d.cls === 'high').length >= 21,
        start,
      };
    }),
  };
}
