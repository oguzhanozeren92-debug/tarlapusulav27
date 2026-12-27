import test from 'node:test';
import assert from 'node:assert/strict';
import { deltaT } from './deltaT.ts';
import { buildSprayDecision, findSprayWindows } from './sprayDecision.ts';

const mk = (h, o = {}) => ({ time: `2027-04-10T${String(h).padStart(2, '0')}:00`, windKmh: 6, gustKmh: 10, rainChance: 5, rainMm: 0, tempC: 15, isDay: h >= 6 && h <= 19, ...o });

test('uygun pencere: rüzgârlı saatler dışarıda', () => {
  const hours = Array.from({ length: 24 }, (_, h) => mk(h, h >= 11 && h <= 15 ? { windKmh: 20 } : {}));
  const w = findSprayWindows(hours);
  assert.equal(w[0].from, '2027-04-10T06:00');
  assert.equal(w[0].to, '2027-04-10T11:00');
});

const pest = { id: 'x', ad: 'Yaprak delen (Çil)', tur: 'hastalik', zaman: 'Çiçek sonu', esik: '%5 lekeli yaprak' };

test('çiçekte arı uyarısı ve pencere', () => {
  const d = buildSprayDecision({ crop: 'Badem', perennial: true, stageKey: 'flowering', stageLabel: 'Çiçeklenme', bloomMonth: 2,
    calendarName: 'Badem', monthPests: [pest], lastSprayDate: null, harvestStart: '2027-08-15',
    hours: Array.from({ length: 24 }, (_, h) => mk(h)), now: new Date('2027-04-10T05:00:00') });
  assert.match(d.short, /Yaprak delen/);
  assert.match(d.text, /arı/);
});

test('yakın zamanda ilaçlandıysa tekrar gerekmiyor', () => {
  const d = buildSprayDecision({ crop: 'Badem', perennial: true, stageKey: null, stageLabel: null, bloomMonth: 2,
    calendarName: 'Badem', monthPests: [pest], lastSprayDate: '2027-04-05', harvestStart: null, hours: [], now: new Date('2027-04-10T10:00:00') });
  assert.match(d.short, /5 gün önce/);
});

test('kışın takvim boşsa', () => {
  const d = buildSprayDecision({ crop: 'Badem', perennial: true, stageKey: 'dormancy', stageLabel: 'Kış dinlenmesi', bloomMonth: 2,
    calendarName: 'Badem', monthPests: [], lastSprayDate: null, harvestStart: null, hours: [], now: new Date('2026-12-08T10:00:00') });
  assert.equal(d.short, 'Kış dinlenmesi · ilaçlama gerekmiyor');
});

test('Delta T: sıcak ve kuru saat elenir, serin ve kuru saat elenmez', () => {
  assert.ok(Math.abs(deltaT(20, 50) - 6.3) < 0.3); // yaş termometre 13,7 °C
  assert.ok(deltaT(28, 20) > 10);
  assert.ok(deltaT(12, 35) < 8);
  assert.equal(deltaT(20, null), null);
  const dry = Array.from({ length: 24 }, (_, h) => mk(h, { tempC: h >= 10 ? 28 : 18, humidity: h >= 10 ? 20 : 55 }));
  const w = findSprayWindows(dry);
  assert.equal(w.length, 1);
  assert.equal(w[0].to, '2027-04-10T10:00');
});
