import test from 'node:test';
import assert from 'node:assert/strict';
import { cropSupportRates, supportCropId, supportAmount } from './supportRates.ts';

const total = (year, id) => { const c = cropSupportRates(year).find((r) => r.id === id); return c.baseRatePerDekar + c.plannedRatePerDekar; };

test('temel + planlı toplamları Bakanlığın açıkladığı tutarlarla aynı', () => {
  const official = { wheat: [954, 1149], corn: [954, 1149], sunflower: [1101, 1326], chickpea: [734, 1326], lentil: [734, 1326], cotton: [1652, 1989], potato: [734, 884], safflower: [734, 884] };
  for (const [id, [y26, y27]] of Object.entries(official)) {
    assert.ok(Math.abs(total(2026, id) - y26) <= 1, `${id} 2026`);
    assert.ok(Math.abs(total(2027, id) - y27) <= 1, `${id} 2027`);
  }
  assert.equal(total(2025, 'wheat'), 634.4);
  assert.equal(total(2025, 'corn'), 488);
});

test('sertifikalı tohum yıllara göre değişir', () => {
  const seed = (year, id) => cropSupportRates(year).find((r) => r.id === id).certifiedSeedRatePerDekar;
  assert.equal(seed(2025, 'wheat'), 122);
  assert.equal(seed(2027, 'chickpea'), 442);
  assert.equal(seed(2027, 'lentil'), 353.6);
  assert.equal(seed(2026, 'cotton'), 0);
});

test('su kısıtında mısır ve patates 2026’dan itibaren dışarıda', () => {
  const corn = (year) => cropSupportRates(year).find((r) => r.id === 'corn').waterScarcityExclusion;
  assert.equal(corn(2025), false);
  assert.equal(corn(2026), true);
});

test('tarla ürün adı doğru desteğe eşlenir', () => {
  assert.equal(supportCropId('ceviz'), 'orchard');
  assert.equal(supportCropId('antep fistigi'), 'orchard');
  assert.equal(supportCropId('yer fistigi'), 'other');
  assert.equal(supportCropId('makarnalik bugday'), 'wheat');
  assert.equal(supportCropId('silajlik misir'), 'other');
  assert.equal(supportCropId('aycicegi'), 'sunflower');
  assert.equal(supportCropId('domates'), 'other');
  assert.equal(supportCropId(''), 'other');
  assert.equal(supportAmount(2027, 1), 442);
});
