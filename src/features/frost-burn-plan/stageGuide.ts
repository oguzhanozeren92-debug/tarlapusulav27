/**
 * Don kartındaki gelişim evresi tarifleri ve fotoğrafları. Fotoğraflar Wikimedia Commons'tan,
 * yalnız ticari kullanıma izin veren lisanslarla (CC0, kamu malı, CC BY-SA); küçültüldü/kırpıldı ve
 * uygulamaya gömüldü (public/stage-images), sunucu trafiği yoktur. Fotoğrafçı ve lisans gösterilmelidir.
 * photo: null — evreyi doğru gösteren serbest lisanslı fotoğraf bulunamadı; yalnız tarif gösterilir.
 */
export type StagePhoto = { file: string; artist: string; license: string; page: string };
export type StageGuide = { text: string; photo: StagePhoto | null };

/** Anahtar: crop_frost_thresholds.crop_key + ':' + stage_key */
export const STAGE_GUIDE: Record<string, StageGuide> = {
  "badem:green_tip": {
    text: "Tomurcuk pulları aralandı, uçta yeşil çanak görünüyor. Çiçek henüz kapalı.",
    photo: { file: "badem-green-tip.webp", artist: "Yair Haklai", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Buds-Prunus_dulcis-Jerusalem-2.jpg" },
  },
  "badem:popcorn": {
    text: "Pembe-beyaz taç yapraklar balon gibi şişti, açılmasına birkaç gün kaldı. Dalda patlamış mısır gibi durur.",
    photo: { file: "badem-popcorn.webp", artist: "Yair Haklai", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Buds-Prunus_dulcis-Jerusalem-2016.jpg" },
  },
  "badem:full_bloom": {
    text: "Çiçeklerin çoğu açık, taç yapraklar henüz dökülmedi.",
    photo: { file: "badem-full-bloom.webp", artist: "י.ש. at Hebrew Wikipedia", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Shaked02.jpg" },
  },
  "badem:small_nut": {
    text: "Taç yapraklar döküldü, tüylü küçük çağla görünüyor. Dona en hassas evre.",
    photo: { file: "badem-small-nut.webp", artist: "Tylwyth Eldar", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Carcassonne_-_Amandes_02.jpg" },
  },
  "kayısı:bud_swell": {
    text: "Kış tomurcuğu yuvarlaklaştı, kahverengi pulların arası açılmaya başladı.",
    photo: null,
  },
  "kayısı:bud_burst": {
    text: "Pullar ayrıldı, tomurcuğun ucu aralandı; kırmızı çanak yeni seçiliyor.",
    photo: null,
  },
  "kayısı:red_tip": {
    text: "Tomurcuklar koyu kırmızı-mor; taç yaprak henüz görünmüyor.",
    photo: { file: "kayisi-red-tip.webp", artist: "Victor M. Vicente Selvas", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Borrons_de_Luizet_3_de_mar%C3%A7_2007_028.jpg" },
  },
  "kayısı:first_white": {
    text: "Kırmızı çanağın ucundan beyaz taç yaprak çıktı, çiçek kapalı.",
    photo: { file: "kayisi-first-white.webp", artist: "SAplants", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Prunus_armeniaca_1DS-II_7870.jpg" },
  },
  "kayısı:first_bloom": {
    text: "İlk çiçekler açtı, tomurcukların çoğu hâlâ kapalı.",
    photo: { file: "kayisi-first-bloom.webp", artist: "SAplants", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Prunus_armeniaca_1DS-II_7853.jpg" },
  },
  "kayısı:full_bloom": {
    text: "Çiçeklerin çoğu açık.",
    photo: { file: "kayisi-full-bloom.webp", artist: "Andrey Butko", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Plants_in_Donetsk_22.JPG" },
  },
  "kayısı:in_shuck": {
    text: "Taç yapraklar döküldü; küçük meyve kuruyan çanağın içinde duruyor.",
    photo: null,
  },
  "kayısı:green_fruit": {
    text: "Çanak döküldü, yeşil meyve açıkta büyüyor. Dona en hassas evre.",
    photo: { file: "kayisi-green-fruit.webp", artist: "PROPOLI87", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Albicocca_in_aprile_-_ancora_acerba.jpg" },
  },
  "kiraz:bud_swell": {
    text: "Tomurcuk yuvarlaklaştı ve parladı, pullar hâlâ kapalı.",
    photo: { file: "kiraz-bud-swell.webp", artist: "Oriols", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Cirerer_a_punt_de_florir.jpg" },
  },
  "kiraz:side_green": {
    text: "Tomurcuğun yan yüzünde, pulların arasında yeşil çizgi görünüyor; uç hâlâ kahverengi.",
    photo: null,
  },
  "kiraz:green_tip": {
    text: "Pullar açıldı, tomurcuğun ucu belirgin yeşil.",
    photo: { file: "kiraz-green-tip.webp", artist: "Silverije", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Pupanje_tre%C5%A1nje_-_gran%C4%8Dica.jpg" },
  },
  "kiraz:tight_cluster": {
    text: "Tek tek çiçek tomurcukları seçiliyor ama birbirine yapışık.",
    photo: { file: "kiraz-tight-cluster.webp", artist: "AnRo0002", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:20140318Prunus_avium4.jpg" },
  },
  "kiraz:open_cluster": {
    text: "Çiçek tomurcukları birbirinden ayrıldı, sapları uzamaya başladı.",
    photo: { file: "kiraz-open-cluster.webp", artist: "AnRo0002", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:20140318Prunus_avium6.jpg" },
  },
  "kiraz:first_white": {
    text: "Tomurcukların ucunda beyaz taç yaprak görünüyor, çiçek kapalı.",
    photo: { file: "kiraz-first-white.webp", artist: "Thomas Schilling", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:P1020272_buds.jpg" },
  },
  "kiraz:bloom": {
    text: "Çiçekler açık. Çiçek sonrası için de aynı sınır geçerli.",
    photo: { file: "kiraz-bloom.webp", artist: "Epp", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Leningradi_musta_%C3%B5is.jpg" },
  },
  "elma:silver_tip": {
    text: "Pullar aralandı, uçta gümüş rengi tüylü doku görünüyor.",
    photo: { file: "elma-silver-tip.webp", artist: "Dietmar Rabich", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Apfel_-D%C3%BClmener_Rose-_--_2014_--_1.jpg" },
  },
  "elma:green_tip": {
    text: "Tomurcuk şişti ve açıldı, uçta yeşil doku görünüyor.",
    photo: { file: "elma-green-tip.webp", artist: "AnRo0002", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:20140228Malus_domestica1.jpg" },
  },
  "elma:half_inch_green": {
    text: "Yeşil yaprak uçları yaklaşık 1 cm çıktı.",
    photo: { file: "elma-half-inch-green.webp", artist: "Norbert Nagel", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Malus_domestica_bud.jpg" },
  },
  "elma:tight_cluster": {
    text: "Yapraklar açılıyor, ortada sıkışık çiçek tomurcukları görünüyor.",
    photo: { file: "elma-tight-cluster.webp", artist: "AnRo0002", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:20140317Apfel_Hockenheim1.jpg" },
  },
  "elma:first_pink": {
    text: "Tomurcuklar ayrıldı, uçlarında pembe taç yaprak görünüyor.",
    photo: { file: "elma-first-pink.webp", artist: "AnRo0002", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:20150420Malus_domestica2.jpg" },
  },
  "elma:pink_to_post_bloom": {
    text: "Tomurcuklar tümüyle pembe veya çiçekler açık. Çiçek sonrası için de aynı sınır geçerli.",
    photo: { file: "elma-pink-to-post-bloom.webp", artist: "Kor!An (Корзун Андрей)", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Apple_blossom_(Malus_domestica)_08.JPG" },
  },
};
