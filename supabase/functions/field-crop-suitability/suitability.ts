// Ürün ve çeşit uygunluğu — saf hesap (ağ yok). Ürün aralıkları: FAO ECOCROP.
export type Range = { absMin: number; optMin: number; optMax: number; absMax: number };
/** evergreen: yıl ortalaması · orchard: Nisan–Ekim ortalaması · warm: en iyi sezonun en zayıf ayı · cool: en iyi sezonun ay ortalaması */
export type Season = 'evergreen' | 'orchard' | 'warm' | 'cool';
export type Crop = {
  key: string; label: string; scientificName: string; ecocropId: number; aliases: string[];
  season: Season; months?: number; winterKillC?: number; chillCu?: number; suggest?: false; t: Range; rain: Range; ph: Range;
};
const r = (absMin: number, optMin: number, optMax: number, absMax: number): Range => ({ absMin, optMin, optMax, absMax });

export const CROPS: Crop[] = [
  { key: 'wheat_bread', label: 'Buğday', scientificName: 'Triticum aestivum', ecocropId: 2114, aliases: ['buğday', 'ekmeklik buğday', 'wheat'], season: 'cool', months: 3, t: r(5, 15, 23, 27), rain: r(300, 750, 900, 1600), ph: r(5.5, 6, 7, 8.5) },
  { key: 'wheat_durum', label: 'Makarnalık Buğday', scientificName: 'Triticum durum', ecocropId: 10582, aliases: ['makarnalık buğday', 'durum buğdayı', 'durum'], season: 'cool', months: 3, t: r(6, 17, 25, 30), rain: r(400, 500, 700, 800), ph: r(5.5, 6, 7, 8.5) },
  { key: 'barley', label: 'Arpa', scientificName: 'Hordeum vulgare', ecocropId: 1232, aliases: ['arpa', 'barley'], season: 'cool', months: 3, t: r(2, 15, 20, 40), rain: r(200, 500, 1000, 2000), ph: r(6, 6.5, 7.5, 8) },
  { key: 'oat', label: 'Yulaf', scientificName: 'Avena sativa', ecocropId: 481, aliases: ['yulaf', 'oat'], season: 'cool', months: 3, t: r(5, 16, 20, 30), rain: r(250, 600, 1000, 1500), ph: r(4.5, 5, 6, 7.5) },
  { key: 'rye', label: 'Çavdar', scientificName: 'Secale cereale', ecocropId: 1929, aliases: ['çavdar', 'rye'], season: 'cool', months: 3, t: r(3, 15, 20, 31), rain: r(400, 600, 1000, 2000), ph: r(4.5, 5.5, 6, 8.2) },
  { key: 'lentil', label: 'Mercimek', scientificName: 'Lens culinaris', ecocropId: 7209, aliases: ['mercimek', 'lentil'], season: 'cool', months: 3, t: r(5, 15, 29, 32), rain: r(250, 600, 1000, 2500), ph: r(4.5, 5.5, 7.5, 8.2) },
  { key: 'chickpea', label: 'Nohut', scientificName: 'Cicer arietinum', ecocropId: 2479, aliases: ['nohut', 'chickpea'], season: 'cool', months: 3, t: r(7, 15, 29, 35), rain: r(300, 600, 1000, 1800), ph: r(4.7, 6, 8.5, 9.5) },
  { key: 'rapeseed', label: 'Kanola', scientificName: 'Brassica napus', ecocropId: 549, aliases: ['kanola', 'kolza', 'rapeseed', 'canola'], season: 'cool', months: 4, t: r(5, 15, 25, 41), rain: r(400, 500, 1000, 2800), ph: r(5.5, 6.5, 7.6, 8) },
  { key: 'potato', label: 'Patates', scientificName: 'Solanum tuberosum', ecocropId: 1971, aliases: ['patates', 'potato'], season: 'cool', months: 4, t: r(7, 15, 25, 30), rain: r(250, 500, 800, 2000), ph: r(4.2, 5, 6.2, 8.5) },
  { key: 'sugar_beet', label: 'Şeker Pancarı', scientificName: 'Beta vulgaris', ecocropId: 514, aliases: ['şeker pancarı', 'pancar', 'sugar beet'], season: 'cool', months: 5, t: r(4, 15, 25, 35), rain: r(500, 600, 800, 1000), ph: r(5.5, 6, 7, 7.5) },
  { key: 'alfalfa', label: 'Yonca', scientificName: 'Medicago sativa', ecocropId: 1428, aliases: ['yonca', 'alfalfa'], season: 'cool', months: 5, t: r(5, 21, 27, 45), rain: r(350, 600, 1200, 2700), ph: r(4.3, 6.5, 7.5, 8.7) },
  { key: 'maize', label: 'Mısır', scientificName: 'Zea mays ssp. mays', ecocropId: 238663, aliases: ['mısır', 'maize', 'corn'], season: 'warm', months: 4, t: r(10, 18, 33, 47), rain: r(400, 600, 1200, 1800), ph: r(4.5, 5, 7, 8.5) },
  { key: 'sunflower', label: 'Ayçiçeği', scientificName: 'Helianthus annuus', ecocropId: 1191, aliases: ['ayçiçeği', 'ay çekirdeği', 'sunflower'], season: 'warm', months: 4, t: r(5, 17, 34, 45), rain: r(300, 600, 1000, 1600), ph: r(5.5, 6, 7.5, 8) },
  { key: 'cotton', label: 'Pamuk', scientificName: 'Gossypium hirsutum', ecocropId: 1160, aliases: ['pamuk', 'cotton'], season: 'warm', months: 5, t: r(15, 22, 36, 42), rain: r(450, 750, 1200, 1500), ph: r(5, 6, 7.5, 9.5) },
  { key: 'soybean', label: 'Soya', scientificName: 'Glycine max', ecocropId: 1150, aliases: ['soya', 'soya fasulyesi', 'soybean'], season: 'warm', months: 4, t: r(10, 20, 33, 38), rain: r(450, 600, 1500, 1800), ph: r(4.5, 5.5, 6.5, 8.4) },
  { key: 'rice', label: 'Çeltik', scientificName: 'Oryza sativa', ecocropId: 1574, aliases: ['çeltik', 'pirinç', 'rice'], suggest: false, season: 'warm', months: 4, t: r(10, 20, 30, 36), rain: r(1000, 1500, 2000, 4000), ph: r(4.5, 5.5, 7, 9) },
  { key: 'tomato', label: 'Domates', scientificName: 'Lycopersicon esculentum', ecocropId: 1379, aliases: ['domates', 'tomato'], season: 'warm', months: 4, t: r(7, 20, 27, 35), rain: r(400, 600, 1300, 1800), ph: r(5, 5.5, 6.8, 7.5) },
  { key: 'almond', label: 'Badem', scientificName: 'Prunus amygdalus', ecocropId: 2397, aliases: ['badem', 'almond'], season: 'orchard', chillCu: 266, t: r(10, 12, 35, 40), rain: r(250, 600, 900, 1500), ph: r(5.5, 6.5, 7, 8) },
  { key: 'pistachio', label: 'Antep Fıstığı', scientificName: 'Pistacia vera', ecocropId: 2386, aliases: ['antep fıstığı', 'antepfıstığı', 'fıstık', 'pistachio'], season: 'orchard', winterKillC: -18, t: r(12, 25, 35, 40), rain: r(250, 400, 700, 1100), ph: r(6, 7, 8, 8.5) },
  { key: 'walnut', label: 'Ceviz', scientificName: 'Juglans regia', ecocropId: 2315, aliases: ['ceviz', 'walnut'], season: 'orchard', winterKillC: -24, t: r(7, 15, 30, 40), rain: r(400, 800, 1700, 2200), ph: r(4.5, 5.5, 6.5, 8.3) },
  { key: 'apricot', label: 'Kayısı', scientificName: 'Prunus armeniaca', ecocropId: 2398, aliases: ['kayısı', 'zerdali', 'apricot'], season: 'orchard', chillCu: 600, t: r(7, 14, 35, 40), rain: r(800, 900, 1300, 1470), ph: r(5, 6.5, 7, 8) },
  { key: 'cherry', label: 'Kiraz', scientificName: 'Prunus avium', ecocropId: 8965, aliases: ['kiraz', 'cherry'], season: 'orchard', chillCu: 548, t: r(6, 18, 28, 40), rain: r(300, 500, 900, 1500), ph: r(4.5, 5.5, 6.5, 7) },
  { key: 'sour_cherry', label: 'Vişne', scientificName: 'Prunus cerasus', ecocropId: 8970, aliases: ['vişne', 'sour cherry'], season: 'orchard', t: r(4, 15, 25, 30), rain: r(500, 800, 1600, 2700), ph: r(4.5, 6, 6.5, 7.5) },
  { key: 'peach', label: 'Şeftali', scientificName: 'Prunus persica', ecocropId: 1796, aliases: ['şeftali', 'nektarin', 'peach'], season: 'orchard', t: r(7, 20, 33, 35), rain: r(750, 900, 1100, 1600), ph: r(4.5, 5.5, 6.3, 7.5) },
  { key: 'apple', label: 'Elma', scientificName: 'Malus domestica', ecocropId: 1407, aliases: ['elma', 'apple'], season: 'orchard', chillCu: 1100, winterKillC: -30, t: r(8, 14, 27, 33), rain: r(500, 700, 2500, 3200), ph: r(4.5, 6, 7, 8) },
  { key: 'pomegranate', label: 'Nar', scientificName: 'Punica granatum', ecocropId: 1829, aliases: ['nar', 'pomegranate'], season: 'orchard', winterKillC: -10, t: r(8, 23, 32, 40), rain: r(400, 900, 1200, 4200), ph: r(5.8, 6.5, 7.5, 8.5) },
  { key: 'fig', label: 'İncir', scientificName: 'Ficus carica', ecocropId: 1071, aliases: ['incir', 'fig'], season: 'orchard', winterKillC: -12, t: r(4, 16, 26, 38), rain: r(300, 700, 1500, 2700), ph: r(4.3, 6, 7, 8.6) },
  { key: 'hazelnut', label: 'Fındık', scientificName: 'Corylus avellana', ecocropId: 2246, aliases: ['fındık', 'hazelnut'], season: 'orchard', t: r(5, 10, 24, 35), rain: r(600, 900, 1100, 1400), ph: r(5.5, 6, 6.5, 7.5) },
  { key: 'grape', label: 'Üzüm', scientificName: 'Vitis vinifera', ecocropId: 2160, aliases: ['üzüm', 'asma', 'bağ', 'grape'], season: 'orchard', t: r(10, 18, 30, 38), rain: r(400, 700, 850, 1200), ph: r(4.5, 5.5, 7.5, 8.5) },
  { key: 'olive', label: 'Zeytin', scientificName: 'Olea europaea', ecocropId: 1553, aliases: ['zeytin', 'olive'], season: 'evergreen', winterKillC: -10, t: r(5, 20, 34, 40), rain: r(200, 400, 700, 1200), ph: r(5.3, 6, 7, 8.5) },
  { key: 'orange', label: 'Portakal', scientificName: 'Citrus sinensis', ecocropId: 720, aliases: ['portakal', 'narenciye', 'turunçgil', 'orange'], season: 'evergreen', winterKillC: -10, t: r(13, 20, 30, 38), rain: r(450, 1200, 2000, 2700), ph: r(4, 5, 6, 8.3) },
  { key: 'mandarin', label: 'Mandalina', scientificName: 'Citrus reticulata', ecocropId: 718, aliases: ['mandalina', 'mandarin'], season: 'evergreen', t: r(12, 23, 34, 38), rain: r(300, 1200, 1800, 4000), ph: r(5.5, 6, 6.8, 8.3) },
  { key: 'lemon', label: 'Limon', scientificName: 'Citrus limon', ecocropId: 714, aliases: ['limon', 'lemon'], season: 'evergreen', winterKillC: -6, t: r(12, 15, 28, 36), rain: r(300, 1000, 2300, 4000), ph: r(5.5, 6.5, 7, 8) },
];

