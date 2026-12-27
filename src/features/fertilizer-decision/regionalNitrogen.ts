// Tarla ürünleri, bağ, meyve, zeytin, Antep fıstığı ve kayısı için yıllık azot.
// Kayısı ve sulu Antep fıstığı dışındakiler: Türkiye Gübre ve Gübreleme Rehberi tabloları (Ülgen ve Yurtsever, 1995);
//   kg saf N/da; sütunlar toprağın organik maddesi: 0–1 | 1,1–2 | 2,1–3 | 3+ (%).
// Kayısı: Tarım ve Orman Bakanlığı kayısı broşürü; 2. yıldan itibaren her yaş için ağaca 100–150 g amonyum sülfat (%21).
// Sulu Antep fıstığı: CDFA/UC Davis; 1.000 birim kuru kabuklu ürün = 28 birim N, damlada %70, karıkta %50 etkinlik.
import { nitrogenSeason } from './almondNitrogen';
import { doseTable, type NitrogenView } from './nitrogenView';

type Row = [number, number, number, number];
type Region = 'trakya' | 'marmara' | 'karadeniz' | 'orta' | 'dogu' | 'ege' | 'akdeniz' | 'guneydogu';
type Water = 'sulu' | 'kuru';
export type Irrigation = 'irrigated' | 'rainfed' | 'partial' | null;
type TableCrop = 'bugday' | 'uzum' | 'arpa' | 'aycicegi' | 'misir' | 'pamuk' | 'seker-pancari' | 'patates' | 'meyve' | 'domates' | 'zeytin';
export type RegionalCrop = TableCrop | 'antep' | 'kayisi';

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

