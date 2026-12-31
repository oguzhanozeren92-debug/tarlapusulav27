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
  Afyonkarahisar: [38.76, 30.54], Ağrı: [39.72, 43.05], Ankara: [39.93, 32.86], Aydın: [37.85, 27.85], Balıkesir: [39.65, 27.88], Bartın: [41.63, 32.34], Batman: [37.88, 41.13],
  Bitlis: [38.4, 42.11], Bolu: [40.74, 31.61], Bursa: [40.19, 29.06], Düzce: [40.84, 31.16], Erzincan: [39.75, 39.49], Giresun: [40.91, 38.39], Gümüşhane: [40.46, 39.48], Hatay: [36.4, 36.35],
  İzmir: [38.42, 27.14], Karaman: [37.18, 33.22], Kastamonu: [41.38, 33.78], Kayseri: [38.73, 35.48], Nevşehir: [38.62, 34.71], Niğde: [37.97, 34.68], Ordu: [40.98, 37.88], Osmaniye: [37.07, 36.25],
  Sakarya: [40.76, 30.4], Trabzon: [41.0, 39.72], Zonguldak: [41.45, 31.79],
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

  // Buğday ve arpa, ek iller
  { id: 'arpa-elazig', urunler: ['Arpa'], ...at('Elazığ'), bulgular: [h('Arpa ağbenek lekesi', 'Drechslera teres', 'En çok tarlada görülen'), h('Arpa yaprak yanıklığı', 'Rhynchosporium secalis', 'İkinci sırada')],
    kaynak: 'Saraç ve ark., Elazığ arpa yaprak hastalıkları, DergiPark 747540', url: dp(747540) },
  { id: 'bugday-diyarbakir-ot', urunler: ['Buğday'], ...at('Diyarbakır'), yillar: [2016, 2017], bulgular: [o('Yabani yulaf', 'Avena fatua', 'En sık rastlananlardan'), o('Yabani hardal', 'Sinapis arvensis', 'En sık rastlananlardan')],
    not: '17 ilçede 106 tarla.', kaynak: 'Bitki Koruma Bülteni, DergiPark 322889', url: 'https://dergipark.org.tr/tr/pub/bitkorb/issue/33274/322889' },
  { id: 'hububat-agri-sune', urunler: ['Buğday', 'Arpa'], ...at('Ağrı'), bulgular: [z('Süne', 'Eurygaster integriceps')],
    kaynak: 'Alaserhat ve Canbay 2018, Harran Tarım ve Gıda Bil. Dergisi 22(3)', url: dp(535204) },

  // Üzüm
  { id: 'bag-diyarbakir', urunler: ['Üzüm'], ...at('Diyarbakır'), yillar: [2021, 2022], bulgular: [z('Salkım güvesi', 'Lobesia botrana', 'Ana zararlı')],
    not: 'Hazro ilçesinde iki bağ.', kaynak: 'Sermen ve Kaplan 2024, DergiPark 2964812', url: dp(2964812) },

  { id: 'bag-ege', urunler: ['Üzüm'], ...at('Manisa', 'İzmir', 'Denizli'), yillar: [2007, 2012], bulgular: [h('Kav hastalığı', undefined, 'Yaşlı bağlarda')],
    not: 'Gelen şikâyet, örnek ve arazi kontrollerinden.', kaynak: 'Ege bağları kav ve petri hastalığı yazısı, DergiPark 409209', url: dp(409209) },

  // Elma, armut, ayva
  { id: 'elma-yozgat', urunler: ['Elma'], ...at('Yozgat'), yillar: [2018, 2018], bulgular: [h('Ateş yanıklığı', 'Erwinia amylovora', 'Yaygınlık %70; bulunma oranı %0,9')],
    kaynak: 'Öztürk ve ark. 2021, MKÜ Tarım Bil. Dergisi 26(1)', url: 'https://dergipark.org.tr/en/pub/mkutbd/article/844261' },
  { id: 'armut-yozgat', urunler: ['Armut'], ...at('Yozgat'), yillar: [2018, 2018], bulgular: [h('Ateş yanıklığı', 'Erwinia amylovora', 'Yaygınlık %91; bulunma oranı %20')],
    kaynak: 'Öztürk ve ark. 2021, MKÜ Tarım Bil. Dergisi 26(1)', url: 'https://dergipark.org.tr/en/pub/mkutbd/article/844261' },
  { id: 'elma-van', urunler: ['Elma'], ...at('Van', 'Bitlis'), yillar: [2015, 2015], bulgular: [h('Ateş yanıklığı', 'Erwinia amylovora', 'Yaygınlık ortalama %36, Erciş’te %66,6')],
    not: '41 bahçe; hastalık oranı düşükmüş (%0,23).', kaynak: 'Kıpçak ve Akköprü 2017, DergiPark 323692', url: dp(323692) },
  { id: 'elma-kmaras', urunler: ['Elma'], ...at('Kahramanmaraş'), bulgular: [h('Ateş yanıklığı', 'Erwinia amylovora', 'Yaygınlık %0,9')], kaynak: 'Harmanda ve ark. 2021, Ziraat Fakültesi Dergisi 16', url: dp(2039360) },
  { id: 'armut-kmaras', urunler: ['Armut'], ...at('Kahramanmaraş'), bulgular: [h('Ateş yanıklığı', 'Erwinia amylovora', 'Yaygınlık %4,3')], kaynak: 'Harmanda ve ark. 2021, Ziraat Fakültesi Dergisi 16', url: dp(2039360) },
  { id: 'ayva-kmaras', urunler: ['Ayva'], ...at('Kahramanmaraş'), bulgular: [h('Ateş yanıklığı', 'Erwinia amylovora', 'Yaygınlık %16,4')], kaynak: 'Harmanda ve ark. 2021, Ziraat Fakültesi Dergisi 16', url: dp(2039360) },
  { id: 'elma-adana', urunler: ['Elma'], ...at('Adana'), yillar: [1990, 1990], bulgular: [h('Ateş yanıklığı', 'Erwinia amylovora', 'Yaygınlık %8,3')], kaynak: 'Bitki Koruma Bülteni, DergiPark 41602', url: dp(41602) },
  { id: 'elma-erzincan', urunler: ['Elma'], ...at('Erzincan', 'Gümüşhane'), yillar: [1997, 1997], bulgular: [h('Karaleke', 'Venturia inaequalis', 'Önemli bulunmuş')], kaynak: 'Bitki Koruma Bülteni, DergiPark 41616', url: dp(41616) },
  { id: 'ceviz-erzincan', urunler: ['Ceviz'], ...at('Erzincan', 'Gümüşhane'), yillar: [1997, 1997], bulgular: [h('Ceviz antraknozu', 'Gnomonia leptostyla', 'Önemli bulunmuş')], kaynak: 'Bitki Koruma Bülteni, DergiPark 41616', url: dp(41616) },
  { id: 'seftali-erzincan', urunler: ['Şeftali'], ...at('Erzincan', 'Gümüşhane'), yillar: [1997, 1997], bulgular: [h('Yaprak kıvırcıklığı', 'Taphrina deformans', 'Önemli bulunmuş')], kaynak: 'Bitki Koruma Bülteni, DergiPark 41616', url: dp(41616) },
  { id: 'ceviz-konya', urunler: ['Ceviz'], ...at('Konya'), yillar: [2015, 2016], bulgular: [h('Ceviz antraknozu', 'Gnomonia leptostyla')], not: 'Beyşehir’de çeşitler üzerinde izlenmiş.', kaynak: 'Beyşehir ceviz antraknozu çalışması, DergiPark 539810', url: dp(539810) },

  // Kiraz ve vişne
  { id: 'kiraz-elazig', urunler: ['Kiraz'], ...at('Elazığ'), bulgular: [z('Kiraz sineği', 'Rhagoletis cerasi')], not: 'Uçuş en geç haziranın üçüncü haftasında bitmiş.', kaynak: 'Kaplan 2019, EJOSAT 16', url: dp(729500) },
  { id: 'kiraz-erzincan', urunler: ['Kiraz', 'Vişne'], ...at('Erzincan'), bulgular: [z('Kiraz sineği', 'Rhagoletis cerasi', 'Ana zararlı')], kaynak: 'Alaserhat ve ark. 2021, Akademik Ziraat Dergisi', url: dp(1105452) },
  { id: 'kiraz-bolu', urunler: ['Kiraz', 'Vişne'], ...at('Bolu'), bulgular: [z('Kırmızıörümcekler', 'Panonychus ulmi, Tetranychus urticae', 'Yaygın')], kaynak: 'Kaçar ve Koca, Bolu kiraz–vişne çalışması, DergiPark 1089569', url: dp(1089569) },
  { id: 'kiraz-orta-anadolu', urunler: ['Kiraz'], ...at('Afyonkarahisar', 'Ankara', 'Konya', 'Isparta'), bulgular: [h('Dal kanseri ve kuruma', 'Leucostoma spp.')], kaynak: 'Tanıker ve ark., Orta Anadolu kiraz çalışması, DergiPark 904640', url: dp(904640) },

  // Zeytin
  { id: 'zeytin-bursa', urunler: ['Zeytin'], ...at('Bursa'), bulgular: [h('Verticillium solgunluğu', 'Verticillium dahliae', 'Orhangazi: damızlık bahçede %50, fidanlıkta %44,4')], kaynak: 'Zeytin fidanlıkları çalışması, DergiPark 259715', url: dp(259715) },
  { id: 'zeytin-tekirdag', urunler: ['Zeytin'], ...at('Tekirdağ'), bulgular: [h('Zeytin dal kanseri', 'Pseudomonas savastanoi')], kaynak: 'Bitgen ve Mirik 2021, DergiPark 1583698', url: dp(1583698) },

  // Domates, biber, patlıcan
  { id: 'domates-elazig', urunler: ['Domates'], ...at('Elazığ'), yillar: [2012, 2014], bulgular: [h('Kök çürüklükleri', 'Rhizoctonia solani, Fusarium solani', 'Yaygınlık %20,3 ve %17,4'), h('Yaprak lekesi', 'Alternaria alternata')],
    kaynak: 'Mutlu ve Üstüner 2017, Türk Tarım ve Doğa Bil. Dergisi 4(4)', url: dp(354703) },
  { id: 'domates-mersin', urunler: ['Domates'], ...at('Mersin'), bulgular: [z('Domates güvesi', 'Tuta absoluta', 'Bitki başına bulaşık meyve en çok %38,4')], not: 'Seralarda.', kaynak: 'Karut ve ark. 2011, Türk. Entomol. Derg. 35(2)', url: dp(1873292) },
  { id: 'domates-orta-anadolu', urunler: ['Domates'], ...at('Ankara', 'Konya', 'Eskişehir', 'Zonguldak', 'Bartın'), yillar: [2011, 2012], bulgular: [z('Domates güvesi', 'Tuta absoluta', 'Hemen her ilde bulunmuş')], kaynak: 'Erdoğan ve ark. 2014, Bitki Koruma Bülteni 54(3)', url: dp(798789) },
  { id: 'domates-denizli', urunler: ['Domates'], ...at('Denizli'), yillar: [2020, 2021], bulgular: [z('Domates güvesi', 'Tuta absoluta')], not: 'Çivril, açık tarla.', kaynak: 'Kılıçoğlu 2022, Pamukkale Üniversitesi yüksek lisans tezi', url: 'https://gcris.pau.edu.tr/bitstream/11499/45706/1/10343106.pdf' },
  { id: 'domates-izmir', urunler: ['Domates'], ...at('İzmir'), yillar: [2021, 2022], bulgular: [z('Domates güvesi', 'Tuta absoluta')], not: 'Bayındır, tarla domatesi.', kaynak: 'Çayiçi ve Ünlü 2023, DergiPark 2750875', url: dp(2750875) },
  { id: 'domates-usak', urunler: ['Domates'], ...at('Uşak'), bulgular: [z('Domates güvesi', 'Tuta absoluta', 'Sera ve açık alanda')], kaynak: 'SDÜ 2015, Uşak domates çalışması, DergiPark 194077', url: dp(194077) },
  { id: 'domates-urfa', urunler: ['Domates'], ...at('Şanlıurfa'), bulgular: [z('Domates güvesi', 'Tuta absoluta')], kaynak: 'Şanlıurfa Tuta absoluta doğal düşmanları, DergiPark 1673135', url: dp(1673135) },
  { id: 'domates-antalya', urunler: ['Domates'], ...at('Antalya'), bulgular: [z('Domates güvesi', 'Tuta absoluta', 'Ana zararlı; serada kışın da yaşıyor'), h('Kök çürüklüğü', 'Rhizoctonia solani', 'Kumluca seraları: %14,1–25,7'), h('Beyaz çürüklük', 'Sclerotinia sclerotiorum', 'Kumluca seraları: %2,4–12,1')],
    not: 'Güve: Topuz ve Tekşam 2024, DergiPark 3766699.', kaynak: 'Kumluca sera hastalıkları, DergiPark 194122', url: dp(194122) },
  { id: 'patlican-antalya', urunler: ['Patlıcan'], ...at('Antalya'), bulgular: [h('Gövde çürüklüğü', 'Sclerotium rolfsii', 'Yaygınlık %8–10')], not: 'Kumluca seraları.', kaynak: 'Kumluca sera hastalıkları, DergiPark 194122', url: dp(194122) },
  { id: 'biber-antalya', urunler: ['Biber'], ...at('Antalya'), bulgular: [h('Kurşuni küf', 'Botrytis cinerea', 'Yaygın')], not: 'Kumluca seraları.', kaynak: 'Kumluca sera hastalıkları, DergiPark 194122', url: dp(194122) },

  // Kabakgiller
  { id: 'hiyar-antalya', urunler: ['Hıyar'], ...at('Antalya'), bulgular: [h('Fusarium hastalıkları', 'Fusarium sp.', 'Yaygınlık %20,3–57,4')], not: 'Kumluca seraları.', kaynak: 'Kumluca sera hastalıkları, DergiPark 194122', url: dp(194122) },
  { id: 'kavun-antalya', urunler: ['Kavun'], ...at('Antalya'), bulgular: [h('Fusarium hastalıkları', 'Fusarium sp.', 'Yaygınlık %43,3–82,1')], not: 'Kumluca seraları.', kaynak: 'Kumluca sera hastalıkları, DergiPark 194122', url: dp(194122) },
  { id: 'hiyar-elazig', urunler: ['Hıyar'], ...at('Elazığ'), yillar: [2011, 2014], bulgular: [h('Mildiyö', 'Pseudoperonospora cubensis', '%36,5'), h('Külleme', 'Erysiphe cichoracearum', '%20,3'), h('Antraknoz', 'Colletotrichum lagenarium', '%11,8')], not: 'Örtüaltı.', kaynak: 'Elazığ örtüaltı hıyar çalışması, DergiPark 712971', url: dp(712971) },
  { id: 'kabakgil-diyarbakir', urunler: ['Kavun', 'Karpuz', 'Hıyar', 'Kabak'], ...at('Diyarbakır', 'Mardin'), yillar: [2013, 2013], bulgular: [h('Virüs hastalıkları', undefined, 'Yaygınlık: ilk dönem %38, ikinci dönem %52,3')], kaynak: 'YÖK tez kaydı 20.500.12812/113932', url: 'https://acikbilim.yok.gov.tr/handle/20.500.12812/113932' },
  { id: 'kabakgil-ege', urunler: ['Kavun', 'Karpuz', 'Hıyar', 'Kabak', 'Bal Kabağı'], ...at('İzmir', 'Aydın', 'Manisa', 'Balıkesir'), yillar: [2003, 2004], bulgular: [h('Virüs hastalıkları', undefined, 'İllere göre tarlaların %5–15,6’sında')], not: '278 tarla.', kaynak: 'Bitki Koruma Bülteni, DergiPark 48890', url: 'https://dergipark.org.tr/tr/pub/bitkorb/article/48890' },
  { id: 'kabakgil-eskisehir', urunler: ['Kavun', 'Karpuz', 'Hıyar', 'Kabak'], ...at('Eskişehir'), bulgular: [h('Virüs hastalıkları', undefined, 'Yaygınlık %4,1')], kaynak: 'Karabıyık ve Yeşil 2021, Ege Üniv. Ziraat Fak. Derg. 58(4)', url: dp(1446833) },
  { id: 'kabak-yozgat', urunler: ['Çerezlik Kabak'], ...at('Yozgat'), bulgular: [h('Karpuz mozaik virüsü (WMV)', undefined, 'Örneklerin %57,9’unda'), h('Kabak sarı mozaik virüsü (ZYMV)', undefined, 'Örneklerin %53,6’sında')], kaynak: 'Yozgat çerezlik kabak çalışması, DergiPark 785923', url: dp(785923) },

  // Patates
  { id: 'patates-virus', urunler: ['Patates'], ...at('Afyonkarahisar', 'Bolu', 'Nevşehir', 'Niğde'), yillar: [2003, 2004], bulgular: [h('Virüs hastalıkları', undefined, 'Hastalık oranı %32,4 ve %34,1')], kaynak: 'Bitki Koruma Bülteni, DergiPark 41538', url: dp(41538) },
  { id: 'patates-konya', urunler: ['Patates'], ...at('Konya', 'Karaman'), bulgular: [h('Yumuşak çürüklük bakterileri', 'Pectobacterium brasiliense, P. parmentieri')], kaynak: 'Hatay Mustafa Kemal Üniversitesi tezi, 2021', url: 'https://openaccess.mku.edu.tr/bitstreams/72b47f7f-19aa-4fde-9656-01e13bc52e77/download' },
  { id: 'patates-guve', urunler: ['Patates'], ...at('Bolu'), bulgular: [z('Patates güvesi', 'Phthorimaea operculella', 'Depoda bulaşma %0,2–22')], not: 'Tarlada yeşil aksamda görülmemiş, depoda önemli.', kaynak: 'Bitki Koruma Bülteni 29, 1989', url: dp(41371) },

  // Fındık
  ...([['Sakarya', '7,3'], ['Düzce', '10,4'], ['Zonguldak', '10'], ['Samsun', '1,9'], ['Ordu', '1,2'], ['Giresun', '9'], ['Trabzon', '14,9']] as const).map(([il, y]): PestSurvey => ({
    id: `findik-bakteri-${il}`, urunler: ['Fındık'], ...at(il), bulgular: [h('Fındık bakteriyel yanıklığı', 'Xanthomonas arboricola pv. corylina', `Yaygınlık %${y}`)], kaynak: 'Bitki Koruma Bülteni 53(3), 2013', url: dp(41683) })),
  ...([['Ordu', '92'], ['Giresun', '85,7'], ['Trabzon', '64,9']] as const).map(([il, y]): PestSurvey => ({
    id: `findik-botrytis-${il}`, urunler: ['Fındık'], ...at(il), yillar: [2008, 2010], bulgular: [h('Çotanak yanıklığı', 'Botrytis cinerea', `Yaygınlık %${y}`)], kaynak: 'Bitki Koruma Bülteni 52(1), 2012', url: dp(41651) })),
  { id: 'findik-duzce', urunler: ['Fındık'], ...at('Düzce'), yillar: [2016, 2016], bulgular: [h('Külleme', 'Erysiphe sp.', 'O yıl salgın yapmış')], not: '62 bahçe.', kaynak: 'Altın 2017, Bitki Koruma Bülteni 57(2)', url: dp(318208) },
  { id: 'findik-kokarca', urunler: ['Fındık'], ...at('Ordu', 'Giresun'), yillar: [2023, 2024], bulgular: [z('Kahverengi kokarca', 'Halyomorpha halys', 'Önemli kayıp; en çok sahil–300 m arası')], kaynak: 'Fındık Araştırma Enstitüsü, kahverengi kokarca belgesi', url: 'https://arastirma.tarimorman.gov.tr/findik/Belgeler/Kahverengi%20Kokarca%20-%20K%C3%B6keni%20Biyolojisi%20Zararlar%C4%B1%20ve%20M%C3%BCcadelesi.docx' },

  // Turunçgil
  ...([['Hatay', '78,6', '77,3'], ['Mersin', '57,7', '50,6'], ['Adana', '54,8', '52,9'], ['Osmaniye', '33,3', '53,3']] as const).map(([il, a, b]): PestSurvey => ({
    id: `turuncgil-kabuklubit-${il}`, urunler: ['Portakal', 'Mandalina', 'Limon', 'Greyfurt'], ...at(il), yillar: [2012, 2013], bulgular: [z('Turunçgil beyaz kabuklubiti', 'Parlatoria pergandii', `Bulaşıklık %${a}, ertesi yıl %${b}`)],
    kaynak: 'Doğu Akdeniz kabuklubit çalışması, DergiPark 615874', url: dp(615874) })),
  ...([['Limon', '36'], ['Mandalina', '25,3'], ['Portakal', '17,6'], ['Greyfurt', '17,5']] as const).map(([urun, y]): PestSurvey => ({
    id: `turuncgil-cuce-${urun}`, urunler: [urun], ...at('Adana', 'Mersin', 'Hatay'), bulgular: [h('Klorotik cüceleşme virüsü (CCDaV)', undefined, `Enfeksiyon %${y}`)], kaynak: 'Çukurova Tarım ve Gıda Bil. Dergisi, DergiPark 515925', url: dp(515925) })),

  // Mısır, pamuk
  { id: 'misir-tarsus', urunler: ['Mısır'], ...at('Mersin'), yillar: [2020, 2020], bulgular: [z('Yeşilkurt', 'Helicoverpa armigera', 'Üreticilerin %60’ı'), h('Mısır yaprak yanıklığı', 'Bipolaris maydis', 'Üreticilerin %60’ı'), o('Kanyaş', 'Sorghum halepense', 'Üreticilerin %69’u')],
    not: 'Tarsus’ta üretici anketi: en çok karşılaştıkları sorunlar.', kaynak: 'Tarsus mısır anketi, DergiPark 2709227', url: dp(2709227) },
  { id: 'misir-samsun', urunler: ['Mısır'], ...at('Samsun'), yillar: [2010, 2010], bulgular: [h('Koçan ve tane küfleri', 'Penicillium spp.', 'Tanelerde en çok bulunan küf (%69,3)')], not: '42 tarla ve çiftçi deposu.', kaynak: 'Samsun mısır küfleri çalışması, DergiPark 269048', url: dp(269048) },
  { id: 'pamuk-gap', urunler: ['Pamuk'], ...at('Adıyaman', 'Batman', 'Diyarbakır', 'Mardin', 'Siirt', 'Şanlıurfa'), bulgular: [h('Verticillium solgunluğu', 'Verticillium dahliae', 'Yaygınlık %79,3; hastalık oranı %16,3')], kaynak: 'Sağır ve ark. 1995; aktaran DergiPark 52976', url: dp(52976) },
  { id: 'pamuk-cukurova', urunler: ['Pamuk'], ...at('Hatay', 'Kahramanmaraş', 'Adana', 'Mersin', 'Osmaniye'), yillar: [2000, 2001], bulgular: [h('Verticillium solgunluğu', 'Verticillium dahliae', 'Yaygınlık %37,1')], not: '151 tarla.', kaynak: 'Derviş ve Biçici 2005; aktaran DergiPark 52976', url: dp(52976) },
  { id: 'pamuk-ege', urunler: ['Pamuk'], ...at('Aydın', 'İzmir', 'Manisa'), bulgular: [h('Verticillium solgunluğu', 'Verticillium dahliae', 'Yakalanma oranı %27')], kaynak: 'Sezgin 1985; aktaran DergiPark 284960', url: dp(284960) },
  { id: 'pamuk-antalya', urunler: ['Pamuk'], ...at('Antalya'), bulgular: [h('Verticillium solgunluğu', 'Verticillium dahliae', 'Yakalanma oranı %13,9')], kaynak: 'Esentepe 1979; aktaran DergiPark 41657', url: dp(41657) },
  { id: 'pamuk-aydin-yesilkurt', urunler: ['Pamuk'], ...at('Aydın'), yillar: [2010, 2010], bulgular: [z('Yeşilkurt', 'Helicoverpa armigera', 'O yıl ildeki en önemli sorun')], kaynak: 'İzmir Ticaret Borsası Ege pamuk rekolte raporu 2010–2011', url: 'https://itb.org.tr/dosya/rekolteraporu/20102011-sezonu-ege-bolgesi-rekolte-tahmin-raporu--1.pdf' },

  // Nar, erik
  { id: 'nar-urfa', urunler: ['Nar'], ...at('Şanlıurfa'), yillar: [2011, 2012], bulgular: [z('Harnup güvesi', 'Apomyelois ceratoniae', 'En bulaşık ilçede %45, ertesi yıl %61')], kaynak: 'Şanlıurfa harnup güvesi çalışması, DergiPark 64149', url: dp(64149) },
  { id: 'nar-aydin', urunler: ['Nar'], ...at('Aydın'), yillar: [2009, 2011], bulgular: [h('Solgunluk', undefined, 'Ağaçların %4,7’sinde')], not: '96 bahçe, 17.125 ağaç.', kaynak: 'Aydın nar hastalıkları, DergiPark 590332', url: dp(590332) },
  { id: 'nar-cukurova', urunler: ['Nar'], ...at('Adana', 'Mersin'), bulgular: [h('Meyve çürüklüğü', undefined, '%4,4–11'), h('Gövde çürümesi', undefined, '%4,2')], not: '26 bahçe.', kaynak: 'Çetin ve Erkılıç 2007; aktaran DergiPark 1351128', url: dp(1351128) },
  { id: 'erik-kayseri', urunler: ['Erik'], ...at('Kayseri'), bulgular: [h('Şarka', 'Plum pox virus')], not: 'Yahyalı’da bir erik bahçesinde saptanmış.', kaynak: 'Kayseri şarka çalışması, DergiPark 236086', url: dp(236086) },

  // Şeker pancarı
  ...([['Yozgat', '82,4'], ['Kırşehir', '75'], ['Kastamonu', '72,7']] as const).map(([il, y]): PestSurvey => ({
    id: `pancar-cercospora-${il}`, urunler: ['Şeker Pancarı'], ...at(il), bulgular: [h('Cercospora yaprak lekesi', 'Cercospora beticola', `Tarlaların %${y}’inde`.replace('72,7’inde', '72,7’sinde').replace('82,4’inde', '82,4’ünde'))], kaynak: 'Fitopatoloji Dergisi 47(1), 2018', url: dp(590340) })),
  { id: 'pancar-kirsehir', urunler: ['Şeker Pancarı'], ...at('Kırşehir'), bulgular: [h('Cercospora yaprak lekesi', 'Cercospora beticola', '60 tarlanın 9’unda')], kaynak: 'Kırşehir şeker pancarı çalışması, DergiPark 2333520', url: dp(2333520) },
  { id: 'pancar-kayseri', urunler: ['Şeker Pancarı'], ...at('Kayseri'), bulgular: [h('Cercospora yaprak lekesi', 'Cercospora beticola', 'Yaygınlık: Sarıoğlan %80, Yeşilhisar %65')], kaynak: 'Altınok 2012, Derim 29', url: dp(53007) },
  { id: 'pancar-isparta', urunler: ['Şeker Pancarı'], ...at('Isparta'), bulgular: [h('Külleme', undefined, 'En yaygın yaprak hastalığı'), h('Yaprak lekeleri', 'Alternaria, Cercospora'), h('Kök çürüklüğü', 'Rhizoctonia solani, Pythium spp.')], kaynak: 'Özgönen ve Çulal Kılıç, Isparta çalışması, DergiPark 308803', url: dp(308803) },

  // Çilek, çeltik
  { id: 'cilek-duzce', urunler: ['Çilek'], ...at('Düzce'), yillar: [2012, 2012], bulgular: [h('Kurşuni küf', 'Botrytis cinerea', 'Bütün tarlalarda'), h('Çilek yaprak lekesi', 'Mycosphaerella fragariae', 'Bütün tarlalarda')], kaynak: 'Sarıgül Ertek ve ark. 2018, Bitki Koruma Bülteni 58(3)', url: 'https://dergipark.org.tr/en/pub/bitkorb/article/449140' },
  { id: 'cilek-aydin', urunler: ['Çilek'], ...at('Aydın'), yillar: [2009, 2011], bulgular: [h('Kök ve taç hastalıkları', 'Fusarium spp., Rhizoctonia spp.', 'Yeşil fidede %5,6 ve %3,5 (2010–2011)')], kaynak: 'Aydın çilek fidesi çalışması, DergiPark 409669', url: dp(409669) },
];

