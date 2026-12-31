// Yayımlanmış tarla denemeleri. Yalnız TTSM listesinde tescilli çeşitler alındı (Aralık 2026 kontrolü).
// Verimler kg/da ve yalnız kendi denemesi içinde karşılaştırılabilir.
export type VarietyTrial = {
  id: string; crop: 'wheat' | 'barley' | 'chickpea' | 'lentil' | 'almond' | 'walnut' | 'pistachio' | 'cherry' | 'apple' | 'grape'; title: string; place: string; years: string; condition: string;
  sites: Array<[lat: number, lng: number]>; source: string; url: string; note?: string;
  /** Verilmezse kg/da. */
  unit?: string; tree?: { age?: [number, number]; rootstock?: string }; placeUnknown?: boolean; yields: Array<[name: string, kgDa: number]>;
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
    sites: [[37.91, 40.24], [37.16, 38.79], [38.61, 27.43]], source: 'TTSM Kışlık Ekim Kırmızı Mercimek Tescil Raporu 2025', url: 'https://www.tarimorman.gov.tr/BUGEM/TTSM/', note: 'Kışı sert geçen yerde kışlık ekimde soğuk zararı olabilir.',
    yields: [['Şanlıbey', 223], ['Çiftçi', 183], ['Çağıl', 182], ['Fırat-87', 176]],
  },
  {
    id: 'konya-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Konya', years: '2015', condition: 'Yağışa dayalı',
    sites: [[37.87, 32.49]], source: 'Aydoğan ve Soylu 2017, TARM Dergisi 26(1)', url: 'https://dergipark.org.tr/en/download/article-file/322365', note: 'Tek yıllık deneme.',
    yields: [['Ahmetağa', 656], ['Bayraktar 2000', 647], ['Konya-2002', 631], ['Yunus', 627], ['Pehlivan', 594], ['Tosunbey', 589], ['Bozkır', 579], ['Sönmez 2001', 522], ['Bezostaja 1', 519], ['Gerek 79', 449], ['Demir 2000', 447]],
  },
  {
    id: 'edirne-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Edirne', years: '2008–2012', condition: '5 yıl ortalaması',
    sites: [[41.68, 26.56]], source: 'Öztürk ve ark. 2015, Harran Tarım ve Gıda Bil. Dergisi 19(2)', url: 'https://dergipark.org.tr/tr/download/article-file/448741',
    yields: [['Gelibolu', 796], ['Bereket', 788], ["Syrena Odes'ka", 778], ['Prostor', 772], ['Selimiye', 763], ['Kate A-1', 762], ['Tina', 759], ['Pehlivan', 756], ['Nina', 748], ['Tekirdağ', 746], ["Krasunia Odes'ka", 746], ['Dropia', 742], ['Flamura 85', 739], ['Golia', 728], ['Aldane', 676]],
  },
  {
    id: 'bolu-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Bolu', years: '2017–2018', condition: 'Yağışa dayalı',
    sites: [[40.73, 31.61]], source: 'Güngör ve Dumlupınar 2019, TÜRKJANS 6(1)', url: 'https://dergipark.org.tr/download/article-file/630400',
    yields: [['Lucilla', 791], ['Rumeli', 738], ['Masaccio', 644], ["Krasunia Odes'ka", 636], ['Kate A-1', 628], ['Pehlivan', 626], ['Midas', 625], ['Saban', 607], ['Glosa', 571], ['Gelibolu', 565], ['Selimiye', 561], ['Bereket', 552], ['Tekirdağ', 551], ['Flamura 85', 542], ['Esperia', 535], ['Aldane', 515]],
  },
  {
    id: 'kahramanmaras-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Kahramanmaraş', years: '2013–2014', condition: 'Yağışa dayalı',
    sites: [[37.58, 36.93]], source: 'Kara ve ark. 2016, TÜRKJANS 3(2)', url: 'https://dergipark.org.tr/tr/download/issue-file/3051',
    yields: [['Kaşifbey-95', 543], ['Meta 2002', 528], ['Gönen 98', 500], ['Ziyabey 98', 492], ['Gelibolu', 465], ['Osmaniyem', 463], ['Tekirdağ', 462], ['Ceyhan-99', 458], ['Pandas', 457], ['Selimiye', 457], ['Karatopak', 442], ['Cumhuriyet 75', 440], ['Adana-99', 431], ['Pehlivan', 429], ['Aldane', 384]],
  },
  {
    id: 'erzurum-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Erzurum', years: '2012–2013', condition: 'Yağışa dayalı',
    sites: [[39.9, 41.27]], source: 'Kodaz ve ark. 2017, KSÜ Doğa Bil. Dergisi 20', url: 'https://dergipark.org.tr/en/download/article-file/390676',
    yields: [['Nacibey', 519], ['Atay-85', 501], ['Sönmez 2001', 478], ['Süzen 97', 464], ['Müfitbey', 460], ['Harmankaya-99', 460], ['Soyer02', 457], ['Tosunbey', 455], ['ES 26', 433], ['Doğu 88', 410], ['Gerek 79', 408], ['Aldane', 406], ['Dağdaş 94', 371], ['Çetinel 2000', 350], ['Prostor', 347], ['Bereket', 340]],
  },
  {
    id: 'van-ekmeklik', crop: 'wheat', title: 'Ekmeklik buğday', place: 'Van', years: '2006–2007', condition: 'Yağışa dayalı',
    sites: [[38.5, 43.38]], source: 'Kaydan ve Yağmur 2008, Tarım Bilimleri Dergisi 14(4)', url: 'https://dergipark.org.tr/en/download/article-file/1871811',
    yields: [['Doğu 88', 238], ['Alparslan', 221], ['Harmankaya-99', 207], ['Dağdaş 94', 203], ['Gerek 79', 198], ['Bezostaja 1', 186], ['Süzen 97', 177]],
  },
  {
    id: 'orta-anadolu-arpa', crop: 'barley', title: 'Arpa', place: 'Eskişehir, Konya, Ankara', years: '2019', condition: 'Yağışa dayalı',
    sites: [[39.77, 30.52], [37.87, 32.49], [39.6, 32.6]], source: 'Aktaş 2021, EJOSAT 27', url: 'https://dergipark.org.tr/tr/download/article-file/1786581', note: 'Tek yıl, dört yerin ortalaması.',
    yields: [['Keykubad', 587], ['Yüksel', 514], ['Mizgin', 512], ['Misket', 491], ['Osvit', 480], ['Tarm-92', 478], ['Karatay 94', 457], ['İnce-04', 450], ['Çetin 2000', 448], ['Yalın', 441]],
  },
  {
    id: 'yozgat-arpa', crop: 'barley', title: 'Arpa', place: 'Yozgat', years: '2013–2015', condition: 'Yağışa dayalı',
    sites: [[39.64, 34.47]], source: 'Erbaş Köse ve Mut 2019, Anadolu Tarım Bil. Dergisi 34', url: 'https://dergipark.org.tr/tr/download/article-file/741092',
    yields: [['Erginel 90', 375], ['Larende', 361], ['Aydanhanım', 337], ['Zeynel Ağa', 334], ['Scarpia', 326], ['Tarm-92', 294], ['Kondrat', 287], ['Bülbül 89', 283]],
  },
  {
    id: 'isparta-arpa', crop: 'barley', title: 'Arpa', place: 'Isparta', years: '2016–2017', condition: 'Yağışa dayalı',
    sites: [[37.76, 30.55]], source: 'Şener ve ark. 2020, Türk Doğa ve Fen Dergisi 9', url: 'https://dergipark.org.tr/en/download/article-file/1079807',
    yields: [['Scarpia', 422], ['Tarm-92', 406], ['Aydanhanım', 355], ['Cervoise', 350], ['Novosadski 565', 291], ['Ramata', 287], ['Kıral-97', 232]],
  },
  {
    id: 'samsun-arpa', crop: 'barley', title: 'Arpa', place: 'Samsun', years: '2008–2009', condition: '2 yıl ortalaması',
    sites: [[41.23, 36.5]], source: 'Sirat ve Sezer 2017, Akademik Ziraat Dergisi 6(1)', url: 'https://dergipark.org.tr/download/article-file/370285',
    yields: [['Sladoran', 526], ['Fahrettinbey', 513], ['Çumra 2001', 507], ['İnce-04', 468], ['Erciyes', 436], ['Tarm-92', 435], ['Tokak 157/37', 381], ['Efes 98', 378]],
  },
  {
    id: 'eskisehir-nohut', crop: 'chickpea', title: 'Nohut', place: 'Eskişehir', years: '2018–2019', condition: 'Mart ekimi',
    sites: [[39.77, 30.52]], source: 'Sözen ve ark. 2021, MJAVL 11(1)', url: 'https://dergipark.org.tr/en/download/article-file/1563697',
    yields: [['Azkan', 201], ['İnci', 187], ['Hasanbey', 124], ['Sezenbey', 124], ['Çakır', 122], ['Zuhal', 119], ['Akça', 118], ['Gökçe', 94], ['Akçin-91', 91], ['TAEK-Sağel', 90], ['Uzunlu 99', 77]],
  },
  {
    id: 'antalya-nohut', crop: 'chickpea', title: 'Nohut', place: 'Antalya', years: '2017–2018', condition: 'Mart–Mayıs ekimi',
    sites: [[37.07, 30.2], [36.94, 30.88]], source: 'Sayılğan ve Kocatürk 2019, Derim 36(2)', url: 'https://dergipark.org.tr/en/download/article-file/879626',
    yields: [['Çakır', 239], ['Sezenbey', 221], ['Akça', 219], ['Zuhal', 218], ['Işık-05', 213], ['Yaşa-05', 213], ['Gökçe', 198], ['Azkan', 194], ['Hasanbey', 185], ['Arda', 184], ['Seçkin', 184], ['Dikbaş', 179], ['İnci', 172], ['TAEK-Sağel', 171], ['Akçin-91', 168], ['Aksu', 167], ['Hisar', 138]],
  },
  {
    id: 'trakya-nohut', crop: 'chickpea', title: 'Nohut', place: 'Kırklareli, Edirne', years: '2018', condition: 'Nisan ekimi',
    sites: [[41.73, 27.22], [41.68, 26.56]], source: 'Güngör ve ark. 2021, Ziraat Mühendisliği 373', url: 'https://dergipark.org.tr/tr/download/article-file/1609167', note: 'Tek yıllık deneme.',
    yields: [['Azkan', 150], ['Aksu', 135], ['Akçin-91', 126], ['Sarı 98', 120], ['Uzunlu 99', 115]],
  },
  {
    id: 'malatya-badem', crop: 'almond', title: 'Badem (kabuklu)', place: 'Malatya', years: 'İki yılın ortalaması', condition: 'Sulama ve gübre denemesi',
    sites: [[38.35, 38.31]], source: 'İnönü Üniversitesi tezi, 2018', url: 'https://abakus.inonu.edu.tr/bitstreams/329088c6-0a01-4116-b007-4f906b0ef048/download', unit: 'kg/ağaç', tree: {},
    yields: [['Ferragnes', 15.3], ['Ferraduel', 12.5]],
  },
  {
    id: 'yalova-ceviz', crop: 'walnut', title: 'Ceviz', place: 'Yalova', years: '2008–2011', condition: 'Dört yılın toplamı',
    sites: [[40.66, 29.28]], source: 'Orman ve ark. 2017, Bahçe 46 Özel Sayı 2', url: 'https://dergipark.org.tr/tr/download/article-file/5286131', unit: 'kg/ağaç', tree: { age: [5, 8] }, note: 'Yıllık değil, dört yılın toplam verimidir.',
    yields: [['Chandler', 38.9], ['Fernor', 34.3], ['Fernette', 31.8], ['Sunland', 24.6], ['Howard', 24.6], ['Ashley', 21.1], ['Maraş-18', 18.4], ['Rendede-38', 14.9], ['Vina', 11.6], ['Regio', 11.5]],
  },
  {
    id: 'antep-fistigi', crop: 'pistachio', title: 'Antep fıstığı', place: 'Ders notu', years: 'Yıl belirtilmemiş', condition: 'Sulu',
    sites: [[37.07, 37.38]], source: 'Ankara Üniversitesi Açık Ders, Antepfıstığı', url: 'https://acikders.ankara.edu.tr/mod/resource/view.php?id=89619', tree: {}, placeUnknown: true, note: 'Kaynakta deneme yeri ve ağaç yaşı yazmıyor.',
    yields: [['Siirt', 262], ['Uzun', 190]],
  },
  {
    id: 'amasya-kiraz', crop: 'cherry', title: 'Kiraz', place: 'Amasya Taşova', years: '2019–2020', condition: 'Üretici bahçesi',
    sites: [[40.76, 36.33]], source: 'Çakır Üstün ve Bostan 2022, Akademik Ziraat Dergisi 11(2)', url: 'https://dergipark.org.tr/en/download/article-file/2380273', unit: 'kg/ağaç', tree: { age: [17, 18], rootstock: 'Kuş kirazı' },
    yields: [['Lambert', 75.8], ['0900 Ziraat', 64.2], ['Early Burlat', 42.5]],
  },
  {
    id: 'karaman-elma', crop: 'apple', title: 'Elma', place: 'Karaman', years: '2012', condition: 'Üretici bahçesi',
    sites: [[37.2, 33.1]], source: 'Ünüvar ve Pırlak 2016, Nevşehir Bilim ve Tek. Dergisi', url: 'https://dergipark.org.tr/download/article-file/184821', unit: 'kg/ağaç', tree: { age: [4, 4], rootstock: 'M9' }, note: 'Tek yıllık deneme.',
    yields: [['Granny Smith', 16.3], ['Fuji', 13.5], ['Scarlet Spur', 11.3], ['Galaxy Gala', 10.8]],
  },
  {
    id: 'samsun-elma', crop: 'apple', title: 'Elma', place: 'Samsun Çarşamba', years: '2015–2016', condition: 'İki yılın ortalaması',
    sites: [[41.2, 36.72]], source: 'Samsun M9 elma çalışması, DergiPark 1052166', url: 'https://dergipark.org.tr/en/download/article-file/1052166', unit: 'kg/ağaç', tree: { age: [5, 6], rootstock: 'M9' },
    yields: [['Galaxy Gala', 18.9], ['Granny Smith', 11.3]],
  },
  {
    id: 'erzincan-uzum', crop: 'grape', title: 'Üzüm', place: 'Erzincan', years: '2022–2023', condition: 'Damla sulama',
    sites: [[39.75, 39.36]], source: 'Bozkurt ve ark. 2024, Akademik Ziraat Dergisi 13(1)', url: 'https://dergipark.org.tr/en/download/article-file/3678231', unit: 'kg/omca', tree: { age: [8, 8] },
    yields: [['Karaerik', 9.6], ['Narince', 9.2], ['Köhnü', 8.1], ['Michele Palieri', 7.4], ['Hamburg Misketi', 6.8], ['Italia', 5.8], ['Alphonse Lavallee', 5.2], ['Cardinal', 5.2], ['Superior Seedless', 5.1], ['Sultani Çekirdeksiz', 4.4], ['Crimson Seedless', 2.9], ['Trakya İlkeren', 2.9], ['Flame Seedless', 2.4]],
  },
];

