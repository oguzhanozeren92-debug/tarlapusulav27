import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPeriodBrief } from './pusulaPdfPeriodBrief.ts';

const rows = [
  { date: '2026-12-07', tempMin: -0.6, tempMax: 3.4, precipitation: 6.4, et0: 0.89 },
  { date: '2026-12-08', tempMin: -2.4, tempMax: 1, precipitation: 0, et0: 1.64 },
  { date: '2026-12-09', tempMin: -4.1, tempMax: -0.7, precipitation: 0, et0: 1.06 },
  { date: '2026-12-10', tempMin: -3.3, tempMax: 0.8, precipitation: 0.5, et0: 0.84 },
  { date: '2026-12-11', tempMin: -0.7, tempMax: 1.8, precipitation: 10.1, et0: 0.33 },
];

test('kış badem: don, su dengesi, takvim, soğuklama ve ıslak toprak birlikte gelir', () => {
  const b = buildPeriodBrief({
    crop: 'Badem', start: '2026-12-07', end: '2026-12-11', weatherRows: rows,
    kcSnapshots: [{ kc: 0.4, stage_label: 'Kış Dinlenmesi', snapshot_date: '2026-12-11' }],
    layers: [
      { layer: 'orchard-chill-evidence', observedAt: '2026-12-11', metrics: { classicHours: 381, chillPortions: 29.7 } },
      { layer: 'field-workability', observedAt: '2026-12-11', metrics: { status: 'wait', ratioToFieldCapacity: 1.43, rainLast72hMm: 16.5 } },
    ],
  });
  assert.equal(b.frostNights, 5);
  assert.equal(b.coldest.value, -4.1);
  assert.equal(b.totalRain, 17);
  assert.ok(b.etc > 0 && b.balance > 0);
  assert.ok(b.periodEntries.length > 0);
  assert.ok(b.risks.some((r) => r.label === 'Toprak işlenebilirliği'));
  assert.ok(b.risks.some((r) => r.label === 'Kış soğuklaması'));
  assert.match(b.verdict, /dondan zarar beklenmez/);
  assert.match(b.headlineAction, /ıslak/);
  assert.ok(!/kesinleştirilemez|kanıt yok/i.test(b.summary + b.verdict + b.actions.join(' ')));
});

test('çiçeklenmede eşik altı don uyarı verir', () => {
  const b = buildPeriodBrief({ crop: 'Kayısı', start: '2026-03-01', end: '2026-03-03',
    weatherRows: [{ date: '2026-03-02', tempMin: -2.5, tempMax: 9, precipitation: 0, et0: 1.2 }] });
  assert.equal(b.risks[0].tone, 'danger');
  assert.match(b.headlineAction, /Don sonrası/);
});

test('veri yoksa çökmez', () => {
  const b = buildPeriodBrief({ crop: null, start: '2026-01-01', end: '2026-01-07', weatherRows: [] });
  assert.equal(b.observedDays, 0);
  assert.equal(b.actions.length, 3);
});
