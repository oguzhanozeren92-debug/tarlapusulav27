// Buğday, üzüm, Antep fıstığı ve kayısı için yıllık azot.
// Buğday, bağ, Antep fıstığı (kuru): Türkiye Gübre ve Gübreleme Rehberi tabloları (Ülgen ve Yurtsever, 1995);
//   kg saf N/da; sütunlar toprağın organik maddesi: 0–1 | 1,1–2 | 2,1–3 | 3+ (%).
// Kayısı: Tarım ve Orman Bakanlığı kayısı broşürü; 2. yıldan itibaren her yaş için ağaca 100–150 g amonyum sülfat (%21).
// Sulu Antep fıstığı: CDFA/UC Davis; 1.000 birim kuru kabuklu ürün = 28 birim N, damlada %70, karıkta %50 etkinlik.
import { nitrogenSeason } from './almondNitrogen';

type Row = [number, number, number, number];
type Region = 'trakya' | 'marmara' | 'karadeniz' | 'orta' | 'dogu' | 'ege' | 'akdeniz' | 'guneydogu';
type Water = 'sulu' | 'kuru';
export type Irrigation = 'irrigated' | 'rainfed' | 'partial' | null;
export type RegionalCrop = 'bugday' | 'uzum' | 'antep' | 'kayisi';

const REGION_LABEL: Record<Region, string> = {
  trakya: 'Trakya', marmara: 'Marmara', karadeniz: 'Karadeniz', orta: 'Orta Anadolu', dogu: 'Doğu Anadolu',
  ege: 'Ege', akdeniz: 'Akdeniz', guneydogu: 'Güneydoğu Anadolu',
};
// Isparta ve Burdur için rehberde ayrı "Göller" tablosu var; rakamları elimizde olmadığından bölge verilmez.
const REGION_CITIES: Record<Region, string> = {
  trakya: 'Edirne,Kırklareli,Tekirdağ',
  marmara: 'İstanbul,Çanakkale,Balıkesir,Bursa,Bilecik,Kocaeli,Sakarya,Yalova',
  karadeniz: 'Amasya,Artvin,Bartın,Bayburt,Bolu,Çorum,Düzce,Giresun,Gümüşhane,Karabük,Kastamonu,Ordu,Rize,Samsun,Sinop,Tokat,Trabzon,Zonguldak',
  orta: 'Aksaray,Ankara,Çankırı,Eskişehir,Karaman,Kayseri,Kırıkkale,Kırşehir,Konya,Nevşehir,Niğde,Sivas,Yozgat',
  dogu: 'Ağrı,Ardahan,Bingöl,Bitlis,Elazığ,Erzincan,Erzurum,Hakkari,Iğdır,Kars,Malatya,Muş,Tunceli,Van',
  ege: 'Afyonkarahisar,Afyon,Aydın,Denizli,İzmir,Kütahya,Manisa,Muğla,Uşak',
  akdeniz: 'Adana,Antalya,Hatay,Kahramanmaraş,Mersin,Osmaniye',
  guneydogu: 'Adıyaman,Batman,Diyarbakır,Gaziantep,Kilis,Mardin,Siirt,Şanlıurfa,Şırnak',
};
const norm = (v: string) => v.trim().toLocaleLowerCase('tr-TR').replace(/i̇/g, 'i').replace(/â/g, 'a');
const CITY_REGION = new Map<string, Region>(
  (Object.entries(REGION_CITIES) as Array<[Region, string]>).flatMap(([r, list]) => list.split(',').map((c) => [norm(c), r] as [string, Region])),
);
export const regionOfCity = (city: string | null | undefined): Region | null => CITY_REGION.get(norm(String(city ?? ''))) ?? null;

