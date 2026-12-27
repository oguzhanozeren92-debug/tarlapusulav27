import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWalnutNitrogen } from './walnutNitrogen.ts';
import { buildFertilizerDecision } from './fertilizerDecision.ts';

const base = { plantingYear: 2014, year: 2026, month: 4, bearing: true, yieldKgDa: null };
const near = (a, b, t = 0.06) => assert.ok(Math.abs(a - b) < t, `${a} ≈ ${b}`);
const LB_ACRE = 0.45359237 / 4.0468564; // lb/acre → kg/da

test('CDFA tablosunun dört satırıyla uyumlu', () => {
  for (const [ton, broadcast, drip] of [[1, 86, 68], [1.5, 129, 101], [2, 171, 135], [2.5, 214, 169]]) {
    const r = calculateWalnutNitrogen({ ...base, yieldKgDa: ton * 2000 * LB_ACRE });
    near(r.drip.nKgDa, drip * LB_ACRE, 0.15); near(r.broadcast.nKgDa, broadcast * LB_ACRE, 0.15);
  }
});
test('700 kg/da kabuklu', () => {
  const r = calculateWalnutNitrogen({ ...base, yieldKgDa: 700 });
  near(r.drip.nKgDa, 23.8); near(r.broadcast.nKgDa, 30.1); near(r.drip.ureaKgDa, 51.74);
});
test('verim yoksa 200 varsayılır; 6–7 yaş ve verimsiz bahçede varsayılmaz', () => {
  assert.equal(calculateWalnutNitrogen(base).yieldSource, 'default');
  assert.equal(calculateWalnutNitrogen({ ...base, plantingYear: 2019 }).status, 'needs-yield');
  assert.equal(calculateWalnutNitrogen({ ...base, bearing: false }).status, 'needs-yield');
  assert.equal(calculateWalnutNitrogen({ ...base, plantingYear: 2019, yieldKgDa: 100 }).status, 'ok');
  assert.equal(calculateWalnutNitrogen({ ...base, yieldKgDa: 5000 }).yieldSource, 'default');
});
test('genç ağaçta ağaç başına; yıl yoksa sorulur', () => {
  assert.equal(calculateWalnutNitrogen({ ...base, plantingYear: 2023 }).maxG, 710);
  assert.equal(calculateWalnutNitrogen({ ...base, plantingYear: 2026 }).minG, 60);
  assert.equal(calculateWalnutNitrogen({ ...base, plantingYear: null }).status, 'no-age');
});
test('ceviz takvimi: ilk azot Nisan, Temmuzda azot yok', () => {
  const f = { crop: 'Ceviz', lat: 38.67, lon: 39.22, rain3Mm: 0, heavyRainSoon: false, ph: null, phSource: null, phosphorus: null, hasLabAnalysis: false };
  assert.match(buildFertilizerDecision({ ...f, month: 12 }).short, /sıradaki: Nisan/);
  assert.match(buildFertilizerDecision({ ...f, month: 6 }).short, /Kalan azot/);
  assert.match(buildFertilizerDecision({ ...f, month: 7 }).text, /azot verilmez/);
  assert.ok(!buildFertilizerDecision({ ...f, month: 12 }).facts.some((x) => x.label === 'Bölge'));
});
