import { distanceKm } from '../../crop-suitability/varietyTrials.ts';
import type { PestKind } from './pestCalendar.ts';

/**
 * Yayımlanmış il taramaları (sürvey): hangi ilde, hangi yıl, ne bulunmuş.
 * Güncel salgın bilgisi DEĞİLDİR. Kaynakta sayı yoksa sayı yazılmaz; ilaç adı ve doz yoktur.
 * Oranların ölçüsü çalışmadan çalışmaya değişir, bu yüzden her değer ölçüsüyle yazılır.
 */
export type SurveyFinding = { ad: string; latince?: string; tur: PestKind; deger?: string };
export type PestSurvey = {
  id: string; urunler: string[]; yer: string; sites: Array<[lat: number, lng: number]>;
  /** Taramanın yapıldığı yıllar. Kaynakta doğrulanamadıysa boş bırakılır, ekranda söylenir. */
  yillar?: [ilk: number, son: number];
  bulgular: SurveyFinding[]; not?: string; kaynak: string; url: string;
};

const IL: Record<string, [number, number]> = {
  Adana: [37.0, 35.32], Adıyaman: [37.76, 38.28], Aksaray: [38.37, 34.03], Amasya: [40.65, 35.83], Antalya: [36.9, 30.7], Bingöl: [38.88, 40.5],
  Denizli: [37.78, 29.09], Diyarbakır: [37.91, 40.24], Edirne: [41.68, 26.56], Elazığ: [38.67, 39.22], Eskişehir: [39.77, 30.52], Gaziantep: [37.07, 37.38],
  Isparta: [37.76, 30.55], Kahramanmaraş: [37.58, 36.93], Kilis: [36.72, 37.12], Kırıkkale: [39.85, 33.51], Kırklareli: [41.73, 27.22], Kırşehir: [39.15, 34.16],
  Konya: [37.87, 32.49], Kütahya: [39.42, 29.98], Malatya: [38.35, 38.31], Manisa: [38.61, 27.43], Mardin: [37.31, 40.74], Mersin: [36.8, 34.63], Muğla: [37.21, 28.36],
  Samsun: [41.29, 36.33], Siirt: [37.93, 41.94], Şanlıurfa: [37.16, 38.79], Tekirdağ: [40.98, 27.51], Tokat: [40.31, 36.55], Uşak: [38.68, 29.41], Van: [38.5, 43.38], Yozgat: [39.82, 34.81],
};
const at = (...iller: string[]) => ({ yer: iller.join(', '), sites: iller.map((il) => IL[il]) });
const dp = (id: number) => `https://dergipark.org.tr/en/download/article-file/${id}`;
const z = (ad: string, latince?: string, deger?: string): SurveyFinding => ({ ad, latince, tur: 'zararli', deger });
const h = (ad: string, latince?: string, deger?: string): SurveyFinding => ({ ad, latince, tur: 'hastalik', deger });
const o = (ad: string, latince?: string, deger?: string): SurveyFinding => ({ ad, latince, tur: 'yabanciot', deger });

