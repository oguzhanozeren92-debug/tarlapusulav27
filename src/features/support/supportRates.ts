// Bitkisel üretim destekleri: 8859 sayılı Karar (29.08.2024), 10394 (14.09.2025) ve 11781 (08.09.2026) değişiklikleri.
// Tutar = yılın katsayı değeri × ürünün katsayısı.
export type SupportYear = 2025 | 2026 | 2027;
export const SUPPORT_YEARS: SupportYear[] = [2027, 2026, 2025];

export const SUPPORT_YEAR_INFO: Record<SupportYear, { value: number; decree: string; source: string }> = {
  2025: { value: 244, decree: '8859 sayılı Karar', source: 'https://www.lexpera.com.tr/resmi-gazete/metin/2025-2027-yillarinda-yapilacak-bitkisel-uretime-yonelik-desteklemeler-ile-diger-bazi-tarimsal' },
  2026: { value: 367, decree: '11781 sayılı Karar', source: 'https://www.mevzuat.gov.tr/MevzuatMetin/20.5.8859.pdf' },
  2027: { value: 442, decree: '11781 sayılı Karar', source: 'https://www.mevzuat.gov.tr/MevzuatMetin/20.5.8859.pdf' },
};

type ByYear = number | Record<SupportYear, number>;
interface CropDefinition {
  id: string;
  name: string;
  base: ByYear;
  planned?: ByYear;
  water?: number;
  seed?: ByYear;
  /** Tablo 5: destek yalnız yurt içinde ıslah edilen çeşitlere ödenir. */
  domesticSeedOnly?: boolean;
  sapling?: number;
  /** 2026’dan itibaren su kısıtı olan havzada hiç destek ödenmez. */
  waterExcluded?: boolean;
  greenhouse?: boolean;
}

const y = (y2025: number, y2026: number, y2027: number): Record<SupportYear, number> => ({ 2025: y2025, 2026: y2026, 2027: y2027 });

const CROPS: CropDefinition[] = [
  { id: 'wheat', name: 'Buğday', base: 1.3, planned: 1.3, water: 1.4, seed: y(0.5, 0.56, 0.56) },
  { id: 'barley', name: 'Arpa', base: 1.3, planned: 1.3, water: 1.4, seed: y(0.5, 0.56, 0.56) },
  { id: 'rye-oat', name: 'Çavdar, yulaf, tritikale', base: 1.3, seed: y(0.5, 0.56, 0.56) },
  { id: 'corn', name: 'Mısır (dane)', base: y(1, 1.3, 1.3), planned: y(1, 1.3, 1.3), seed: y(0.6, 0.6, 1), domesticSeedOnly: true, waterExcluded: true },
  { id: 'rice', name: 'Çeltik', base: 2.25, seed: y(0.5, 0.56, 1.5) },
  { id: 'cotton', name: 'Pamuk (kütlü)', base: 2.25, planned: 2.25, seed: y(0.6, 0, 0), domesticSeedOnly: true },
  { id: 'sunflower', name: 'Ayçiçeği (yağlık)', base: 1.5, planned: 1.5, water: 1.2, seed: 0.6, domesticSeedOnly: true },
  { id: 'soy', name: 'Soya', base: 1.5, planned: 1.5, seed: y(0.6, 0.6, 1) },
  { id: 'canola', name: 'Kolza (kanola)', base: 1.5, planned: 1.5, seed: 0.2 },
  { id: 'dry-bean', name: 'Fasulye (kuru)', base: 1.5, planned: 1.5, seed: y(0.5, 0.56, 1.5) },
  { id: 'safflower', name: 'Aspir', base: 1, planned: 1, water: 0.8, seed: 0.2 },
  { id: 'chickpea', name: 'Nohut', base: 1, planned: y(1, 1, 2), water: 0.8, seed: y(0.4, 0.4, 1) },
  { id: 'lentil', name: 'Mercimek', base: 1, planned: y(1, 1, 2), water: 0.8, seed: y(0.4, 0.4, 0.8) },
  { id: 'potato', name: 'Patates', base: 1, planned: 1, seed: 2.2, waterExcluded: true },
  { id: 'dry-onion', name: 'Soğan (kuru)', base: 1, planned: 1 },
  { id: 'hazelnut', name: 'Fındık', base: 1.5, sapling: 5 },
  { id: 'tea', name: 'Çay', base: 1.5 },
  { id: 'orchard', name: 'Meyve bahçesi', base: 1, sapling: 5 },
  { id: 'greenhouse', name: 'Örtüaltı (sera)', base: 1, greenhouse: true },
  { id: 'other', name: 'Diğer ürünler', base: 1 },
  { id: 'fallow', name: 'Nadas', base: 0.3 },
];