export const SURVEY_NEAR_KM = 250;
const SURVEY_FAR_KM = 600;
const OLD_YEARS = 15;
const lower = (v: string) => v.trim().toLocaleLowerCase('tr-TR');

/** Kaynak künyesindeki yayın yılı; tarama yılı bilinmiyorsa onun yerine söylenir. */
const pubYear = (s: PestSurvey) => Number(s.kaynak?.match(/\b(?:19|20)\d{2}\b/)?.[0]) || null;
export const isOldSurvey = (s: PestSurvey, year = new Date().getFullYear()) => { const y = s.yillar?.[1] ?? pubYear(s); return !!y && year - y > OLD_YEARS; };
export const surveyYears = (s: PestSurvey) => {
  if (s.yillar) return s.yillar[0] === s.yillar[1] ? `${s.yillar[0]}` : `${s.yillar[0]}–${s.yillar[1]}`;
  const y = pubYear(s);
  return y ? `yayın ${y}, tarama yılı doğrulanamadı` : 'tarama yılı doğrulanamadı';
};
/** Kelime eşleşir ("Makarnalık Buğday"), ek eşleşmez ("Yer Elması" elma, "Enginar" nar değildir). */
const ALIAS: Record<string, string> = { 'çukurova pamuğu': 'pamuk', 'şeker mısırı': 'mısır', 'tatlı patates': '' };
const cropMatches = (crop: string, urun: string) => { const c = ALIAS[crop] ?? crop; return c === urun || c.split(' ').includes(urun); };

/** 250 km içindeki taramalar, yakından uzağa; hiç yoksa 600 km içindeki en yakın tek tarama (`uzak`). */
export function nearbySurveys(crop: string | null | undefined, lat: number | null, lng: number | null) {
  if (!crop || lat === null || lng === null) return { uzak: false, liste: [] as Array<PestSurvey & { km: number }> };
  const c = lower(crop);
  const all = PEST_SURVEYS.filter((s) => s.urunler.some((u) => cropMatches(c, lower(u))))
    .map((s) => ({ ...s, km: Math.round(Math.min(...s.sites.map((p) => distanceKm([lat, lng], p)))) }))
    .sort((a, b) => a.km - b.km || (b.yillar?.[1] ?? 0) - (a.yillar?.[1] ?? 0));
  const near = all.filter((s) => s.km <= SURVEY_NEAR_KM);
  return near.length ? { uzak: false, liste: near } : { uzak: true, liste: all.filter((s) => s.km <= SURVEY_FAR_KM).slice(0, 1) };
}