const fold = (v: unknown) => String(v ?? '').trim().toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** Tam kelime eşleşmesi; birden çok ad uyarsa en uzunu ("makarnalık buğday" > "buğday", "narenciye" ≠ "nar"). */
export function cropFor(value: unknown): Crop | null {
  const n = ` ${fold(value)} `;
  if (!n.trim() || / yer fisti/.test(n)) return null;
  let best: { crop: Crop; len: number } | null = null;
  for (const crop of CROPS) for (const alias of crop.aliases) {
    const a = fold(alias);
    if (n.includes(` ${a} `) && (!best || a.length > best.len)) best = { crop, len: a.length };
  }
  return best?.crop ?? null;
}

export type Water = 'irrigated' | 'partial' | 'rainfed';
export function waterOf(value: unknown): Water {
  const n = fold(value);
  return ['irrigated', 'sulu'].includes(n) ? 'irrigated' : ['partial', 'kismi'].includes(n) ? 'partial' : 'rainfed';
}

export type Climate = {
  monthlyC: number[] | null; // 12 ay
  annualRainMm: number | null;
  winterMinsC: number[]; // her kışın en düşük sıcaklığı
  winterChillCu?: number[]; // her kışın toplam Utah soğuklama birimi
};

export function rangeScore(v: number | null, x: Range): number | null {
  if (v === null || !Number.isFinite(v)) return null;
  if (v < x.absMin || v > x.absMax) return 0;
  if (v >= x.optMin && v <= x.optMax) return 100;
  return v < x.optMin ? ((v - x.absMin) / (x.optMin - x.absMin)) * 100 : ((x.absMax - v) / (x.absMax - x.optMax)) * 100;
}
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