const WHEAT: Record<Region, Record<Water, Row>> = {
  trakya: { sulu: [17, 16, 15, 12], kuru: [10, 8, 7, 6] },
  marmara: { sulu: [17, 16, 15, 12], kuru: [10, 9, 8, 7] },
  karadeniz: { sulu: [15, 13, 11, 9], kuru: [10, 9, 8, 7] },
  orta: { sulu: [16, 15, 14, 12], kuru: [9, 8, 7, 5] },
  dogu: { sulu: [13, 11, 9, 8], kuru: [9, 8, 6, 5] },
  ege: { sulu: [17, 16, 15, 12], kuru: [13, 12, 11, 8] },
  akdeniz: { sulu: [18, 17, 16, 14], kuru: [14, 13, 12, 10] },
  guneydogu: { sulu: [16, 15, 14, 12], kuru: [9, 8, 7, 6] },
};
const GRAPE: Record<Region, Record<Water, Row>> = {
  trakya: { sulu: [14, 12, 11, 10], kuru: [10, 9, 8, 7] },
  marmara: { sulu: [15, 13, 12, 10], kuru: [10, 9, 8, 7] },
  karadeniz: { sulu: [15, 13, 11, 9], kuru: [10, 8, 7, 7] },
  orta: { sulu: [15, 13, 12, 11], kuru: [10, 8, 7, 6] },
  dogu: { sulu: [13, 12, 10, 7], kuru: [10, 9, 8, 7] },
  ege: { sulu: [14, 13, 11, 9], kuru: [9, 8, 8, 7] },
  akdeniz: { sulu: [16, 15, 14, 12], kuru: [12, 11, 10, 8] },
  guneydogu: { sulu: [16, 14, 12, 10], kuru: [11, 10, 9, 7] },
};
const PISTACHIO_DRY: Row = [10, 8, 7, 5];
const PISTACHIO_N_PER_KG = 0.028;
const UREA = 0.46;
const AMSUL = 0.21;
export const MAX_PISTACHIO_YIELD = 700;

export function regionalCropOf(crop: string): RegionalCrop | null {
  const c = crop.toLocaleLowerCase('tr-TR');
  if (/buğday|bugday/.test(c) && !/kara\s?bu/.test(c)) return 'bugday';
  if (/üzüm|uzum/.test(c) && !/frenk/.test(c)) return 'uzum';
  if (/antep/.test(c)) return 'antep';
  if (/kayısı|kayisi/.test(c)) return 'kayisi';
  return null;
}
export const isValidPistachioYield = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_PISTACHIO_YIELD;

export type RegionalNitrogen = {
  /** Kapalı satırın başlığı; miktar verilemiyorsa null. */
  headline: string | null;
  /** Pusula logosundaki kısa miktar; örn. "yıllık toplam ~8 kg/da". */
  brief: string | null;
  assumption: string | null;
  intro: string;
  rows: Array<{ label: string; value: string }>;
  note: string | null;
  source: string | null;
  ask: 'year' | 'pistachio-yield' | null;
};

const kg = (v: number) => Math.round(v).toLocaleString('tr-TR');
const total = (v: number) => kg(v >= 100 ? Math.round(v / 10) * 10 : v);
const omClass = (om: number) => (om <= 1 ? 0 : om <= 2 ? 1 : om <= 3 ? 2 : 3);
const GUIDE = 'Kaynak: Türkiye Gübre ve Gübreleme Rehberi (Ülgen ve Yurtsever).';
const TOTAL_NOTE = 'Bu, yılın toplamıdır; hepsini bir kerede verme. Üre ya da amonyum sülfattan birini seç.';
const MANURE = 'Ahır gübresi ya da başka azotlu gübre veriyorsan miktarı azalt.';

