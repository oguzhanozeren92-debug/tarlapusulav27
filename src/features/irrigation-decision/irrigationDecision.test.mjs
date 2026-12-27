import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIrrigationDecision } from './irrigationDecision.ts';

const days = (et0, rain = 0) => Array.from({ length: 6 }, (_, i) => ({ date: `2027-07-0${i + 1}`, et0, rain }));
const base = { perennial: true, inSeason: true, kc: 0.9, texture: 'Tınlı', lastIrrigationDaysAgo: 12, efficiency: 0.88, dormant: false };

test('kuru kök bölgesi: sula', () => {
  const d = buildIrrigationDecision({ ...base, thetaRoot: 0.18, next: days(6) });
  assert.equal(d.tone, 'act');
  assert.match(d.short, /^Sula/);
});
test('nemli toprak: gerek yok', () => {
  const d = buildIrrigationDecision({ ...base, thetaRoot: 0.27, next: days(2) });
  assert.equal(d.tone, 'ok');
});
test('kuru ama yağış geliyor: bekle', () => {
  const d = buildIrrigationDecision({ ...base, thetaRoot: 0.18, next: days(4, 8) });
  assert.match(d.short, /yağış bekleniyor/);
});
test('kış dinlenmesi', () => {
  const d = buildIrrigationDecision({ ...base, thetaRoot: 0.3, next: days(0.8), dormant: true });
  assert.match(d.short, /Kış dinlenmesi/);
});
test('ekran sayıları: sulama gerekince miktar ve gün, gerekmeyince yok', () => {
  const act = buildIrrigationDecision({ ...base, thetaRoot: 0.18, next: days(6) }).visual;
  assert.equal(act.dueInDays, 0); assert.equal(act.limitPct, 50); assert.equal(act.days.length, 5);
  assert.equal(act.amountIsNet, false); assert.equal(act.amountMm, Math.round(100 / 0.88));
  const ok = buildIrrigationDecision({ ...base, thetaRoot: 0.27, next: days(2) }).visual;
  assert.equal(ok.amountMm, null); assert.equal(ok.dueInDays, null);
  const net = buildIrrigationDecision({ ...base, efficiency: null, thetaRoot: 0.18, next: days(6) }).visual;
  assert.equal(net.amountIsNet, true); assert.equal(net.amountMm, 100);
});
