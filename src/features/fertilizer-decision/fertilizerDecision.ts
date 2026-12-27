// Gübre kararı: ürün + ay (bölgeye göre kaydırılmış) + toprak analizi (yoksa SoilGrids tahmini pH)
// + 3 günlük yağış tahmini. Takvim, ziraat mühendisi kullanıcının onayladığı taslaktır (Aralık 2026);
// dekar başına miktarlar kaba değerdir, kesin doz toprak analizi ve uzman önerisiyle belirlenir.

export type FertStep = {
  from: number; // ay (1–12)
  to: number;
  what: string; // kısa başlık
  nitrogen: boolean; // azot içeriyor mu (yağış kuralı uygulanır)
  detail: string; // gübre ve kaba miktar
  share?: string; // yıllık azottaki pay (gübre şeridinde gösterilir)
  short?: string; // şeritteki kısa ad
  spring?: boolean; // bölgeye göre kayan ilkbahar adımı
};
export type FertCalendar = { key: string; label: string; match: RegExp; steps: FertStep[]; stopFrom?: number; stopText?: string };

export const FERT_CALENDARS: FertCalendar[] = [
  {
    key: 'bugday', label: 'Buğday', match: /buğday|bugday/,
    steps: [
      { from: 10, to: 11, what: 'Taban gübresi (ekimle)', share: 'Taban', short: 'Ekimle', nitrogen: true, detail: 'DAP 15–20 kg/da (fosfor toprak analizine göre).' },
      { from: 2, to: 3, what: 'Üst gübre (kardeşlenme sonu–sapa kalkma)', share: 'Üst', short: 'Kardeşlenme sonu', nitrogen: true, spring: true, detail: 'Amonyum sülfat 20–25 kg/da ya da üre 10–15 kg/da.' },
    ],
    stopFrom: 5, stopText: 'Başaklanmadan sonra gübre verilmez.',
  },
  {
    key: 'arpa', label: 'Arpa', match: /arpa/,
    steps: [
      { from: 10, to: 11, what: 'Taban gübresi (ekimle)', nitrogen: true, detail: 'DAP 12–15 kg/da (fosfor analize göre).' },
      { from: 2, to: 3, what: 'Üst gübre (kardeşlenme sonu)', nitrogen: true, spring: true, detail: 'Amonyum sülfat 15–20 kg/da ya da üre 8–10 kg/da; sezon toplamı N ~6–10 kg/da.' },
    ],
    stopFrom: 5, stopText: 'Başaklanmadan sonra gübre verilmez.',
  },
  {
    key: 'badem', label: 'Badem', match: /badem/,
    steps: [
      { from: 10, to: 11, what: 'Hasat sonrası fosfor–potasyum', nitrogen: false, detail: 'Fosfor ve potasyum toprak analizine göre; kışın iyi yanmış ahır gübresi.' },
      // UC: kökten azot alımı yaprakların ~%70'i açınca başlar; çiçek öncesi verilen azot yıkanabilir.
      { from: 3, to: 3, what: 'Yapraklanma azotu (1. kısım)', share: '1/2', short: 'Yapraklanma', nitrogen: true, spring: true, detail: 'Yıllık azotun ~yarısı; yaprakların çoğu açılınca ver, çiçekten önce verme.' },
      { from: 4, to: 5, what: 'Meyve büyümesi azotu (2. kısım)', share: '1/2', short: 'Meyve büyümesi', nitrogen: true, spring: true, detail: 'Kalan azot; damla sulamayla bölerek verilebilir.' },
    ],
    stopFrom: 6, stopText: 'Haziran’dan sonra azot verilmez (olgunlaşma).',
  },
  {
    // Kaynak: CDFA/FREP ceviz rehberi. Alım sürgün büyümesiyle başlar; Haziran sonundan sonra azot verilmez.
    key: 'ceviz', label: 'Ceviz', match: /ceviz/,
    steps: [
      { from: 4, to: 5, what: 'Sürgün büyümesi azotu (1. kısım)', share: '1/2–2/3', short: 'Sürgün büyümesi', nitrogen: true, detail: 'Sürgünler uzamaya başlayınca yıllık azotun yarısı ile üçte ikisi arası.' },
      { from: 6, to: 6, what: 'Kalan azot (2. kısım)', share: 'Kalan', short: 'İç doldurma öncesi', nitrogen: true, detail: 'Yıllık azotun kalanı, en geç Haziran sonuna kadar; damla sulamayla bölerek verilebilir.' },
    ],
    stopFrom: 7, stopText: 'Haziran’dan sonra azot verilmez.',
  },
  {
    key: 'antep', label: 'Antep fıstığı', match: /antep|fıstık|fistik/,
    steps: [
      { from: 1, to: 2, what: 'Kış gübrelemesi', share: '1/3', short: 'Kış', nitrogen: true, detail: 'Fosfor, potasyum (analize göre) + yıllık azotun 1/3’ü.' },
      { from: 4, to: 4, what: 'İlkbahar azotu', share: '1/3', short: 'İlkbahar', nitrogen: true, spring: true, detail: 'Yıllık azotun 1/3’ü.' },
      { from: 6, to: 6, what: 'İç doldurma', share: '1/3', short: 'İç doldurma', nitrogen: true, detail: 'Kalan azot + potasyum.' },
    ],
    stopFrom: 8, stopText: 'Ağustos’tan sonra gübre verilmez.',
  },
  {
    key: 'uzum', label: 'Üzüm', match: /üzüm|uzum|bağ|asma/,
    steps: [
      { from: 12, to: 2, what: 'Kış gübrelemesi (azotsuz)', nitrogen: false, detail: 'Ahır gübresi, fosfor ve potasyum (analize göre). Azotlu gübreyi bu dönemde verme.' },
      { from: 3, to: 4, what: 'Göz uyanması azotu', share: '1/2', short: 'Göz uyanması', nitrogen: true, spring: true, detail: 'Yıllık azotun ~yarısı.' },
      { from: 5, to: 6, what: 'Çiçek sonrası', share: '1/2', short: 'Çiçek sonrası', nitrogen: true, spring: true, detail: 'Kalan azot; sonra potasyum ağırlıklı beslenme.' },
    ],
    stopFrom: 7, stopText: 'Ben düşmeden sonra azot verilmez.',
  },
  {
    key: 'zeytin', label: 'Zeytin', match: /zeytin/,
    steps: [
      { from: 2, to: 3, what: 'İlkbahar azotu (1. kısım)', nitrogen: true, spring: true, detail: 'Yıllık azotun ~yarısı + potasyum.' },
      { from: 5, to: 5, what: 'Çiçek öncesi azot (2. kısım)', nitrogen: true, spring: true, detail: 'Kalan azot.' },
      { from: 10, to: 11, what: 'Sonbahar organik gübre', nitrogen: false, detail: 'İyi yanmış ahır gübresi.' },
    ],
  },
  {
    // Kaynak: Tarım ve Orman Bakanlığı / Malatya İl Müdürlüğü kayısı bakım bilgileri (2/3 çiçekten ~3 hafta önce, 1/3 ilk suda).
    key: 'kayisi', label: 'Kayısı', match: /kayısı|kayisi/,
    steps: [
      { from: 2, to: 3, what: 'Çiçek öncesi azot (1. kısım)', share: '2/3', short: 'Çiçekten 3 hafta önce', nitrogen: true, detail: 'Yıllık azotun üçte ikisi, çiçekten yaklaşık üç hafta önce.' },
      { from: 5, to: 5, what: 'Çekirdek sertleşmesi azotu (2. kısım)', share: '1/3', short: 'İlk suyla', nitrogen: true, detail: 'Kalan üçte biri, ilk suyla birlikte.' },
      { from: 10, to: 11, what: 'Sonbahar fosfor–potasyum', nitrogen: false, detail: 'Fosfor, potasyum (analize göre) ve ahır gübresi.' },
    ],
    stopFrom: 7, stopText: 'Temmuz’dan sonra azot verilmez.',
  },
  {
    key: 'sert-cekirdek', label: 'Meyve (kiraz, elma, elma…)', match: /kiraz|vişne|visne|elma|armut|şeftali|seftali|erik|ayva/,
    steps: [
      { from: 2, to: 3, what: 'Göz kabarması azotu', nitrogen: true, spring: true, detail: 'Yıllık azotun ~yarısı.' },
      { from: 4, to: 5, what: 'Çiçek sonrası azot', nitrogen: true, spring: true, detail: 'Kalan azot.' },
      { from: 10, to: 11, what: 'Sonbahar fosfor–potasyum', nitrogen: false, detail: 'Fosfor, potasyum (analize göre) ve ahır gübresi.' },
    ],
    stopFrom: 7, stopText: 'Temmuz’dan sonra azot verilmez.',
  },
  {
    key: 'domates', label: 'Domates', match: /domates/,
    steps: [
      { from: 4, to: 5, what: 'Dikim öncesi taban gübresi', nitrogen: true, spring: true, detail: '15-15-15 ya da DAP (analize göre).' },
      { from: 5, to: 6, what: 'Dikimden 3–4 hafta sonra azot', nitrogen: true, spring: true, detail: 'Azotlu gübre, sulamayla.' },
      { from: 6, to: 8, what: 'Meyve tutumundan sonra', nitrogen: false, detail: 'Potasyum ağırlıklı gübre, sulamayla.' },
    ],
  },
];