export function buildRegionalNitrogen(input: {
  crop: string; city: string | null; year: number; month: number;
  plantingYear: number | null; bearing: boolean | null; irrigation: Irrigation;
  organicMatter: number | null; area: number | null; pistachioYield: number | null;
}): RegionalNitrogen | null {
  const crop = regionalCropOf(input.crop);
  if (!crop) return null;
  const season = nitrogenSeason(input.year, input.month);
  const py = input.plantingYear;
  const age = py !== null && Number.isInteger(py) && py >= 1900 && py <= input.year ? season - py : null;
  const only = (intro: string, ask: RegionalNitrogen['ask'] = null, source: string | null = null): RegionalNitrogen =>
    ({ headline: null, brief: null, assumption: null, intro, rows: [], note: null, source, ask });
  const area = input.area && input.area > 0 ? input.area : null;
  const doseRows = (label: string, n: number) => [
    { label: `${label} saf azot`, value: `~${kg(n)} kg/da` },
    { label: 'üre / amonyum sülfat', value: `~${kg(n / UREA)} / ~${kg(n / AMSUL)} kg/da` },
  ];

  if (crop === 'kayisi') {
    if (age === null) return only('Kayısının azot miktarını hesaplamak için dikim yılı gerekli.', 'year');
    if (age < 2) return only('Kayısıda azot ikinci yıldan itibaren verilir. Dikimde ahır gübresi verdiysen ilk yıl azotlu gübre gerekmez.', null, 'Kaynak: Tarım ve Orman Bakanlığı kayısı broşürü.');
    const a = Math.min(age, 30);
    const asMin = a * 100, asMax = a * 150;
    const kgTree = (g: number) => (g / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
    return {
      headline: `${season}: ağaç başına ${kgTree(asMin)}–${kgTree(asMax)} kg amonyum sülfat`,
      brief: `yıllık toplam ${kgTree(asMin)}–${kgTree(asMax)} kg/ağaç amonyum sülfat`,
      assumption: null,
      intro: `${season} sezonunda ağaçlar ${age} yaşında. Kayısıda her yaş için ağaca 100–150 g amonyum sülfat hesaplanır.`,
      rows: [
        { label: 'Amonyum sülfat (%21)', value: `${kgTree(asMin)}–${kgTree(asMax)} kg/ağaç` },
        { label: 'Saf azot karşılığı', value: `${kg(asMin * AMSUL)}–${kg(asMax * AMSUL)} g/ağaç` },
      ],
      note: `Üçte ikisini çiçekten yaklaşık üç hafta önce, üçte birini mayısta ilk suyla ver. Taç altına serpip toprağa karıştır. ${MANURE}`,
      source: 'Kaynak: Tarım ve Orman Bakanlığı kayısı broşürü.', ask: null,
    };
  }

  const omKnown = input.organicMatter !== null && Number.isFinite(input.organicMatter) && input.organicMatter >= 0 && input.organicMatter <= 20;
  const col = omKnown ? omClass(input.organicMatter as number) : 1;
  const omText = omKnown ? `analizdeki organik maddeye (%${(input.organicMatter as number).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}) göre` : 'organik madde %1–2 varsayılarak';
  const omAssumption = omKnown ? null : 'Organik madde %1–2 varsayımı';
  const waters: Water[] = input.irrigation === 'irrigated' ? ['sulu'] : input.irrigation === 'rainfed' ? ['kuru'] : ['kuru', 'sulu'];

  if (crop === 'antep') {
    if (age === null) return only('Antep fıstığının azot miktarını hesaplamak için dikim yılı gerekli.', 'year');
    if (age < 8 || input.bearing === false) {
      return only(`${season} sezonunda bahçe ${age} yaşında. Verime yatmamış fıstıkta dekara güvenilir bir resmî miktar yok; toprak analizine göre az miktarda ver.`);
    }
    const rows: RegionalNitrogen['rows'] = [];
    const parts: string[] = [];
    if (waters.includes('kuru')) {
      const n = PISTACHIO_DRY[col];
      rows.push(...doseRows('Kuru bahçede', n));
      parts.push(waters.length > 1 ? `kuruda ~${kg(n)}` : `~${kg(n)}`);
    }
    const y = isValidPistachioYield(input.pistachioYield) ? input.pistachioYield : null;
    const irrigated = waters.includes('sulu');
    if (irrigated && y !== null) {
      const drip = (y * PISTACHIO_N_PER_KG) / 0.7, furrow = (y * PISTACHIO_N_PER_KG) / 0.5;
      rows.push(...doseRows('Damlamayla', drip), ...doseRows('Karık/salma suyla', furrow));
      parts.push(`damlada ~${kg(drip)}`);
    }
    const intro = [
      `${season} sezonunda ağaçlar ${age} yaşında.`,
      waters.includes('kuru') ? `Kuru bahçe miktarı Güneydoğu tablosundan, ${omText} alındı.` : '',
      irrigated ? (y !== null ? `Sulu bahçe dekara ${kg(y)} kg kuru kabuklu verime göre hesaplandı.` : 'Sulu bahçede azot verime göre hesaplanır; beklediğin kuru kabuklu verimi gir.') : '',
    ].filter(Boolean).join(' ');
    return {
      headline: parts.length ? `${season}: dekara ${parts.join(', ')} kg azot` : null,
      brief: parts.length ? `yıllık toplam ${parts.join(', ')} kg/da` : null,
      assumption: waters.includes('kuru') ? omAssumption : null, intro, rows,
      note: rows.length ? `${TOTAL_NOTE} ${MANURE}${irrigated && y !== null ? ' Yok yılında ağaç gelecek yıl için azot depolar; düşük verim diye azotu tamamen kesme.' : ''}` : null,
      source: [waters.includes('kuru') ? GUIDE : '', irrigated ? 'Sulu bahçe: Kaliforniya (CDFA/UC Davis) Antep fıstığı rehberi.' : ''].filter(Boolean).join(' '),
      ask: irrigated ? 'pistachio-yield' : null,
    };
  }

  const name = crop === 'bugday' ? 'Buğday' : 'Bağ';
  const region = regionOfCity(input.city);
  if (!region) return only(`${name} için azot tablosu bölgeye göre değişir. ${input.city ? `${input.city} için doğrulanmış tablo henüz yok; toprak analizine göre ver.` : 'Tarlanın ili kayıtlı olmadığı için miktar hesaplanamadı.'}`);
  if (crop === 'uzum' && ((age !== null && age < 3) || input.bearing === false)) {
    return only(`${age !== null ? `${season} sezonunda bağ ${age} yaşında. ` : ''}Tablo verimdeki bağlar içindir; genç bağda toprak analizine göre az miktarda ver.`);
  }
  const table = (crop === 'bugday' ? WHEAT : GRAPE)[region];
  const doses = waters.map((w) => ({ w, n: table[w][col] }));
  const parts = doses.map((d) => (waters.length > 1 ? `${d.w === 'kuru' ? 'kuruda' : 'suluda'} ~${kg(d.n)}` : `~${kg(d.n)}`)).join(', ');
  const rows = doses.flatMap((d) => doseRows(d.w === 'kuru' ? 'Kuru' : 'Sulu', d.n));
  if (area) rows.push({ label: 'Tüm tarlaya üre', value: doses.map((d) => `${waters.length > 1 ? `${d.w} ` : ''}~${total((d.n / UREA) * area)}`).join(' · ') + ' kg' });
  return {
    headline: `${season}: dekara ${parts} kg azot${doses.length === 1 ? ` (~${kg(doses[0].n / UREA)} kg üre)` : ''}`,
    brief: `yıllık toplam ${parts} kg/da`,
    assumption: omAssumption,
    intro: `${season} sezonu. ${REGION_LABEL[region]} tablosundan, ${omText} alındı.${waters.length > 1 ? ' Sulama durumunu "sulu" ya da "susuz" kaydedersen tek miktar gösterilir.' : ''}`,
    rows,
    note: crop === 'bugday'
      ? `${TOTAL_NOTE} Ekimde verdiğin DAP’ın azotunu da bu toplamdan düş (100 kg DAP’ta 18 kg azot var). ${MANURE}`
      : `${TOTAL_NOTE} Sürgünler çok kuvvetliyse azotu azalt ya da o yıl verme; fazlası tane tutumunu ve olgunlaşmayı bozar. ${MANURE}`,
    source: GUIDE, ask: null,
  };
}