const DICLE = { urunler: ['Badem'], yillar: [2002, 2002] as [number, number], kaynak: 'Ertuğrul 2004, Dicle Üniversitesi yüksek lisans tezi', url: 'https://acikbilim.yok.gov.tr/handle/20.500.12812/116357' };
const dicle = (il: string, m: string, y: string, e: string, d: string, k: string): PestSurvey => ({
  id: `badem-hastalik-2002-${il}`, ...DICLE, ...at(il),
  bulgular: [h('Çiçek monilyası', 'Monilinia laxa', `Hastalık oranı %${m}`), h('Yaprak delen (çil)', 'Coryneum beijerinckii', `Hastalık oranı %${y}`),
    h('Et lekesi', 'Polystigma ochraceum', `Hastalık oranı %${e}`), h('Dal kanseri', undefined, `Hastalık oranı %${d}`), h('Yaprak kıvırcıklığı', 'Taphrina deformans', `Hastalık oranı %${k}`)],
});
const MKU = { urunler: ['Mercimek'], kaynak: 'Hatay Mustafa Kemal Üniversitesi tezi, 2023', url: 'https://openaccess.mku.edu.tr/items/b5969445-be8f-4d13-b713-63a2c3e67f67' };
const mku = (il: string, fide: string, cicek: string): PestSurvey => ({
  id: `mercimek-kok-2023-${il}`, ...MKU, ...at(il),
  bulgular: [h('Kök çürüklüğü ve solgunluk', undefined, `Yaygınlık: fidede %${fide}, çiçek–kapsülde %${cicek}`)],
});
const AKD = { kaynak: 'Yücel ve Güncü 1991, Bitki Koruma Bülteni 31', url: dp(41601) };
const akd = (il: string, yil: number, kok: string, antraknoz?: string): PestSurvey => ({
  id: `nohut-akdeniz-${il}`, urunler: ['Nohut'], ...AKD, ...at(il), yillar: [yil, yil],
  bulgular: [h('Kök çürüklüğü ve solgunluk', undefined, `Çiçek–meyve döneminde %${kok}`), ...(antraknoz ? [h('Nohut antraknozu', 'Ascochyta rabiei', `Çiçek–meyve döneminde %${antraknoz}`)] : [])],
});

