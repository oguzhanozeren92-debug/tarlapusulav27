import test from 'node:test';
import assert from 'node:assert/strict';
import { findBurnWindow, planBurnPoints, burnEffectiveness, directionName } from './frostBurnPlan.ts';

// ~200 m x 200 m kare parsel (Elazığ civarı) ≈ 40 dekar
const lat = 38.67, lon = 39.22, dLat = 200 / 110540, dLon = 200 / (111320 * Math.cos(lat * Math.PI / 180));
const ring = [[lon, lat], [lon + dLon, lat], [lon + dLon, lat + dLat], [lon, lat + dLat], [lon, lat]];

test('batıdan esen rüzgârda kenar noktaları batı kenarında', () => {
  const pts = planBurnPoints({ ring, windFromDeg: 270, windKmh: 5 });
  const edge = pts.filter((p) => p.kind === 'edge');
  assert.ok(edge.length >= 9 && edge.length <= 13, `edge=${edge.length}`);
  assert.ok(edge.every((p) => p.lon < lon + dLon * 0.1), 'kenar noktaları batıda olmalı');
  const interior = pts.filter((p) => p.kind === 'interior');
  assert.ok(interior.length > 20, `interior=${interior.length}`);
  assert.equal(pts[0].n, 1);
});

test('rüzgârsız gecede çevrenin tamamı', () => {
  const pts = planBurnPoints({ ring, windFromDeg: null, windKmh: 0 }).filter((p) => p.kind === 'edge');
  assert.ok(pts.some((p) => p.lon > lon + dLon * 0.9) && pts.some((p) => p.lon < lon + dLon * 0.1));
});

test('yakma penceresi ve etkinlik', () => {
  const hours = [
    ['2027-03-02T20:00', 4, 4, 270, true === false], ['2027-03-02T23:00', 1.5, 3, 270, false],
    ['2027-03-03T01:00', 0.8, 3, 280, false], ['2027-03-03T03:00', -0.8, 2, 260, false],
    ['2027-03-03T05:00', -2.2, 2, 270, false], ['2027-03-03T07:00', -0.5, 3, 270, true],
    ['2027-03-03T08:00', 1.6, 5, 270, true], ['2027-03-03T10:00', 6, 8, 270, true],
  ].map(([time, tempC, windKmh, windFromDeg, isDay]) => ({ time, tempC, windKmh, windFromDeg, cloudPct: 10, isDay }));
  const w = findBurnWindow(hours, -1);
  assert.equal(w.startTime, '2027-03-03T01:00');
  assert.equal(w.minTime, '2027-03-03T05:00');
  assert.equal(w.endTime, '2027-03-03T08:00');
  assert.equal(directionName(w.windFromDeg), 'batı');
  assert.equal(burnEffectiveness(w, -1).level, 'good');
  assert.equal(findBurnWindow(hours.map((h) => ({ ...h, tempC: h.tempC + 5 })), -1), null);
});