export function temperatureFit(crop: Crop, m: number[] | null): { value: number; score: number; label: string } | null {
  if (!m || m.length !== 12 || m.some((x) => !Number.isFinite(x))) return null;
  if (crop.season === 'evergreen' || crop.season === 'orchard') {
    const value = mean(crop.season === 'evergreen' ? m : m.slice(3, 10));
    return { value, score: rangeScore(value, crop.t)!, label: crop.season === 'evergreen' ? 'Yıllık ortalama sıcaklık' : 'Nisan–Ekim sıcaklığı' };
  }
  const n = crop.months ?? 4;
  let best = { value: mean(m), score: -1 };
  for (let s = 0; s < 12; s++) {
    const window = Array.from({ length: n }, (_, i) => m[(s + i) % 12]);
    const scores = window.map((x) => rangeScore(x, crop.t)!);
    const score = Math.min(...scores) === 0 ? 0 : crop.season === 'warm' ? Math.min(...scores) : mean(scores);
    if (score > best.score) best = { value: mean(window), score };
  }
  return { ...best, label: `En uygun ${n} ayın sıcaklığı` };
}

/** Yağış eksiği karekökle yumuşatılır: kışlıklar ve derin köklü ağaçlar toprakta biriken suyu kullanır,
 *  düz orana göre kuru koşulda yaygın yetişen buğday bile "zayıf" çıkıyordu. Yağış fazlası tek başına ürünü elemez. */