export const PEST_SURVEYS: PestSurvey[] = [
  // Badem
  { id: 'badem-adiyaman-zararli', urunler: ['Badem'], ...at('Adıyaman'), yillar: [2018, 2019],
    bulgular: [z('Badem içkurdu', 'Eurytoma amygdali', '8 bahçenin 8’inde'), z('Şeftali güvesi', 'Anarsia lineatella', '8 bahçenin 8’inde'), z('Baklazınnı', 'Tropinota hirta', '8 bahçenin 8’inde')],
    not: 'Bakım yapılmayan bahçelerde içkurdu zararı belirgin fazlaymış.', kaynak: 'Karaat ve ark. 2021, Adyütayam 9(1)', url: 'https://dergipark.org.tr/tr/download/article-file/1775066' },
  { id: 'badem-adiyaman-hastalik', urunler: ['Badem'], ...at('Adıyaman'),
    bulgular: [h('Et lekesi', 'Polystigma spp.', 'Yakalanma oranı %78,9'), h('Alternaria', 'Alternaria spp.', 'Yakalanma oranı %7,4'), h('Monilya', 'Monilinia spp.'), h('Yaprak delen (çil)', 'Wilsonomyces spp.')],
    kaynak: 'Karaat ve ark. 2021, Adyütayam 9(1)', url: 'https://dergipark.org.tr/tr/pub/adyutayam/article/937079' },
  { id: 'badem-malatya-elazig-ickurdu', urunler: ['Badem'], ...at('Malatya', 'Elazığ'), yillar: [2021, 2022],
    bulgular: [z('Badem içkurdu', 'Eurytoma amygdali', 'Ana zararlı')], not: 'Erginler nisan sonunda çıkmaya başlamış, çıkış 5–6 hafta sürmüş.',
    kaynak: 'Hatay Mustafa Kemal Üniversitesi açık arşivi', url: 'https://openaccess.mku.edu.tr/items/268ad7a4-e7dd-46a1-8d71-b89b972a919f' },
  dicle('Diyarbakır', '98,8', '97,8', '97,6', '35,2', '4,1'),
  dicle('Elazığ', '99,5', '93,7', '95,9', '34,4', '9,4'),
  dicle('Mardin', '97,3', '97,5', '94,9', '28,6', '3,0'),
  { id: 'badem-pis-kokulu', urunler: ['Badem'], ...at('Diyarbakır', 'Elazığ', 'Mardin'), yillar: [2003, 2004],
    bulgular: [z('Pis kokulu böcekler', 'Apodiphus amygdali, Mustha longispinis, Piezodorus lituratus', 'En yoğun ve yaygın türler')],
    kaynak: 'Bolu, Özgen ve Fent, DergiPark 204852', url: dp(204852) },
  { id: 'badem-urfa-guve', urunler: ['Badem'], ...at('Şanlıurfa'), yillar: [2019, 2019],
    bulgular: [z('Şeftali güvesi', 'Anarsia lineatella', 'Bulaşık meyve: Haliliye %31,2, Eyyübiye %21,3')], kaynak: 'Şanlıurfa şeftali güvesi çalışması, DergiPark 3756994', url: dp(3756994) },
  { id: 'badem-isparta', urunler: ['Badem'], ...at('Isparta'), yillar: [2007, 2008],
    bulgular: [h('Et lekesi', 'Polystigma ochraceum', 'En yaygını; Senirkent’te %100'), h('Odun çürüklüğü', 'Phellinus tuberculosus', 'Senirkent’te %49'), h('Yaprak delen (çil)', 'Stigmina carpophila', 'Eğirdir’de %17,2')],
    not: '17 bahçede sayılmış; oranlar en bulaşık ilçenin oranı.', kaynak: 'Kurbetli ve Hancıoğlu 2008, Bitki Koruma Bülteni 48(3)', url: dp(41565) },
  { id: 'badem-adana', urunler: ['Badem'], ...at('Adana'),
    bulgular: [h('Dal kuruması ve zamklanma', 'Botryosphaeriaceae', 'İlde yaygınlık %26,6')], kaynak: 'Kaymaz ve Kayım 2021, Çukurova Üniversitesi', url: 'https://fbe.cu.edu.tr/storage/makaleler/2021/ADANA%20%C4%B0L%C4%B0%20BADEM%20A%C4%9EA%C3%87LARINDA.pdf' },
  { id: 'badem-ege', urunler: ['Badem'], ...at('Muğla', 'Manisa'), yillar: [2014, 2016],
    bulgular: [z('Badem kaplanı', 'Monosteira unicostata'), z('Badem yaprakbiti', 'Brachycaudus amygdalinus', 'Örneklenen 5 ilçenin 5’inde')],
    kaynak: 'Muğla–Manisa badem Hemiptera çalışması, DergiPark 896519', url: dp(896519) },

  // Antep fıstığı
  { id: 'fistik-diyarbakir', urunler: ['Antep Fıstığı'], ...at('Diyarbakır'), yillar: [2010, 2011],
    bulgular: [z('Antepfıstığı psillidi', 'Agonoscena pistaciae'), z('Dalgüvesi', 'Kermania pistaciella'), z('Karagözkurdu', 'Hylesinus vestitus'), z('Beyaz kabuklubit', 'Suturaspis pistaciae'), z('Siyah içkurdu', 'Eurytoma plotnikovi'), z('Fıstık koşnilleri', 'Anapulvinaria pistaciae, Eulecanium rugulosum')],
    not: '46 zararlı türden önemli sayılanlar.', kaynak: 'Şimşek ve Bolu 2017, DÜFED 6(2)', url: dp(991908) },
  { id: 'fistik-urfa-kok', urunler: ['Antep Fıstığı'], ...at('Şanlıurfa'), yillar: [2021, 2021], bulgular: [h('Kök hastalıkları (toprak kökenli)', undefined, 'Yaygınlık %94,4')],
    not: 'Üç ilde 48 bahçe, 1.900 ağaç incelenmiş.', kaynak: 'Antep, Urfa, Kilis kök hastalıkları, DergiPark 3165448', url: dp(3165448) },
  { id: 'fistik-antep-kok', urunler: ['Antep Fıstığı'], ...at('Gaziantep'), yillar: [2021, 2021], bulgular: [h('Kök hastalıkları (toprak kökenli)', undefined, 'Hastalık oranı %23,1')],
    not: 'Üç ilde 48 bahçe, 1.900 ağaç incelenmiş.', kaynak: 'Antep, Urfa, Kilis kök hastalıkları, DergiPark 3165448', url: dp(3165448) },
  { id: 'fistik-urfa-kuruma', urunler: ['Antep Fıstığı'], ...at('Şanlıurfa'), bulgular: [h('Dal kuruması', 'Neoscytalidium novaehollandiae', 'Bulaşıklık %35,9')],
    not: '5 ilçede 75 bahçe.', kaynak: 'Kılınç ve ark. 2022, Harran Tarım ve Gıda Bil. Dergisi 26(1)', url: dp(2098193) },
  { id: 'fistik-salkim', urunler: ['Antep Fıstığı'], ...at('Mersin', 'Gaziantep', 'Kilis'), yillar: [2015, 2016], bulgular: [h('Salkım ve sürgün yanıklığı', 'Botryosphaeria dothidea', 'En bulaşık yerde yaygınlık %71,3')],
    not: 'Hastalık şiddeti düşükmüş (en yüksek %2,9).', kaynak: 'Mersin–Antep–Kilis çalışması, DergiPark 1038314', url: dp(1038314) },
  { id: 'fistik-siirt', urunler: ['Antep Fıstığı'], ...at('Siirt'), yillar: [2021, 2022], bulgular: [h('Kök çürüklüğü ve solgunluk')],
    kaynak: 'Aydın ve ark., Siirt çalışması, DergiPark 3267186', url: 'https://dergipark.org.tr/tr/download/article-file/3267186' },

  // Kayısı
  { id: 'kayisi-malatya-zararli', urunler: ['Kayısı'], ...at('Malatya'), yillar: [2000, 2002],
    bulgular: [z('Şeftali güvesi', 'Anarsia lineatella', 'Ana zararlı'), z('Dipkurtları', 'Capnodis spp.')], not: '63 zararlı türden 8–10’u bazı yıllar önemli zarar yapmış.',
    kaynak: 'Öztürk ve ark. 2004, Bitki Koruma Bülteni', url: dp(41527) },
  { id: 'kayisi-malatya-hastalik', urunler: ['Kayısı'], ...at('Malatya'), yillar: [1992, 1993],
    bulgular: [h('Yaprak delen (çil)', 'Coryneum beijerinckii', 'Yaygınlık %70'), h('Monilya (mumya)', 'Monilinia laxa', 'Yaygınlık %30'), h('Dal kanseri', 'Cytospora cincta', 'Yaygınlık %30'), h('Bakteriyel kanser', 'Pseudomonas syringae', 'Yaygınlık %20')],
    kaynak: 'YÖK tez kaydı 20.500.12812/618944', url: 'https://acikbilim.yok.gov.tr/handle/20.500.12812/618944' },
  { id: 'kayisi-malatya-ickurdu', urunler: ['Kayısı'], ...at('Malatya'), bulgular: [z('Erik içkurdu', 'Eurytoma schreineri', 'Bulaşıklık %3–11')],
    kaynak: 'Malatya Eurytoma schreineri çalışması, DergiPark 2300753', url: dp(2300753) },
  { id: 'kayisi-elazig-kosnil', urunler: ['Kayısı'], ...at('Elazığ'), bulgular: [z('Koşnil', 'Sphaerolecanium prunastri', 'Aşırı bulaşma: Merkez %3,8, Baskil %4,6')],
    kaynak: 'Gülmez ve ark. 2023, Türk. Entomol. Derg. 47(2)', url: dp(2842626) },
  { id: 'kayisi-bingol', urunler: ['Kayısı'], ...at('Bingöl'), bulgular: [h('Monilya', 'Monilinia laxa'), h('Yaprak delen (çil)', 'Wilsonomyces carpophilus'), h('Alternaria lekesi', 'Alternaria sp.')],
    kaynak: 'Bingöl Merkez kayısı çalışması, DergiPark 515259', url: dp(515259) },

  // Buğday ve arpa
  { id: 'bugday-aksaray', urunler: ['Buğday'], ...at('Aksaray'), yillar: [2018, 2019],
    bulgular: [h('Sarı pas', 'Puccinia striiformis', 'Yaygınlık %49,2'), h('Septorya yaprak lekesi', 'Septoria tritici', 'Yaygınlık %44,6'), h('Kök ve kök boğazı çürüklüğü', undefined, 'Yaygınlık %34,4'), h('Kara pas', 'Puccinia graminis', 'Yaygınlık %9,8')],
    not: '190 buğday tarlası.', kaynak: 'Eğilmez ve Boyraz 2019, Bahri Dağdaş Bit. Ar. Dergisi 8(2)', url: dp(908518) },
  { id: 'arpa-aksaray', urunler: ['Arpa'], ...at('Aksaray'), yillar: [2018, 2019],
    bulgular: [h('Arpa yaprak yanıklığı', 'Rhynchosporium secalis', 'Yaygınlık %65,5'), h('Kök ve kök boğazı çürüklüğü', undefined, 'Yaygınlık %34,2'), h('Arpa çizgi hastalığı', 'Drechslera graminea', 'Yaygınlık %11,8'), h('Kara pas', 'Puccinia graminis', 'Yaygınlık %11,4'), h('Sarı pas', 'Puccinia striiformis', 'Yaygınlık %9,3')],
    not: '181 arpa tarlası.', kaynak: 'Eğilmez ve Boyraz 2019, Bahri Dağdaş Bit. Ar. Dergisi 8(2)', url: dp(908518) },
  { id: 'bugday-edirne', urunler: ['Buğday'], ...at('Edirne'), yillar: [2018, 2018],
    bulgular: [h('Septorya yaprak lekesi', 'Septoria tritici', '22 tarlanın 17’sinde'), h('Kahverengi pas', 'Puccinia recondita', '22 tarlanın 7’sinde'), h('Sarı pas', 'Puccinia striiformis', '22 tarlanın 3’ünde'), h('Külleme', 'Blumeria graminis', '22 tarlanın 3’ünde')],
    kaynak: 'Seidi Arslan ve ark. 2024, Bursa Uludağ Ü. Ziraat Fak. Dergisi 38(1)', url: dp(3325991) },
  { id: 'arpa-edirne', urunler: ['Arpa'], ...at('Edirne'), yillar: [2018, 2018],
    bulgular: [h('Arpa ağbenek lekesi (ağ formu)', 'Drechslera teres', '23 tarlanın 18’inde'), h('Arpa yaprak yanıklığı', 'Rhynchosporium secalis', '23 tarlanın 14’ünde'), h('Kahverengi pas', 'Puccinia hordei', '23 tarlanın 9’unda'), h('Külleme', 'Blumeria graminis', '23 tarlanın 4’ünde')],
    kaynak: 'Seidi Arslan ve ark. 2024, Bursa Uludağ Ü. Ziraat Fak. Dergisi 38(1)', url: dp(3325991) },
  { id: 'bugday-kirikkale', urunler: ['Buğday'], ...at('Kırıkkale'), yillar: [2015, 2015],
    bulgular: [h('Sarı pas', 'Puccinia striiformis', 'Ortalama %1,9'), h('Kara pas', 'Puccinia graminis', 'Ortalama %1,4'), h('Septorya yaprak lekesi', 'Septoria tritici', 'Ortalama %1,4')],
    not: '172 buğday tarlası; o yıl hastalık azmış.', kaynak: 'Kırıkkale yaprak hastalıkları, DergiPark 318207', url: dp(318207) },
  { id: 'arpa-kirikkale', urunler: ['Arpa'], ...at('Kırıkkale'), yillar: [2015, 2015], bulgular: [h('Arpa ağbenek lekesi (nokta formu)', 'Drechslera teres f. maculata', 'Ortalama %5,6')],
    not: '128 arpa tarlası.', kaynak: 'Kırıkkale yaprak hastalıkları, DergiPark 318207', url: dp(318207) },
  { id: 'arpa-eskisehir', urunler: ['Arpa'], ...at('Eskişehir'), yillar: [2012, 2012],
    bulgular: [h('Arpa ağbenek lekesi', 'Drechslera teres', 'En yaygın iki hastalıktan biri'), h('Arpa yaprak yanıklığı', 'Rhynchosporium secalis', 'En yaygın iki hastalıktan biri'), h('Külleme', 'Erysiphe graminis'), h('Rastık', 'Ustilago spp.')],
    not: '121 tarla.', kaynak: 'Eskişehir arpa çalışması, DergiPark 713020', url: dp(713020) },
  { id: 'bugday-trakya', urunler: ['Buğday'], ...at('Edirne', 'Tekirdağ', 'Kırklareli'), yillar: [2006, 2007], bulgular: [h('Kök ve kök boğazı çürüklüğü', 'Fusarium culmorum', 'En yaygın etmen bu')],
    kaynak: 'Trakya kök çürüklüğü çalışması, DergiPark 3112442', url: dp(3112442) },
  { id: 'bugday-van', urunler: ['Buğday'], ...at('Van'), yillar: [2017, 2017],
    bulgular: [z('Süne', 'Eurygaster integriceps', '9 ilçede, 22 noktada'), z('Ekin sap arısı', 'Cephus pygmaeus', '9 ilçede, 17 noktada'), z('Ekin bambulu', 'Anisoplia spp.', 'Hemen her yerde')],
    kaynak: 'Özgökçe ve ark. 2022, YYÜ Tarım Bil. Dergisi 32(1)', url: dp(1522861) },
  { id: 'bugday-yozgat', urunler: ['Buğday'], ...at('Yozgat'), bulgular: [z('Ekin sap arısı', 'Cephidae', 'Yoğunluk düşük, önemli sorun değil')],
    not: '84 buğday tarlası.', kaynak: 'İnce ve ark. 2022, Harran Tarım ve Gıda Bil. Dergisi 26(1)', url: dp(2090510) },
  { id: 'hububat-konya-hortumlu', urunler: ['Buğday', 'Arpa'], ...at('Konya'), yillar: [1995, 1996], bulgular: [z('Hububat hortumlu böceği', 'Pachytychius hordei', 'Orta Anadolu’da en yoğun il')],
    kaynak: 'Bitki Koruma Bülteni, DergiPark 41481', url: dp(41481) },

  // Nohut
  { id: 'nohut-kirsehir', urunler: ['Nohut'], ...at('Kırşehir'), yillar: [2021, 2021], bulgular: [h('Nohut antraknozu', 'Ascochyta rabiei', 'Yaygınlık %29,8; hastalık oranı %0,4')],
    not: 'O yıl hava hastalığı sınırlamış.', kaynak: 'Gümüşhane Ü. Fen Bil. Dergisi 2023', url: 'https://dergipark.org.tr/tr/pub/gumusfenbil/article/1113908' },
  { id: 'nohut-konya', urunler: ['Nohut'], ...at('Konya'), yillar: [1991, 1991],
    bulgular: [z('Nohut yapraksineği', 'Liriomyza cicerina', 'Yaygın; verim kaybı görülmemiş'), z('Yeşilkurt', 'Heliothis viriplaca, Helicoverpa armigera', 'Tarlaların %59’unda')],
    kaynak: 'Tamer ve ark. 1998, Bitki Koruma Bülteni 38', url: dp(41490) },
  akd('Gaziantep', 1986, '19,4', '1,5'), akd('Kahramanmaraş', 1986, '50,1', '8,0'), akd('Adana', 1986, '68,2', '13,0'), akd('Antalya', 1987, '40,9'),
  { id: 'nohut-orta-karadeniz', urunler: ['Nohut'], ...at('Samsun', 'Amasya', 'Tokat'), bulgular: [h('Nohut antraknozu', 'Ascochyta rabiei', 'En çok söylenen sorun (%45)')],
    not: 'Tarla sayımı değil, üretici anketi.', kaynak: 'Uzun ve Yılmaz 2025, Ekin Journal 11(1)', url: dp(4570169) },
  { id: 'nohut-ic-ege', urunler: ['Nohut'], ...at('Eskişehir', 'Uşak', 'Kütahya', 'Denizli'), bulgular: [h('Kök çürüklüğü', 'Fusarium spp.', '56 tarladan hasta bitki toplanmış')],
    kaynak: 'Nohut Fusarium çalışması, DergiPark 1279553', url: dp(1279553) },
  { id: 'nohut-urfa-ot', urunler: ['Nohut'], ...at('Şanlıurfa'), yillar: [2000, 2000], bulgular: [o('Yabani yulaf', 'Avena sterilis'), o('Köpekdişi ayrığı', 'Cynodon dactylon'), o('Yabani hardal', 'Sinapis arvensis'), o('Tarla sarmaşığı', 'Convolvulus arvensis')],
    kaynak: 'Demir ve ark. 2001, Bitki Koruma Bülteni 41', url: 'https://dergipark.org.tr/tr/download/article-file/41430' },

  // Mercimek
  mku('Diyarbakır', '26,9', '29,2'), mku('Mardin', '65,3', '33,8'), mku('Şanlıurfa', '59,1', '34,2'),
  { id: 'mercimek-adiyaman', urunler: ['Mercimek'], ...at('Adıyaman'), yillar: [2022, 2023], bulgular: [z('Pis kokulu böcekler (tebeşirleşme)', 'Dolycoris baccarum, Piezodorus lituratus', 'En yoğun: Samsat')],
    not: 'Tanede tebeşirleşme yapıyor; en yüksek zarar Samsat köylerinde.', kaynak: 'Adıyaman mercimek çalışması, DergiPark 4297120', url: dp(4297120) },
  { id: 'mercimek-diyarbakir-canavar', urunler: ['Mercimek'], ...at('Diyarbakır'), yillar: [2007, 2007], bulgular: [o('Canavar otu', 'Orobanche crenata')],
    kaynak: 'Türk. Biyo. Müc. Derg. 2014, 5(2)', url: 'https://dergipark.org.tr/tr/download/article-file/208548' },
  { id: 'mercimek-antep', urunler: ['Mercimek'], ...AKD, ...at('Gaziantep'), yillar: [1986, 1987], bulgular: [h('Kök çürüklüğü ve solgunluk', undefined, 'Çiçek–meyve döneminde %50,6–66,4')] },
  { id: 'mercimek-yozgat', urunler: ['Mercimek'], ...at('Yozgat'), yillar: [1990, 1990],
    bulgular: [z('Kapsülkurdu', 'Etiella zinckenella', 'Tarlaların tamamında'), z('Mercimek tohumböceği', 'Bruchus lentis', 'Baskın tür'), z('Mercimek hortumluböceği', 'Sitona crinitus', 'Yoğun')],
    kaynak: 'Tamer ve ark. 1998, Bitki Koruma Bülteni 38', url: dp(41490) },
];