const inRange = (m: number, from: number, to: number) => (from <= to ? m >= from && m <= to : m >= from || m <= to);
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const shiftMonth = (m: number, s: number) => ((m - 1 + s) % 12) + 1;

/** Doğu Anadolu ve yüksek iç bölgelerde ilkbahar adımları ~1 ay geç gelir. */
export function regionShift(lat: number | null, lon: number | null) {
  if (lat === null || lon === null) return 0;
  return lon >= 37.5 && lat >= 38 ? 1 : 0;
}

/** Ürünün şu anki ya da sıradaki azot dönemi (azot içermeyen adımlar atlanır). */
export function nitrogenTiming(cropName: string, month: number, lat: number | null, lon: number | null) {
  const cal = FERT_CALENDARS.find((c) => c.match.test(cropName.toLocaleLowerCase('tr-TR')));
  if (!cal) return null;
  const shift = regionShift(lat, lon);
  const steps = cal.steps.filter((s) => s.nitrogen).map((s) => {
    const from = s.spring ? shiftMonth(s.from, shift) : s.from;
    const to = s.spring ? shiftMonth(s.to, shift) : s.to;
    return { step: s.what, label: from === to ? MONTHS[from - 1] : `${MONTHS[from - 1]}–${MONTHS[to - 1]}`, monthsUntil: inRange(month, from, to) ? 0 : (from - month + 12) % 12 };
  });
  return steps.sort((a, b) => a.monthsUntil - b.monthsUntil)[0] ?? null;
}

