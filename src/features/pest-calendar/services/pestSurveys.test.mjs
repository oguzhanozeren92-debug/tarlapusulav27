import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PEST_SURVEYS, isOldSurvey, nearbySurveys, surveyYears } from '../data/pestSurveys.ts';

test('kayıtlar: konum, kaynak, tekil kimlik; ilaç ya da doz yok', () => {
  const ids = new Set();
  for (const s of PEST_SURVEYS) {
    assert.ok(!ids.has(s.id), s.id); ids.add(s.id);
    assert.ok(s.sites.length && s.sites.every((p) => p && p[0] > 35.8 && p[0] < 42.2 && p[1] > 25.6 && p[1] < 45), s.id);
    assert.ok(/^https:/.test(s.url) && s.kaynak && s.bulgular.length, s.id);
    if (s.yillar) assert.ok(s.yillar[0] <= s.yillar[1] && s.yillar[0] >= 1980 && s.yillar[1] <= 2026, s.id);
    assert.ok(!/(\bml\b|g\/da|ml\/da|etken madde)/i.test(JSON.stringify(s)), s.id);
  }
});

test('yakından uzağa sıralar, ürünü karıştırmaz', () => {
  const badem = nearbySurveys('Badem', 38.6, 39.3);
  assert.equal(badem.uzak, false);
  assert.ok(badem.liste[0].yer.includes('Elazığ'));
  assert.ok(badem.liste.every((s, i, a) => s.km <= 250 && (!i || a[i - 1].km <= s.km)));
  assert.ok(nearbySurveys('Arpa', 38.4, 34).liste.every((s) => s.urunler.includes('Arpa')));
  assert.ok(nearbySurveys('Makarnalık Buğday', 38.4, 34).liste.length > 0);
  assert.equal(nearbySurveys('Çöven', 38, 39).liste.length, 0);
  assert.equal(nearbySurveys('Badem', null, null).liste.length, 0);
});

test('yakında yoksa tek uzak tarama; yıl yoksa söyler', () => {
  const far = nearbySurveys('Kayısı', 40.0, 32.8);
  assert.equal(far.uzak, true); assert.equal(far.liste.length, 1);
  assert.equal(surveyYears({}), 'tarama yılı doğrulanamadı');
  assert.equal(isOldSurvey({ yillar: [1992, 1993] }, 2026), true);
  assert.equal(isOldSurvey({ yillar: [2018, 2019] }, 2026), false);
});

test('benzer adlı ürünler karışmaz', () => {
  for (const c of ['Yer Elması', 'Enginar', 'Biberiye', 'Kuş Üzümü', 'Tatlı Patates', 'Pancar', 'Pekan Cevizi']) assert.equal(nearbySurveys(c, 38.7, 39.2).liste.length, 0, c);
  assert.ok(nearbySurveys('Çukurova Pamuğu', 37, 35.3).liste.length > 0);
  assert.ok(nearbySurveys('Şeker Mısırı', 37, 35.3).liste.length > 0);
  assert.equal(surveyYears({ kaynak: 'Altınok 2012, Derim 29' }), 'yayın 2012, tarama yılı doğrulanamadı');
  assert.equal(surveyYears({ kaynak: 'DergiPark 201266' }), 'tarama yılı doğrulanamadı');
});
