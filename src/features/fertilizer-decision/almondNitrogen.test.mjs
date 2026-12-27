import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAlmondNitrogen, toKernelYield } from './almondNitrogen.ts';

const base = { plantingYear: 2018, year: 2026, month: 4, bearing: true, yieldInput: null };
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.06, `${a} ≈ ${b}`);

test('UC örneği: 8 yaş, 150 kg/da iç = 14,7 kg ihtiyaç, 21 kg uygulama', () => {
  const r = calculateAlmondNitrogen({ ...base, yieldInput: { kgDa: 150, kind: 'ic', kernelPct: null } });
  assert.equal(r.age, 8); near(r.needKgDa, 14.7); near(r.applyKgDa, 21); near(r.ureaKgDa, 45.65); near(r.amsulKgDa, 100);
});
test('verim girilmediyse 100 kg/da varsayımı', () => {
  const r = calculateAlmondNitrogen(base);
  assert.equal(r.yieldSource, 'default'); near(r.applyKgDa, 16.14); near(r.ureaKgDa, 35.1);
});
test('kabuklu verim içe çevrilir, oran yoksa kabul edilmez', () => {
  near(toKernelYield({ kgDa: 500, kind: 'kabuklu', kernelPct: 30 }), 150);
  assert.equal(toKernelYield({ kgDa: 500, kind: 'kabuklu', kernelPct: null }), null);
  assert.equal(toKernelYield({ kgDa: 5000, kind: 'ic', kernelPct: null }), null);
});
test('yaş tablosu sınırları', () => {
  const need = (age) => calculateAlmondNitrogen({ ...base, plantingYear: 2026 - age, yieldInput: { kgDa: 0, kind: 'ic', kernelPct: null } }).needKgDa;
  assert.deepEqual([3, 4, 5, 6, 15, 16, 25].map(need), [7.3, 6.1, 5, 4.5, 4.5, 3.75, 3.75]);
});
test('genç, verimsiz ve yılı eksik bahçe', () => {
  assert.equal(calculateAlmondNitrogen({ ...base, plantingYear: 2024 }).status, 'too-young');
  assert.equal(calculateAlmondNitrogen({ ...base, plantingYear: null }).status, 'no-age');
  assert.equal(calculateAlmondNitrogen({ ...base, plantingYear: 2022 }).yieldSource, 'growth-only');
  assert.equal(calculateAlmondNitrogen({ ...base, bearing: false }).yieldSource, 'growth-only');
});
test('Temmuzdan sonra gelecek sezon hesaplanır', () => {
  const r = calculateAlmondNitrogen({ ...base, month: 12 });
  assert.equal(r.season, 2027); assert.equal(r.age, 9);
});