export function waterScore(crop: Crop, rain: number | null, water: Water): number | null {
  if (rain === null || !Number.isFinite(rain)) return water === 'irrigated' ? 100 : null;
  if (rain >= crop.rain.optMin) return rain > crop.rain.absMax * 1.3 ? 40 : 75 + 0.25 * rangeScore(rain, crop.rain)!;
  // Kışlık ve ağaçlarda FAO alt sınırı %30 esnetilir: Urfa'da susuz makarnalık buğday 0 çıkıyordu. Yazlıklarda sınır aynen kalır.
  const floor = crop.season === 'warm' ? crop.rain.absMin : crop.rain.absMin * 0.7;
  const dry = Math.sqrt(Math.max(0, (rain - floor) / (crop.rain.optMin - floor))) * 100;
  return water === 'irrigated' ? 100 : water === 'partial' ? (dry + 100) / 2 : dry;
}

/** Kış soğuklaması ihtiyacının dolduğu yılların oranı (badem için en az isteyen çeşit esas alınır). */
export function chillScore(crop: Crop, cu: number[] | undefined): number | null {
  if (crop.chillCu === undefined || !cu?.length) return null;
  return mean(cu.map((x) => Math.min(1, x / crop.chillCu!))) * 100;
}

export function winterScore(crop: Crop, mins: number[]): number | null {
  if (crop.winterKillC === undefined || !mins.length) return null;
  return (mins.filter((x) => x > crop.winterKillC!).length / mins.length) * 100;
}

/** pH anaç ve çeşitle yönetilebildiği, veri de 250 m'lik tahmin olduğu için en çok 15 puan kırar;
 *  aralığın bir birimden fazla dışındaysa puanı 40 ile sınırlar. */
