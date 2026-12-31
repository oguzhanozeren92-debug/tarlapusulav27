import test from 'node:test';
import assert from 'node:assert/strict';
import { CROPS, almondRequirements, cropFor, rankVarieties, screen, waterOf } from './suitability.ts';

// Yaklaşık uzun dönem aylık ortalamalar (yalnız sınama için).
const elazig = { monthlyC: [-1, 1, 6, 12, 17, 23, 27.5, 27, 22, 14.5, 7, 1.5], annualRainMm: 410, winterMinsC: [-13, -15, -11, -14, -12] };
const urfa = { monthlyC: [6, 7, 11, 16.5, 22.5, 28.5, 32, 31.5, 27, 20.5, 13, 7.5], annualRainMm: 450, winterMinsC: [-4, -5, -3, -6, -2] };
const antalya = { monthlyC: [10, 10.5, 13, 16.5, 21, 25.5, 28.5, 28.5, 25.5, 20.5, 15, 11.5], annualRainMm: 1060, winterMinsC: [0, -1, 1, 0, 1], winterChillCu: [300, 250, 350, 280, 320] };
const giresun = { monthlyC: [7, 7, 8.5, 11.5, 15.5, 20, 23, 23.5, 20, 16, 12, 9], annualRainMm: 1280, winterMinsC: [-2, -3, -1, -2, -1] };
const s = (key, c, water = 'irrigated', ph = 7.7) => screen(CROPS.find((x) => x.key === key), c, ph, water).score;

test('ürün adları doğru eşleşir', () => {
  assert.equal(cropFor('Narenciye').key, 'orange');
  assert.equal(cropFor('Nar').key, 'pomegranate');
  assert.equal(cropFor('Makarnalık Buğday').key, 'wheat_durum');
  assert.equal(cropFor('ANTEP FISTIĞI').key, 'pistachio');
  assert.equal(cropFor('kiraz').key, 'cherry');
  assert.equal(cropFor('Yer Fıstığı'), null);
  assert.equal(cropFor('Çörek Otu'), null);
  assert.equal(waterOf('kısmi'), 'partial');
});
test('iklim ürünleri ayırır', () => {
  assert.ok(s('almond', elazig) >= 75);
  assert.ok(s('cotton', urfa) > s('cotton', elazig) + 40);
  assert.ok(s('pistachio', urfa) >= 90);
  assert.equal(s('olive', elazig), 0);
  assert.ok(s('orange', elazig) < 35 && s('orange', antalya) >= 55);
  assert.ok(s('hazelnut', giresun, 'rainfed', 5.8) >= 75 && s('pistachio', giresun, 'rainfed') < 55);
  assert.ok(s('olive', antalya, 'rainfed') >= 55 && s('apple', antalya) < 35);
  assert.ok(s('wheat_bread', elazig, 'rainfed') >= 35 && s('cherry', elazig) >= 75);
  assert.equal(s('rice', elazig, 'rainfed'), 0);
  assert.ok(s('wheat_durum', { ...urfa, annualRainMm: 360 }, 'rainfed') >= 45 && s('grape', { ...elazig, annualRainMm: 386 }, 'rainfed') >= 35);
  assert.equal(s('apricot', { ...elazig, annualRainMm: 386 }, 'rainfed'), 0);
});
test('sulama yağış eksiğini kapatır, veri yoksa puan uydurulmaz', () => {
  assert.ok(s('maize', elazig, 'irrigated') > s('maize', elazig, 'partial'));
  assert.ok(s('maize', elazig, 'partial') > s('maize', elazig, 'rainfed'));
  assert.equal(s('almond', { monthlyC: null, annualRainMm: 400, winterMinsC: [] }), null);
});
test('geç çiçeklenen çeşit don yılında öne geçer', () => {
  const days = Array.from({ length: 60 }, (_, i) => ({ md: `x${String(i).padStart(2, '0')}`, cu: 10, gdh: 100, min: i < 32 ? -4 : 4 }));
  const r = rankVarieties('badem', [
    { variety_key: 'erken', chill_cu: 50, heat_gdh: 1500, confidence: 'low' },
    { variety_key: 'gec', chill_cu: 200, heat_gdh: 2500, confidence: 'low' },
  ], [{ start_year: 2025, days }]);
  assert.deepEqual(r.map((x) => [x.key, x.frostYears]), [['gec', 0], ['erken', 1]]);
});
test('badem listesi tescilli çeşitlerden oluşur ve ölçülen çiçek farkını korur', () => {
  const reqs = almondRequirements([{ variety_key: 'ferragnes', chill_cu: 50, heat_gdh: 1500, confidence: 'low' }, { variety_key: 'achaak', chill_cu: 20, heat_gdh: 1500, confidence: 'low' }]);
  assert.equal(reqs.some((x) => x.variety_key === 'achaak'), false);
  const days = Array.from({ length: 90 }, (_, i) => ({ md: String(i).padStart(2, '0'), cu: 10, gdh: 50, min: 5 }));
  const r = rankVarieties('badem', reqs, [{ start_year: 2025, days }]);
  const at = (k) => Number(r.find((x) => x.key === k).bloomMedian);
  assert.equal(at('ferragnes') - at('nonpareil'), 8);
  assert.equal(at('ferraduel') - at('ferragnes'), 2);
});
