import test from 'node:test';
import assert from 'node:assert/strict';
import { longTerm, recentMonths } from './climate.ts';

function make(from, to, tweak = () => ({})) {
  const out = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const mean = 12 - 13 * Math.cos(((Number(date.slice(5, 7)) - 1) / 12) * 2 * Math.PI);
    out.push({ date, mean, min: mean - 4, max: mean + 6, rain: 1, ...tweak(date) });
  }
  return out;
}
test('ortalama, rekor yılları ve don tarihi', () => {
  const l = longTerm(make('1991-01-01', '2025-12-31', (d) => d === '2006-01-23' ? { min: -21.4 } : d.startsWith('2008-') ? { rain: 0.5 } : d.startsWith('2018-05') ? { rain: 5 } : d === '2004-05-09' ? { min: -1 } : {}), { normalFrom: 1991, normalTo: 2020, elevationAdjusted: false });
  assert.deepEqual(l.coldest, { value: -21.4, date: '2006-01-23' });
  assert.equal(l.driestYear.year, 2008);
  assert.equal(l.wettestYear.year, 2018);
  assert.equal(l.recordPeriod, '1991–2025');
  assert.equal(l.monthlyRainMm[10], 30);
  assert.equal(l.lastFrost.latest, '05-09');
  assert.ok(l.frostFreeDays > 150);
});
test('don olmayan yerde tarih uydurulmaz, kısa veriyle ortalama verilmez', () => {
  assert.equal(longTerm(make('1991-01-01', '2020-12-31', () => ({ min: 5 })), { normalFrom: 1991, normalTo: 2020, elevationAdjusted: false }).lastFrost, null);
  assert.equal(longTerm(make('2010-01-01', '2020-12-31'), { normalFrom: 1991, normalTo: 2020, elevationAdjusted: false }), null);
});
test('son 12 ay, bitmemiş ay işaretli', () => {
  const m = recentMonths(make('2026-01-01', '2026-12-20'));
  assert.equal(m.length, 12);
  assert.deepEqual([m[10].rainMm, m[10].complete, m[11].complete, m[11].until], [30, true, false, '2026-12-20']);
  assert.equal(recentMonths(make('2026-11-01', '2026-11-30', (d) => (d > '2026-11-25' ? { rain: null, mean: null } : {})))[0].complete, false);
});