export function overall(parts: { temp: number | null; water: number | null; winter: number | null; chill: number | null; ph: number | null }, phValue: number | null, crop: Crop) {
  const main = [parts.temp, parts.water, parts.winter, parts.chill].filter((x): x is number => x !== null);
  if (parts.temp === null || parts.water === null) return null;
  let s = Math.min(...main);
  if (parts.ph !== null) s *= 0.85 + 0.15 * (parts.ph / 100);
  if (phValue !== null && (phValue < crop.ph.absMin - 1 || phValue > crop.ph.absMax + 1)) s = Math.min(s, 40);
  return Math.round(s);
}

export function bandOf(s: number | null) {
  if (s === null) return { band: 'veri_yetersiz', label: 'Veri yetersiz' };
  if (s >= 75) return { band: 'cok_uygun', label: 'Çok uygun' };
  if (s >= 55) return { band: 'uygun', label: 'Uygun' };
  if (s >= 35) return { band: 'sinirli', label: 'Sınırlı uygun' };
  return { band: 'uygun_degil', label: 'Zayıf' };
}

export function screen(crop: Crop, c: Climate, ph: number | null, water: Water) {
  const t = temperatureFit(crop, c.monthlyC);
  const temp = t?.score ?? null;
  const wet = waterScore(crop, c.annualRainMm, water);
  const winter = winterScore(crop, c.winterMinsC);
  const chill = chillScore(crop, c.winterChillCu);
  const phS = rangeScore(ph, crop.ph);
  const score = overall({ temp, water: wet, winter, chill, ph: phS }, ph, crop);
  const round = (x: number | null, d = 0) => (x === null ? null : Math.round(x * 10 ** d) / 10 ** d);
  const factors = [
    { key: 'temperature', label: t?.label ?? 'Sıcaklık', value: round(t?.value ?? null, 1), unit: '°C', score: round(temp), rule: crop.t, evidence: null },
    { key: 'rainfall', label: water === 'rainfed' ? 'Yıllık yağış' : 'Su (yağış + sulama)', value: round(c.annualRainMm), unit: 'mm/yıl', score: round(wet), rule: crop.rain, evidence: null },
    ...(winter === null ? [] : [{ key: 'winter', label: 'Kışın en düşük sıcaklık', value: round(Math.min(...c.winterMinsC), 1), unit: '°C', score: round(winter), rule: crop.t, evidence: null }]),
    ...(chill === null ? [] : [{ key: 'chill', label: 'Kış soğuklaması', value: round(mean(c.winterChillCu!)), unit: 'CU', score: round(chill), rule: r(0, crop.chillCu!, 9999, 9999), evidence: null }]),
    { key: 'soil_ph', label: 'Toprak pH (tahmin)', value: round(ph, 1), unit: 'pH', score: round(phS), rule: crop.ph, evidence: null },
  ];
  const known = factors.filter((f) => f.score !== null);
  const worst = known.filter((f) => f.key !== 'soil_ph').sort((a, b) => a.score! - b.score!)[0] ?? null;
  const limiting = worst && worst.score! < 90 ? worst : known.find((f) => f.key === 'soil_ph' && f.score! < 90) ?? null;
  return {
    score, ...bandOf(score),
    confidence: score === null ? 'unavailable' : known.length === factors.length ? 'medium' : 'low',
    limitingFactor: limiting ? { key: limiting.key, label: limiting.label, score: limiting.score, value: limiting.value, unit: limiting.unit } : null,
    factors,
    method: 'FAO ECOCROP aralıkları; puanı en zayıf iklim etkeni belirler; pH en çok 15 puan düşürür.',
    missingFactors: factors.filter((f) => f.score === null).map((f) => f.key),
  };
}

// ---- Çeşit ----
export type SeasonDay = { md: string; cu: number; gdh: number; min: number };
export type SeasonRow = { start_year: number; days: SeasonDay[] };
export type Requirement = { variety_key: string | null; chill_cu: number; heat_gdh: number | null; confidence: string | null; label?: string; offsetDays?: number };
/** Badem: yalnız TTSM listesinde tescilli çeşitler. Çiçek farkı Gaziantep'te ölçüldü (Atlı 2019, TÜTAD 6(2):222-229, 2012–2013),
 *  Nonpareil = 0. Tarih, yerel gözlemle ayarlanan Ferragnes modelinden bu farkla bulunur. */
