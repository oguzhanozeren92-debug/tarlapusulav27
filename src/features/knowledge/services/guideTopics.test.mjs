import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_TOPICS, TOPIC_ORDER, pickedCover, placeGuide } from './guideTopics.ts';
// Yayındaki 17 kart
const CARDS = [
  ['Badem tozlaşması ve Döllenmesi', 'Bitki Sağlığı', 'yetistirme', 'badem'],
  ['Doğal Düşman Salımı ile Biyolojik Mücadele: Doğru Tür, Evre ve Zamanlama', 'Biyolojik Mücadele', 'koruma', 'ugurbocegi'],
  ['Domateste Erken Yanıklık (Alternaria linariae): Belirtiler, Benzer Hastalıklar ve Yönetim', 'Hastalık', 'koruma', 'domatesyaprak'],
  ['Elma Bahçesinde Entegre Mücadele: Altı Dönemde İzleme Takvimi', 'İzleme ve Entegre Mücadele', 'koruma', 'elma'],
  ['Fındıkta Harman Teknolojisi: Soldurma, Kurutma ve Depolama Kuralları', 'Hasat Sonrası', 'hasat', 'findik'],
  ['Hububatta Soğuk ve Don Zararını Tanı', 'İklim Riski', 'iklim', 'don'],
  ['Islak Toprakta Hasat: Toprak Sıkışmasını Önlemenin Yolları', 'Toprak ve Bitki Besleme', 'toprak', 'camur'],
  ['Kiraz Çiçeklenme Dönemi Zararlı İzleme: Tırtıllar, Yaprakbiti, Thrips ve Kulağakaçanı', 'Zararlı', 'koruma', 'kirazcicek'],
  ['Kiraz Sineği: Tanıma, Takip ve Mücadele', 'Bitki Koruma', 'koruma', 'kirazsinegi'],
  ['Kirazda Sulama: Kritik Dönem ve Doğru Yöntem', 'Sulama', 'sulama', 'kiraz'],
  ['Meyve Bahçesinde Toprak Numunesi Nasıl Alınır?', 'Toprak ve Bitki Besleme', 'toprak', 'numune'],
  ['Münavebe (Ekim Nöbeti): Verimi Artıran En Etkili Zararlı Kontrol Uygulaması', 'Hastalık', 'yetistirme', 'munavebe'],
  ['Örtüaltı Sebzelerde Zararlı İzleme: Hangi Tuzak Ne İçin Kullanılır?', 'Hastalık ve Zararlılar', 'koruma', 'sera'],
  ['Sistemik Herbisitlerde Yeşil Yaprak Şartı', 'Ot Yönetimi', 'ot', 'ilaclama'],
  ['ToBRFV (Domates Kahverengi Buruşuk Meyve Virüsü): Tohum Riski, Belirtiler ve Hijyen', 'Hastalık', 'koruma', 'domates'],
  ['Toprak Analizine Dayalı Gübreleme: Tahminle Değil Sonuçla Karar Ver', 'Bitki Besleme', 'toprak', 'gubre'],
  ['Turunçgil Bahçesinde Biyolojik Mücadele: Önce İzle, Faydalıları Koru', 'Hastalık ve Zararlılar', 'koruma', 'turuncgil'],
];
test('yayındaki her kart doğru üst konuya ve kapağa gider', () => {
  for (const [title, category, topic, cover] of CARDS) {
    assert.equal(placeGuide({ title, category }).topic.id, topic, title); assert.equal(pickedCover(title), cover, title);
  }
});
test('başlıktan anlaşılmazsa kategoriye, o da yoksa Diğer’e düşer', () => {
  assert.equal(placeGuide({ title: 'Kısa not', category: 'Sulama' }).topic.id, 'sulama');
  assert.equal(placeGuide({ title: 'Kısa not', category: 'Genel Bilgi' }).topic.id, 'diger');
  assert.deepEqual([...TOPIC_ORDER].sort(), [...GUIDE_TOPICS.map((t) => t.id), 'diger'].sort());
});