type Doses = { sulu?: Row; kuru?: Row; ikinci?: Row };
// Tabloda satırı olmayan bölge/koşul bilerek boştur; tahmin edilmez.
const TABLES: Record<TableCrop, Partial<Record<Region, Doses>>> = {
  bugday: {
  trakya: { sulu: [17, 16, 15, 12], kuru: [10, 8, 7, 6] },
  marmara: { sulu: [17, 16, 15, 12], kuru: [10, 9, 8, 7] },
  karadeniz: { sulu: [15, 13, 11, 9], kuru: [10, 9, 8, 7] },
  orta: { sulu: [16, 15, 14, 12], kuru: [9, 8, 7, 5] },
  dogu: { sulu: [13, 11, 9, 8], kuru: [9, 8, 6, 5] },
  ege: { sulu: [17, 16, 15, 12], kuru: [13, 12, 11, 8] },
  akdeniz: { sulu: [18, 17, 16, 14], kuru: [14, 13, 12, 10] },
  guneydogu: { sulu: [16, 15, 14, 12], kuru: [9, 8, 7, 6] },
},
  uzum: {
  trakya: { sulu: [14, 12, 11, 10], kuru: [10, 9, 8, 7] },
  marmara: { sulu: [15, 13, 12, 10], kuru: [10, 9, 8, 7] },
  karadeniz: { sulu: [15, 13, 11, 9], kuru: [10, 8, 7, 7] },
  orta: { sulu: [15, 13, 12, 11], kuru: [10, 8, 7, 6] },
  dogu: { sulu: [13, 12, 10, 7], kuru: [10, 9, 8, 7] },
  ege: { sulu: [14, 13, 11, 9], kuru: [9, 8, 8, 7] },
  akdeniz: { sulu: [16, 15, 14, 12], kuru: [12, 11, 10, 8] },
  guneydogu: { sulu: [16, 14, 12, 10], kuru: [11, 10, 9, 7] },
},
  arpa: {
    orta: { sulu: [15, 14, 13, 11], kuru: [8, 7, 6, 5] }, dogu: { sulu: [12, 10, 8, 6], kuru: [8, 7, 5, 4] },
    ege: { sulu: [16, 15, 14, 10], kuru: [10, 9, 8, 7] }, akdeniz: { sulu: [14, 13, 12, 10] },
  },
  aycicegi: {
    trakya: { sulu: [13, 12, 10, 8], kuru: [9, 8, 7, 6] }, marmara: { sulu: [13, 12, 11, 9], kuru: [9, 8, 7, 6] },
    karadeniz: { sulu: [13, 11, 9, 7] }, orta: { sulu: [13, 11, 9, 7] }, dogu: { sulu: [12, 9, 8, 7] },
    ege: { sulu: [14, 13, 11, 9], kuru: [10, 9, 8, 7] }, akdeniz: { sulu: [20, 19, 18, 16], kuru: [13, 12, 10, 8] },
    guneydogu: { sulu: [14, 13, 12, 10] },
  },
  misir: {
    trakya: { sulu: [17, 16, 15, 12], kuru: [12, 11, 10, 7] }, marmara: { sulu: [19, 18, 16, 14], kuru: [14, 13, 12, 10] },
    karadeniz: { sulu: [19, 17, 15, 12], kuru: [14, 13, 11, 9] }, orta: { sulu: [17, 16, 14, 10] }, dogu: { sulu: [15, 14, 13, 10] },
    ege: { sulu: [18, 17, 16, 14], ikinci: [19, 18, 17, 15] }, akdeniz: { ikinci: [18, 17, 16, 14] }, guneydogu: { ikinci: [18, 16, 14, 10] },
  },
  pamuk: {
    dogu: { sulu: [15, 14, 12, 10] }, ege: { sulu: [14, 12, 10, 8] }, akdeniz: { sulu: [17, 16, 15, 13] }, guneydogu: { sulu: [15, 14, 13, 11] },
  },
  'seker-pancari': {
    trakya: { sulu: [15, 14, 12, 10], kuru: [11, 10, 9, 8] }, marmara: { sulu: [18, 17, 16, 14], kuru: [13, 11, 10, 9] },
    karadeniz: { sulu: [18, 17, 16, 14], kuru: [11, 10, 9, 8] }, orta: { sulu: [15, 14, 12, 10] }, dogu: { sulu: [15, 14, 12, 10] },
    ege: { sulu: [17, 16, 14, 12] }, akdeniz: { sulu: [16, 15, 14, 12] }, guneydogu: { sulu: [16, 14, 13, 11] },
  },
  patates: {
    trakya: { sulu: [17, 16, 14, 12] }, marmara: { sulu: [18, 17, 16, 12], kuru: [14, 12, 11, 9] }, karadeniz: { sulu: [17, 15, 13, 10], kuru: [12, 10, 8, 7] },
    orta: { sulu: [16, 15, 14, 12] }, dogu: { sulu: [15, 14, 12, 10] }, ege: { sulu: [17, 16, 14, 12], ikinci: [18, 17, 16, 14] },
    akdeniz: { sulu: [17, 15, 13, 10] }, guneydogu: { sulu: [17, 16, 15, 12] },
  },
  meyve: {
    marmara: { sulu: [12, 10, 8, 7] }, karadeniz: { sulu: [11, 10, 8, 6] }, orta: { sulu: [10, 9, 7, 6] }, dogu: { sulu: [12, 10, 8, 7] },
    ege: { sulu: [12, 10, 8, 6] }, akdeniz: { sulu: [18, 17, 16, 14] }, guneydogu: { sulu: [12, 11, 9, 8] },
  },
  domates: { akdeniz: { sulu: [19, 17, 15, 13] } },
  zeytin: { akdeniz: { kuru: [10, 9, 8, 6] }, guneydogu: { kuru: [9, 8, 7, 6] } },
};
const CROP_TIP: Partial<Record<TableCrop, string>> = {
  bugday: 'Ekimdeki DAP’ın azotunu düş: 100 kg DAP = 18 kg', arpa: 'Ekimdeki DAP’ın azotunu düş: 100 kg DAP = 18 kg',
  uzum: 'Sürgün çok kuvvetliyse azalt ya da verme', meyve: 'Sürgün çok kuvvetliyse azalt',
  aycicegi: 'Taban gübresindeki azotu düş', misir: 'Taban gübresindeki azotu düş', pamuk: 'Taban gübresindeki azotu düş',
  patates: 'Taban gübresindeki azotu düş', domates: 'Taban gübresindeki azotu düş',
  'seker-pancari': 'Haziran ortasından sonra azot verme, şeker düşer',
};
/** Tablonun verimdeki bahçe için geçerli olduğu en küçük yaş (altında miktar gösterilmez). */
const MIN_AGE: Partial<Record<TableCrop, number>> = { uzum: 3, meyve: 5, zeytin: 8 };
const SUMMER: TableCrop[] = ['aycicegi', 'misir', 'pamuk', 'seker-pancari', 'patates', 'domates'];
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
  if (/^arpa(?!c)/.test(c)) return 'arpa';
  if (/ayçiçe|aycice/.test(c)) return 'aycicegi';
  if (/^(mısır|misir)/.test(c)) return 'misir';
  if (/pamu/.test(c)) return 'pamuk';
  if (/şeker pancar|seker pancar/.test(c)) return 'seker-pancari';
  if (/^patates/.test(c)) return 'patates';
  if (/^(elma|kiraz|vişne|visne|armut|ayva|şeftali|seftali|nektarin|erik)/.test(c)) return 'meyve';
  if (/domates/.test(c)) return 'domates';
  if (/zeytin/.test(c)) return 'zeytin';
  return null;
}
export const isValidPistachioYield = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_PISTACHIO_YIELD;