const ALMOND_DAYS: Array<[string, string, number]> = [
  ['peerless', 'Peerless', -1], ['nonpareil', 'Nonpareil', 0], ['texas', 'Texas', 2], ['ferrastar', 'Ferrastar', 2], ['bozkurt', 'Bozkurt', 4],
  ['ne plus ultra', 'Ne Plus Ultra', 6], ['halitbey', 'Halitbey', 6], ['ferragnes', 'Ferragnes', 8], ['yaltinski', 'Yaltinski', 9], ['ferraduel', 'Ferraduel', 10],
];
export function almondRequirements(rows: Requirement[]): Requirement[] {
  const base = rows.find((x) => x.variety_key === 'ferragnes');
  return base ? ALMOND_DAYS.map(([variety_key, label, d]) => ({ ...base, variety_key, label, offsetDays: d - 8 })) : [];
}
/** Tam çiçek ve küçük meyvede %10 kayıp sıcaklığı: UC (badem), WSU/MSU (kiraz, kayısı). */
export const FROST_LIMITS: Record<string, { bloom: number; fruit: number }> = {
  badem: { bloom: -2.2, fruit: -1.1 }, kiraz: { bloom: -2.2, fruit: -2.2 }, kayisi: { bloom: -2.8, fruit: -2.2 },
};
export const BLOOM_KEYS: Record<string, string> = { almond: 'badem', cherry: 'kiraz', apricot: 'kayisi', apple: 'elma' };

function runSeason(days: SeasonDay[], req: Requirement) {
  let cu = 0; let heat = 0; let met = -1; let bloom = -1;
  for (let i = 0; i < days.length; i++) {
    if (met < 0) { cu = Math.max(0, cu + days[i].cu); if (cu >= req.chill_cu) met = i; }
    else if (req.heat_gdh !== null) { heat += days[i].gdh; if (heat >= req.heat_gdh) { bloom = i; break; } }
  }
  return { met, bloom };
}

/** Son kışlarda her çeşit: soğuklaması doldu mu, tahmini çiçek günü, o dönemde don sınırı aşıldı mı. */
export function rankVarieties(cropKey: string, reqs: Requirement[], seasons: SeasonRow[], coldAdjustC = 0) {
  const limit = FROST_LIMITS[cropKey];
  const adjust = Math.min(0, coldAdjustC);
  const items = reqs.filter((q) => q.variety_key).map((q) => {
    let chillYears = 0; let frostYears = 0; let points = 0; const blooms: string[] = [];
    for (const s of seasons) {
      const run = runSeason(s.days, q);
      const met = run.met;
      const bloom = run.bloom < 0 ? -1 : Math.max(0, Math.min(s.days.length - 1, run.bloom + (q.offsetDays ?? 0)));
      if (met >= 0) chillYears++;
      if (met < 0) continue;
      if (q.heat_gdh === null || !limit) { points += 100; continue; }
      if (bloom < 0) continue;
      blooms.push(s.days[bloom].md);
      // Model birkaç gün yanılabildiği için çiçek ±5 gün, küçük meyve sonraki 20 gün.
      let margin = Infinity;
      for (let i = Math.max(0, bloom - 5); i <= Math.min(s.days.length - 1, bloom + 25); i++) {
        margin = Math.min(margin, s.days[i].min + adjust - (i <= bloom + 5 ? limit.bloom : limit.fruit));
      }
      if (margin <= 0) frostYears++;
      points += Math.max(0, Math.min(100, 50 + margin * 25)); // sınırda 50, 2 °C pay varsa 100
    }
    const sorted = [...blooms].sort();
    return {
      key: q.variety_key!, label: q.label ?? null, score: seasons.length ? Math.round(points / seasons.length) : null,
      bloomEarliest: sorted[0] ?? null, bloomMedian: sorted[Math.floor((sorted.length - 1) / 2)] ?? null, bloomLatest: sorted.at(-1) ?? null,
      frostYears: limit && q.heat_gdh !== null ? frostYears : null, chillYears, years: seasons.length, confidence: q.confidence,
    };
  });
  return items.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || String(b.bloomMedian ?? '').localeCompare(String(a.bloomMedian ?? '')) || a.key.localeCompare(b.key, 'tr'));
}
