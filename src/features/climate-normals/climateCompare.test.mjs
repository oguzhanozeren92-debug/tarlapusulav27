import test from 'node:test';
import assert from 'node:assert/strict';
import { monthSentence, rainBuildUp, rainDiff, rankSentence, yearSoFar } from './climateCompare.ts';

const long = { monthlyC: Array(12).fill(7), monthlyRainMm: [44, 47, 55, 62, 49, 12, 2, 1, 9, 41, 46, 47], rainByYear: Object.fromEntries(Array.from({ length: 35 }, (_, i) => [1991 + i, Array(12).fill(20 + i)])) };
const nov = { month: '2026-11', meanC: 8.6, rainMm: 30, complete: true, until: '2026-11-30' };
test('ay cümlesi', () => {
  assert.equal(monthSentence(nov, long), 'Kasım normalde 46 mm yağış alır, bu yıl 30 mm aldı: normalden %35 az. Sıcaklık 8,6 °C, normalden 1,6 derece sıcak.');
  assert.equal(monthSentence({ ...nov, month: '2026-12', until: '2026-12-28', rainMm: 40, complete: false }, long), 'Aralık ayında ilk 28 günde 40 mm yağdı; ayın normali 47 mm.');
});
test('küçük normalde yüzde yazılmaz', () => {
  assert.equal(rainDiff(12, 2).text, 'normalden 10 mm fazla');
  assert.equal(rainDiff(3, 1).text, 'normale yakın');
  assert.equal(rainDiff(44, 46).tone, 'same');
});
test('sıralama yalnız ilk üçte söylenir', () => {
  assert.equal(rankSentence({ ...nov, rainMm: 5 }, long), '36 yılın en kurak kasım ayı.');
  assert.equal(rankSentence({ ...nov, rainMm: 21 }, long), '36 yılın en kurak 3. kasım ayı.');
  assert.equal(rankSentence({ ...nov, rainMm: 35 }, long), null);
});
test('toplam yalnız biten aylarla', () => {
  const r = yearSoFar(['09', '10', '11'].map((m) => ({ ...nov, month: `2026-${m}` })).concat({ ...nov, month: '2026-12', complete: false }), long);
  assert.deepEqual([r.months, r.mm, r.normal], [3, 90, 96]);
});
test('biriken yağış 1 Ekimden başlar, bitmemiş ay orantılanır', () => {
  const m = (month, rainMm, complete = true, until = `${month}-30`) => ({ month, meanC: 5, rainMm, complete, until });
  const r = rainBuildUp([m('2026-08', 0), m('2026-09', 3), m('2026-10', 22), m('2026-11', 24), m('2026-12', 20, false, '2026-12-15')], long);
  assert.equal(r.from, '2026-10');
  assert.deepEqual(r.points.map((p) => [p.label, p.normal, p.actual]), [['Eki', 41, 22], ['Kas', 87, 46], ['Ara', 110, 66]]);
  assert.equal(rainBuildUp([m('2026-08', 0), m('2026-09', 3), m('2026-10', 5, false, '2026-10-09')], long).from, '2026-08');
  assert.equal(rainBuildUp([], long), null);
});