export interface CropSupportRate {
  id: string;
  name: string;
  category: string;
  baseRatePerDekar: number;
  plannedRatePerDekar: number;
  waterScarcityRatePerDekar: number;
  certifiedSeedRatePerDekar: number;
  certifiedFidanRatePerDekar: number;
  waterScarcityExclusion: boolean;
  domesticSeedOnly: boolean;
  greenhouse: boolean;
}

const pick = (value: ByYear | undefined, year: SupportYear) => value === undefined ? 0 : typeof value === 'number' ? value : value[year];

export function supportAmount(year: SupportYear, coefficient: number) {
  return Math.round(SUPPORT_YEAR_INFO[year].value * coefficient * 100) / 100;
}

export function cropSupportRates(year: SupportYear): CropSupportRate[] {
  return CROPS.map((crop) => {
    const base = pick(crop.base, year);
    const planned = pick(crop.planned, year);
    return {
      id: crop.id,
      name: crop.name,
      category: planned > 0 ? 'Temel · planlı üretim ayrıca eklenir' : 'Temel destek',
      baseRatePerDekar: supportAmount(year, base),
      plannedRatePerDekar: supportAmount(year, planned),
      waterScarcityRatePerDekar: supportAmount(year, crop.water ?? 0),
      certifiedSeedRatePerDekar: supportAmount(year, pick(crop.seed, year)),
      certifiedFidanRatePerDekar: supportAmount(year, crop.sapling ?? 0),
      waterScarcityExclusion: Boolean(crop.waterExcluded) && year >= 2026,
      domesticSeedOnly: Boolean(crop.domesticSeedOnly),
      greenhouse: Boolean(crop.greenhouse),
    };
  });
}

const CROP_WORDS: Array<[RegExp, string]> = [
  [/sera|ortualti/, 'greenhouse'],
  [/bugday/, 'wheat'], [/arpa/, 'barley'], [/cavdar|yulaf|tritikale/, 'rye-oat'],
  [/silaj/, 'other'], [/misir/, 'corn'], [/celtik|pirinc/, 'rice'], [/pamuk/, 'cotton'], [/aycice/, 'sunflower'], [/soya/, 'soy'],
  [/kanola|kolza/, 'canola'], [/kuru fasulye|fasulye \(kuru\)/, 'dry-bean'], [/aspir/, 'safflower'], [/nohut/, 'chickpea'], [/mercimek/, 'lentil'],
  [/patates/, 'potato'], [/kuru sogan|sogan \(kuru\)/, 'dry-onion'], [/findik/, 'hazelnut'], [/^cay\b/, 'tea'], [/nadas/, 'fallow'],
  [/badem|ceviz|elma|armut|ayva|kayisi|kiraz|visne|erik|seftali|nektarin|fistig|zeytin|uzum|\bbag\b|incir|\bnar\b|\bdut\b|portakal|limon|mandalina|greyfurt|hurma|kestane|muz|kivi/, 'orchard'],
];

/** Tarlanın ürün adını destek tablosundaki ürüne eşler; ad sadeleştirilmiş (küçük harf, Türkçe karaktersiz) gelir. */
export function supportCropId(normalizedName: string) {
  const name = normalizedName.trim();
  if (/yer ?fistig/.test(name)) return 'other';
  return CROP_WORDS.find(([pattern]) => pattern.test(name))?.[1] ?? 'other';
}

export const YOUNG_WOMAN_GREENHOUSE_COEFFICIENT = 3;
export const ORGANIC_COEFFICIENTS = {
  group1: { individual: 1.2, group: 0.6 },
  group2: { individual: 0.6, group: 0.3 },
  group3: { individual: 0.4, group: 0.2 },
};
export const GOOD_FARMING_COEFFICIENTS = {
  group1: { individual: 0.7, group: 0.35, coveredIndividual: 1.7, coveredGroup: 0.85 },
  group2: { individual: 0.6, group: 0.3 },
  group3: { individual: 0.4, group: 0.2 },
};