export type RegionalNitrogen = {
  /** Kapalı satırın başlığı; miktar verilemiyorsa null. */
  headline: string | null;
  /** Azotun tamamı tek seferde (ekimle) verilir. */
  oneShot?: boolean;
  /** Pusula logosundaki kısa miktar; örn. "yıllık toplam ~8 kg/da". */
  brief: string | null;
  assumption: string | null;
  view: NitrogenView;
  ask: 'year' | 'pistachio-yield' | null;
};

const kg = (v: number) => Math.round(v).toLocaleString('tr-TR');
const omClass = (om: number) => (om <= 1 ? 0 : om <= 2 ? 1 : om <= 3 ? 2 : 3);
const GUIDE = 'Kaynak: Türkiye Gübre ve Gübreleme Rehberi (Ülgen ve Yurtsever).';
const MANURE = 'Ahır gübresi veriyorsan azalt';

export function buildRegionalNitrogen(input: {
  crop: string; city: string | null; year: number; month: number;
  plantingYear: number | null; bearing: boolean | null; irrigation: Irrigation;
  organicMatter: number | null; area: number | null; pistachioYield: number | null;
}): RegionalNitrogen | null {
  const crop = regionalCropOf(input.crop);
  if (!crop) return null;
  const season = SUMMER.includes(crop as TableCrop) ? (input.month >= 9 ? input.year + 1 : input.year) : nitrogenSeason(input.year, input.month);
  const py = input.plantingYear;
  const age = py !== null && Number.isInteger(py) && py >= 1900 && py <= input.year ? season - py : null;
  const only = (message: string, ask: RegionalNitrogen['ask'] = null, source: string | null = null): RegionalNitrogen =>
    ({ headline: null, brief: null, assumption: null, ask, view: { chips: [], message, table: null, tips: [], details: [], source } });
  const area = input.area && input.area > 0 ? input.area : null;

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
      ask: null,
      view: {
        chips: [`${season}`, `${age} yaş`], message: null,
        table: { unit: 'ağaç başına', columns: ['En az', 'En çok'], rows: [
          { label: 'Amonyum sülfat', values: [`${kgTree(asMin)} kg`, `${kgTree(asMax)} kg`], main: true },
          { label: 'Saf azot', values: [`${kg(asMin * AMSUL)} g`, `${kg(asMax * AMSUL)} g`] },
        ] },
        tips: ['Taç altına serp, toprağa karıştır', MANURE],
        details: ['Her yaş için ağaca 100–150 g amonyum sülfat hesaplanır.'],
        source: 'Kaynak: Tarım ve Orman Bakanlığı kayısı broşürü.',
      },
    };
  }

  const omKnown = input.organicMatter !== null && Number.isFinite(input.organicMatter) && input.organicMatter >= 0 && input.organicMatter <= 20;
  const col = omKnown ? omClass(input.organicMatter as number) : 1;
  const omText = omKnown ? `analizdeki organik maddeye (%${(input.organicMatter as number).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}) göre` : 'organik madde %1–2 varsayılarak';
  const omAssumption = omKnown ? null : 'Organik madde %1–2 varsayımı';
  const omChip = omKnown ? `Organik madde %${(input.organicMatter as number).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : 'Organik madde %1–2 (varsayım)';
  const waters: Water[] = input.irrigation === 'irrigated' ? ['sulu'] : input.irrigation === 'rainfed' ? ['kuru'] : ['kuru', 'sulu'];

  if (crop === 'antep') {
    if (age === null) return only('Antep fıstığının azot miktarını hesaplamak için dikim yılı gerekli.', 'year');
    if (age < 8 || input.bearing === false) {
      return only(`${season} sezonunda bahçe ${age} yaşında. Verime yatmamış fıstıkta dekara güvenilir bir resmî miktar yok; toprak analizine göre az miktarda ver.`);
    }
    const doses: Array<{ name: string; n: number }> = [];
    const parts: string[] = [];
    const dry = waters.includes('kuru');
    if (dry) {
      const n = PISTACHIO_DRY[col];
      doses.push({ name: 'Kuru', n });
      parts.push(waters.length > 1 ? `kuruda ~${kg(n)}` : `~${kg(n)}`);
    }
    const y = isValidPistachioYield(input.pistachioYield) ? input.pistachioYield : null;
    const irrigated = waters.includes('sulu');
    if (irrigated && y !== null) {
      const drip = (y * PISTACHIO_N_PER_KG) / 0.7, furrow = (y * PISTACHIO_N_PER_KG) / 0.5;
      doses.push({ name: 'Damla', n: drip }, { name: 'Salma su', n: furrow });
      parts.push(`damlada ~${kg(drip)}`);
    }
    return {
      headline: parts.length ? `${season}: dekara ${parts.join(', ')} kg azot` : null,
      brief: parts.length ? `yıllık toplam ${parts.join(', ')} kg/da` : null,
      assumption: dry ? omAssumption : null, ask: irrigated ? 'pistachio-yield' : null,
      view: {
        chips: [`${season}`, `${age} yaş`, ...(dry ? [omChip] : []), ...(irrigated && y !== null ? [`${kg(y)} kg/da verim`] : [])],
        message: irrigated && y === null ? 'Sulu bahçede azot verime göre hesaplanır. Beklediğin kuru kabuklu verimi gir.' : null,
        table: doses.length ? doseTable(doses, area) : null,
        tips: doses.length ? ['Hepsini bir kerede verme', MANURE, ...(irrigated && y !== null ? ['Yok yılında azotu tamamen kesme'] : [])] : [],
        details: [dry ? `Kuru bahçe miktarı Güneydoğu tablosundan, ${omText} alındı.` : '', irrigated && y !== null ? 'Sulu bahçe: 1.000 kg kuru kabuklu ürün 28 kg azot kaldırır; damlada %70, salma suda %50 yararlanma varsayıldı. Yok yılında ağaç gelecek yıl için azot depolar.' : ''].filter(Boolean),
        source: [dry ? GUIDE : '', irrigated ? 'Sulu bahçe: Kaliforniya (CDFA/UC Davis) Antep fıstığı rehberi.' : ''].filter(Boolean).join(' '),
      },
    };
  }

  const name = crop === 'uzum' ? 'Bağ' : input.crop.trim();
  const region = regionOfCity(input.city);
  if (!region) return only(`${name} için azot tablosu bölgeye göre değişir. ${input.city ? `${input.city} için doğrulanmış tablo henüz yok; toprak analizine göre ver.` : 'Tarlanın ili kayıtlı olmadığı için miktar hesaplanamadı.'}`);
  const minAge = MIN_AGE[crop];
  if (minAge && ((age !== null && age < minAge) || input.bearing === false)) {
    return only(`${age !== null ? `${season} sezonunda bahçe ${age} yaşında. ` : ''}Tablo verimdeki ${crop === 'uzum' ? 'bağlar' : 'bahçeler'} içindir; gençken toprak analizine göre az miktarda ver.`);
  }
  const available = TABLES[crop][region] ?? {};
  const doses: Array<{ label: string; key: string; n: number }> = [];
  if (waters.includes('kuru') && available.kuru) doses.push({ label: 'Kuru', key: 'kuruda', n: available.kuru[col] });
  if (waters.includes('sulu') && available.sulu) doses.push({ label: 'Sulu', key: 'suluda', n: available.sulu[col] });
  if (waters.includes('sulu') && available.ikinci) doses.push({ label: '2. ürün', key: '2. üründe', n: available.ikinci[col] });
  if (!doses.length) {
    const wanted = waters.length > 1 ? '' : waters[0] === 'sulu' ? 'sulu ' : 'kuru ';
    return only(`Resmî rehberde ${REGION_LABEL[region]} için ${wanted}${name.toLocaleLowerCase('tr-TR')} rakamı yok. Miktarı toprak analizine göre belirle.`, null, GUIDE);
  }
  const onlySecond = doses.every((d) => d.label === '2. ürün');
  const oneShot = crop === 'aycicegi' && input.irrigation === 'rainfed';
  const single = doses.length === 1 && (waters.length === 1 || onlySecond) && !onlySecond;
  const parts = doses.map((d) => (single ? `~${kg(d.n)}` : `${d.key} ~${kg(d.n)}`)).join(', ');
  const high = region === 'akdeniz' && (crop === 'meyve' || crop === 'aycicegi');
  return {
    headline: `${season}: dekara ${parts} kg azot${single ? ` (~${kg(doses[0].n / UREA)} kg üre)` : ''}`,
    // Yalnız 2. ürün rakamı varsa ay takvimi tutmaz; logoda gösterilmez.
    brief: onlySecond ? null : `yıllık toplam ${parts} kg/da`,
    assumption: omAssumption, ask: null, oneShot,
    view: {
      chips: [`${season}`, REGION_LABEL[region], omChip], message: null,
      table: doseTable(doses.map((d) => ({ name: d.label, n: d.n })), area),
      tips: [oneShot ? 'Kuruda tamamını ekimle ver' : 'Hepsini bir kerede verme', ...(high ? ['Bu bölgede rehber rakamı yüksek; önce analizle doğrula'] : []),
        ...(available.ikinci && waters.includes('sulu') ? ['Aylar ana ürün içindir; 2. üründe ekiminden say'] : []),
        ...(CROP_TIP[crop] ? [CROP_TIP[crop] as string] : []), MANURE],
      details: [`${REGION_LABEL[region]} tablosundan, ${omText} alındı.`,
        waters.length > 1 && doses.length > 1 ? 'Sulama durumunu "sulu" ya da "susuz" kaydedersen tek miktar gösterilir.' : '',
        crop === 'meyve' ? 'Rehberde elma, kiraz, vişne, armut, ayva, şeftali, nektarin ve erik için tek ortak "meyve" satırı vardır.' : '',
        crop === 'uzum' ? 'Fazla azot tane tutumunu ve olgunlaşmayı bozar.' : ''].filter(Boolean),
      source: GUIDE,
    },
  };
}