/** Bu uzaklığa kadar "yakın"; hiç yoksa FAR_KM içindeki tek en yakın deneme uyarıyla gösterilir. */
export const TRIAL_MAX_KM = 250;
const FAR_KM = 600;

/** Çeşit denemesi seçicisi; etiketler trialCrop ile aynı ürüne çözülür. */
export const TRIAL_CROPS: Array<{ key: VarietyTrial['crop']; label: string }> = [
  { key: 'wheat', label: 'Buğday' }, { key: 'barley', label: 'Arpa' }, { key: 'chickpea', label: 'Nohut' }, { key: 'lentil', label: 'Mercimek' }, { key: 'almond', label: 'Badem' },
  { key: 'pistachio', label: 'Antep fıstığı' }, { key: 'walnut', label: 'Ceviz' }, { key: 'cherry', label: 'Kiraz' }, { key: 'apple', label: 'Elma' }, { key: 'grape', label: 'Üzüm' },
];

export function trialCrop(name: unknown): VarietyTrial['crop'] | null {
  const n = String(name ?? '').toLocaleLowerCase('tr-TR');
  return /buğday|bugday/.test(n) ? 'wheat' : /arpa/.test(n) ? 'barley' : /nohut/.test(n) ? 'chickpea' : /mercimek/.test(n) ? 'lentil'
    : /badem/.test(n) ? 'almond' : /ceviz/.test(n) ? 'walnut' : /fıstı/.test(n) && !/yer ?fıstı/.test(n) ? 'pistachio' : /kiraz/.test(n) ? 'cherry' : /elma/.test(n) ? 'apple' : /üzüm|asma/.test(n) ? 'grape' : null;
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
  const all = VARIETY_TRIALS.filter((t) => t.crop === crop && (!kind || t.title === kind))
    .map((t) => ({ ...t, km: Math.round(Math.min(...t.sites.map((x) => distanceKm([lat, lng], x)))) }))
    .sort((a, b) => a.km - b.km);
  const near = all.filter((t) => t.km <= TRIAL_MAX_KM).slice(0, 3);
  return near.length ? near : all.filter((t) => t.km <= FAR_KM && t.yields.length >= 2).slice(0, 1);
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

/** Ağaç yaşı denemeninkinden 3 yıldan fazla farklıysa uyarı. */
export function ageWarning(trial: VarietyTrial, plantingYear: number | null | undefined, year = new Date().getFullYear()) {
  const age = trial.tree?.age;
  if (!age || !plantingYear || plantingYear > year || plantingYear < 1850) return null;
  const mine = year - plantingYear;
  if (mine >= age[0] - 3 && mine <= age[1] + 3) return null;
  return `Senin ağacın ${mine} yaşında, denemedekiler ${age[0] === age[1] ? age[0] : `${age[0]}–${age[1]}`} yaşında; verim farklı olur.`;
}