/** Yıllık azotun aylara dağılımı (gübre şeridi için). */
export function nitrogenSchedule(cropName: string, lat: number | null, lon: number | null) {
  const cal = FERT_CALENDARS.find((c) => c.match.test(cropName.toLocaleLowerCase('tr-TR')));
  const shift = regionShift(lat, lon);
  return (cal?.steps ?? []).filter((s) => s.nitrogen).map((s) => {
    const from = s.spring ? shiftMonth(s.from, shift) : s.from;
    const to = s.spring ? shiftMonth(s.to, shift) : s.to;
    return { from, to, share: s.share ?? '', name: s.short ?? s.what, label: from === to ? MONTHS[from - 1] : `${MONTHS[from - 1]}–${MONTHS[to - 1]}` };
  });
}

export type FertDecision = { tone: 'ok' | 'watch' | 'act' | 'info'; short: string; text: string; facts: Array<{ label: string; value: string }> };

export function buildFertilizerDecision(input: {
  crop: string;
  month: number;
  lat: number | null;
  lon: number | null;
  rain3Mm: number | null;
  heavyRainSoon: boolean;
  ph: number | null;
  phSource: 'analiz' | 'tahmin' | null;
  phosphorus: number | null; // analizden, ppm (Olsen)
  hasLabAnalysis: boolean;
}): FertDecision {
  const crop = input.crop.toLocaleLowerCase('tr-TR');
  const cal = FERT_CALENDARS.find((c) => c.match.test(crop));
  const facts: FertDecision['facts'] = [];
  if (!cal) {
    return { tone: 'info', short: 'Bu ürün için gübre takvimi henüz yok', text: `${input.crop} için gübre takvimi eklenmedi. Toprak analizine göre uzman önerisi al.`, facts };
  }
  const shift = regionShift(input.lat, input.lon);
  const steps = cal.steps.map((s) => (s.spring && shift ? { ...s, from: shiftMonth(s.from, shift), to: shiftMonth(s.to, shift) } : s));
  const active = steps.find((s) => inRange(input.month, s.from, s.to)) ?? null;
  const next = active ? null : [...steps].sort((a, b) => ((a.from - input.month + 12) % 12) - ((b.from - input.month + 12) % 12))[0];

  if (input.ph !== null) facts.push({ label: 'Toprak pH', value: `${input.ph.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} (${input.phSource === 'analiz' ? 'analiz' : 'uydu tahmini'})` });
  if (input.phosphorus !== null) facts.push({ label: 'Fosfor (analiz)', value: `${input.phosphorus} ppm${input.phosphorus < 8 ? ' · düşük' : input.phosphorus > 20 ? ' · yeterli' : ' · orta'}` });
  if (input.rain3Mm !== null) facts.push({ label: 'Yağış (3 gün)', value: `~${Math.round(input.rain3Mm)} mm` });
  if (shift && cal.steps.some((s) => s.spring)) facts.push({ label: 'Bölge', value: 'İlkbahar adımları ~1 ay geç (Doğu/yüksek bölge)' });

  const extras: string[] = [];
  if (!input.hasLabAnalysis) extras.push('Toprak analizin yok; doz için analiz yaptırman önerilir.');
  if (input.ph !== null && input.ph >= 7.5) extras.push('pH yüksek: azot için amonyum sülfat, üreden daha uygundur.');
  if (input.phosphorus !== null && input.phosphorus > 20 && active?.detail.includes('DAP')) extras.push('Fosfor yeterli: DAP yerine azotlu gübre (AS/üre) yeterli olabilir.');

  if (!active) {
    const stop = cal.stopFrom && input.month >= cal.stopFrom && input.month <= 9 ? cal.stopText : null;
    return {
      tone: 'ok',
      short: next ? `Şu an gübre yok · sıradaki: ${MONTHS[next.from - 1]}` : 'Şu an gübre önerisi yok',
      text: `${cal.label} için bu ay gübreleme dönemi değil.${stop ? ` ${stop}` : ''}${next ? ` Sıradaki adım ${MONTHS[next.from - 1]}${next.to !== next.from ? `–${MONTHS[next.to - 1]}` : ''}: ${next.what}. ${next.detail}` : ''}${extras.length ? ` ${extras.join(' ')}` : ''}`,
      facts,
    };
  }

  facts.unshift({ label: 'Bu dönem', value: active.what });
  let tone: FertDecision['tone'] = 'act';
  let timing = '';
  if (active.nitrogen) {
    if (input.heavyRainSoon) { tone = 'watch'; timing = 'Sağanak bekleniyor; azot yıkanır, yağış geçtikten sonra ver.'; }
    else if ((input.rain3Mm ?? 0) >= 4) timing = `3 gün içinde ~${Math.round(input.rain3Mm ?? 0)} mm yağış bekleniyor; azotu yağıştan hemen önce vermek için uygun zaman.`;
    else { tone = 'watch'; timing = 'Yakında yağış yok; üre toprak yüzeyinde uçabilir. Sulamadan hemen önce ver, toprağa karıştır ya da amonyum sülfat kullan.'; }
  }
  return {
    tone,
    short: `${active.what}${tone === 'act' ? ' · zamanı' : tone === 'watch' && input.heavyRainSoon ? ' · sağanaktan sonra' : ' · sulamayla ver'}`,
    text: `${cal.label}: ${active.what}. ${active.detail} ${timing}${extras.length ? ` ${extras.join(' ')}` : ''}`.trim(),
    facts,
  };
}