export const SURVEY_NEAR_KM = 250;
const SURVEY_FAR_KM = 600;
const OLD_YEARS = 15;
const lower = (v: string) => v.trim().toLocaleLowerCase('tr-TR');

export const isOldSurvey = (s: PestSurvey, year = new Date().getFullYear()) => !!s.yillar && year - s.yillar[1] > OLD_YEARS;
export const surveyYears = (s: PestSurvey) => (s.yillar ? (s.yillar[0] === s.yillar[1] ? `${s.yillar[0]}` : `${s.yillar[0]}–${s.yillar[1]}`) : 'tarama yılı doğrulanamadı');

/** 250 km içindeki taramalar, yakından uzağa; hiç yoksa 600 km içindeki en yakın tek tarama (`uzak`). */
export function nearbySurveys(crop: string | null | undefined, lat: number | null, lng: number | null) {
  if (!crop || lat === null || lng === null) return { uzak: false, liste: [] as Array<PestSurvey & { km: number }> };
  const c = lower(crop);
  const all = PEST_SURVEYS.filter((s) => s.urunler.some((u) => c === lower(u) || (lower(u) !== 'arpa' && c.includes(lower(u)))))
    .map((s) => ({ ...s, km: Math.round(Math.min(...s.sites.map((p) => distanceKm([lat, lng], p)))) }))
    .sort((a, b) => a.km - b.km || (b.yillar?.[1] ?? 0) - (a.yillar?.[1] ?? 0));
  const near = all.filter((s) => s.km <= SURVEY_NEAR_KM);
  return near.length ? { uzak: false, liste: near } : { uzak: true, liste: all.filter((s) => s.km <= SURVEY_FAR_KM).slice(0, 1) };
}
