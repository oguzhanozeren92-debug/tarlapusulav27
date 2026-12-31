// Yayımlanmış tarla denemeleri. Yalnız TTSM listesinde tescilli çeşitler alındı (Aralık 2026 kontrolü).
// Verimler kg/da ve yalnız kendi denemesi içinde karşılaştırılabilir.
export type VarietyTrial = {
  id: string; crop: 'wheat' | 'barley' | 'chickpea' | 'lentil'; title: string; place: string; years: string; condition: string;
  sites: Array<[lat: number, lng: number]>; source: string; url: string; note?: string; yields: Array<[name: string, kgDa: number]>;
};

export const VARIETY_TRIALS: VarietyTrial[] = [
  {
    id: 'malatya-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Malatya Battalgazi', years: '2012–2013', condition: 'Yağışa dayalı',
    sites: [[38.42, 38.36]], source: 'Aktaş ve ark. 2017, Türk Doğa ve Fen Dergisi 6(1)', url: 'https://dergipark.org.tr/en/download/article-file/347417',
    yields: [["Syrena Odes'ka", 305], ["Krasunia Odes'ka", 299], ['Pehlivan', 266], ['Sagittario', 238], ['Cemre', 219]],
  },
  {
    id: 'diyarbakir-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Diyarbakır', years: '2019', condition: 'Yağışa dayalı',
    sites: [[37.91, 40.24]], source: 'Karaman ve ark. 2021, MSU Fen Bilimleri Dergisi 9(1)', url: 'https://dergipark.org.tr/tr/download/article-file/1752528', note: 'Tek yıllık deneme.',
    yields: [['Tekin', 627], ['Dinç', 624], ['Pehlivan', 595], ['Ceyhan-99', 589], ['Esperia', 532]],
  },
  {
    id: 'diyarbakir-makarnalik', crop: 'wheat', title: 'Makarnalık buğday', place: 'Diyarbakır', years: '2020', condition: 'Yağışa dayalı',
    sites: [[37.91, 40.24]], source: 'Baykara ve ark. 2022, DÜFED 11(2)', url: 'https://dergipark.org.tr/tr/download/article-file/2366363', note: 'Tek yıllık deneme.',
    yields: [['Zühre', 640], ['Burgos', 608], ['Fırat-93', 590], ['Sümerli', 588], ['Svevo', 558]],
  },
  {
    id: 'diyarbakir-arpa', crop: 'barley', title: 'Arpa', place: 'Diyarbakır', years: '2017–2018', condition: 'Yağışa dayalı',
    sites: [[37.91, 40.24]], source: 'Bayram ve ark. 2023, DÜFED 12(2)', url: 'https://dergipark.org.tr/en/download/article-file/2979863',
    yields: [['Barış', 682], ['Kendal', 668], ['Altıkat', 657], ['İnce-04', 603], ['Bilgi-91', 569], ['Şahin-91', 558], ['Keser', 489], ['Erginel 90', 458]],
  },
  {
    id: 'mus-nohut', crop: 'chickpea', title: 'Nohut', place: 'Muş', years: '2020', condition: 'Yağışa dayalı, 19 Mayıs ekimi',
    sites: [[38.77, 41.43]], source: 'Karaman 2024, DÜFED 13(2)', url: 'https://dergipark.org.tr/tr/download/article-file/3840059', note: 'Tek yıllık deneme; yazarı da tekrarlanmasını öneriyor.',
    yields: [['Ubet', 161], ['Aslanbey', 160], ['Zuhal', 158], ['Aksu', 152], ['Botan', 137], ['Hasanbey', 137], ['Diyar 95', 128], ['Akçin-91', 125], ['Azkan', 124], ['Gökçe', 116], ['Seçkin', 115], ['Arda', 114], ['Uzunlu 99', 109], ['İnci', 106]],
  },
  {
    id: 'elazig-nohut', crop: 'chickpea', title: 'Nohut', place: 'Elazığ', years: '2013', condition: 'Tarla denemesi',
    sites: [[38.67, 39.22]], source: 'YÖK tez kaydı 20.500.12812/70348', url: 'https://acikbilim.yok.gov.tr/handle/20.500.12812/70348', note: '11 çeşit denendi (58–100 kg/da); özette yalnız birincinin adı var.',
    yields: [['Işık-05', 100]],
  },
  {
    id: 'gap-mercimek', crop: 'lentil', title: 'Kırmızı mercimek', place: 'Şanlıurfa, Diyarbakır, Manisa', years: '2023–2024', condition: 'Kışlık ekim',
    sites: [[37.91, 40.24], [37.16, 38.79]], source: 'TTSM Kışlık Ekim Kırmızı Mercimek Tescil Raporu 2025', url: 'https://www.tarimorman.gov.tr/BUGEM/TTSM/', note: 'Kışı sert geçen yerde kışlık ekimde soğuk zararı olabilir.',
    yields: [['Şanlıbey', 223], ['Çiftçi', 183], ['Çağıl', 182], ['Fırat-87', 176]],
  },
];

export const TRIAL_MAX_KM = 250;

export function trialCrop(name: unknown): VarietyTrial['crop'] | null {
  const n = String(name ?? '').toLocaleLowerCase('tr-TR');
  return /buğday|bugday/.test(n) ? 'wheat' : /arpa/.test(n) ? 'barley' : /nohut/.test(n) ? 'chickpea' : /mercimek/.test(n) ? 'lentil' : null;
}

export function distanceKm(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Tarlaya en yakın denemeler; makarnalık/ekmeklik yazılmışsa o tür. */
export function nearbyTrials(cropName: unknown, lat: number | null, lng: number | null) {
  const crop = trialCrop(cropName);
  if (!crop || lat === null || lng === null) return [];
  const n = String(cropName).toLocaleLowerCase('tr-TR');
  const kind = n.includes('makarnalık') ? 'Makarnalık buğday' : n.includes('ekmeklik') ? 'Ekmeklik buğday' : null;
  return VARIETY_TRIALS.filter((t) => t.crop === crop && (!kind || t.title === kind))
    .map((t) => ({ ...t, km: Math.round(Math.min(...t.sites.map((s) => distanceKm([lat, lng], s)))) }))
    .filter((t) => t.km <= TRIAL_MAX_KM)
    .sort((a, b) => a.km - b.km);
}

/** Çiçek farkı: Nonpareil varsa ona, yoksa en erken çeşide göre gün. */
export function bloomLag(items: Array<{ key: string; label?: string | null; bloomMedian: string | null }>, item: { bloomMedian: string | null }) {
  if (!item.bloomMedian) return null;
  const known = items.filter((x) => x.bloomMedian).sort((a, b) => a.bloomMedian!.localeCompare(b.bloomMedian!));
  const base = known.find((x) => x.key === 'nonpareil') ?? known[0];
  const day = (md: string) => Date.parse(`2024-${md}T00:00:00Z`) / 86_400_000;
  const days = Math.round(day(item.bloomMedian) - day(base.bloomMedian!));
  const isNonpareil = base.key === 'nonpareil';
  if (days === 0) return isNonpareil ? (item === base ? 'Karşılaştırma çeşidi' : 'Nonpareil ile aynı zamanda') : 'Listedeki en erken çiçek';
  return `${isNonpareil ? 'Nonpareil’den' : 'En erken çeşitten'} yaklaşık ${Math.abs(days)} gün ${days > 0 ? 'geç' : 'erken'} açar`;
}
