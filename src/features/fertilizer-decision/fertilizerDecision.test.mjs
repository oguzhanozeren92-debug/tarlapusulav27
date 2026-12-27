import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFertilizerDecision } from './fertilizerDecision.ts';

const base = { lat: 38.67, lon: 39.22, rain3Mm: 0, heavyRainSoon: false, ph: 7.9, phSource: 'tahmin', phosphorus: null, hasLabAnalysis: false };

test('Haziran arpa: gübre yok', () => {
  const d = buildFertilizerDecision({ ...base, crop: 'Arpa', month: 6 });
  assert.match(d.short, /Şu an gübre yok/);
  assert.match(d.text, /Başaklanmadan sonra/);
});
test('Elazığ badem aralık: sıradaki Nisan (bölge kayması)', () => {
  const d = buildFertilizerDecision({ ...base, crop: 'Badem', month: 12 });
  assert.match(d.short, /sıradaki: Nisan/);
});
test('badem ilk azotu yapraklanmada: batıda Mart, Elazığ’da Nisan; Şubatta yok', () => {
  const west = { ...base, lat: 36.9, lon: 30.7, crop: 'Badem' };
  assert.match(buildFertilizerDecision({ ...west, month: 2 }).short, /Şu an gübre yok · sıradaki: Mart/);
  assert.match(buildFertilizerDecision({ ...west, month: 3 }).short, /Yapraklanma azotu/);
  assert.match(buildFertilizerDecision({ ...base, crop: 'Badem', month: 4 }).short, /Yapraklanma azotu/);
  assert.match(buildFertilizerDecision({ ...base, crop: 'Badem', month: 5 }).short, /Meyve büyümesi/);
});
test('Mart buğday Antalya, 8 mm yağış: zamanı', () => {
  const d = buildFertilizerDecision({ ...base, lat: 36.9, lon: 30.7, crop: 'Buğday', month: 3, rain3Mm: 8 });
  assert.equal(d.tone, 'act');
  assert.match(d.text, /amonyum sülfat/);
});
test('sağanak öncesi bekle', () => {
  const d = buildFertilizerDecision({ ...base, lat: 36.9, lon: 30.7, crop: 'Buğday', month: 3, rain3Mm: 40, heavyRainSoon: true });
  assert.match(d.short, /sağanaktan sonra/);
});
test('kuru ayçiçeğinde Mayıs azotu yok, suluda var', () => {
  const f = { ...base, lat: 41.6, lon: 26.5, crop: 'Ayçiçeği', month: 5 };
  assert.match(buildFertilizerDecision({ ...f, rainfed: true }).short, /Şu an gübre yok/);
  assert.match(buildFertilizerDecision(f).short, /Ara çapa azotu/);
});
