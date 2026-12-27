import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ndviRgb, outerRings, ringBounds, toUtm } from './openSentinelRaster.ts';
import { trendOf } from './ndviTrend.ts';
import { closestCanonicalNdviRgb } from '../features/home-map/services/canonicalNdviRaster.ts';

test('UTM dönüşümü bilinen noktayı tutturur', () => {
  const [e, n] = toUtm(39, 0, 37); assert.ok(Math.abs(e - 500000) < 0.01 && Math.abs(n) < 0.01);
  const [e2, n2] = toUtm(39, 38, 37); assert.ok(Math.abs(e2 - 500000) < 0.01); assert.ok(Math.abs(n2 - 4205834) < 60, String(n2));
});
test('NDVI renkleri haritanın beş rengiyle birebir aynı', () => {
  for (const v of [0.1, 0.3, 0.4, 0.6, 0.8]) assert.deepEqual([...closestCanonicalNdviRgb(...ndviRgb(v))], ndviRgb(v));
});
test('Polygon, MultiPolygon ve Feature sınırı okunur', () => {
  const ring = [[1, 1], [3, 1], [3, 2], [1, 1]];
  assert.equal(outerRings({ type: 'Polygon', coordinates: [ring] }).length, 1);
  assert.equal(outerRings({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: [[ring], [ring]] } }).length, 2);
  assert.deepEqual(ringBounds([ring]), [1, 1, 3, 2]); assert.deepEqual(outerRings(null), []);
});
test('eğilim: yeterli veri yoksa yön yok', () => {
  const p = (date, average) => ({ date, average, min: null, max: null, sampleCount: null, noDataCount: null });
  assert.equal(trendOf([p('2026-12-01', 0.3)]).direction, 'unknown');
  assert.equal(trendOf([p('2026-11-01', 0.6), p('2026-11-15', 0.5), p('2026-12-01', 0.4)]).direction, 'falling');
  assert.equal(trendOf([p('2026-11-01', 0.4), p('2026-11-15', 0.4), p('2026-12-01', 0.4)]).direction, 'stable');
  assert.equal(trendOf([]).direction, 'unknown');
});
