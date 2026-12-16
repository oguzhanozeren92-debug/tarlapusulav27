import test from 'node:test';
import assert from 'node:assert/strict';
import { applyColdPool, assessNight, bloomRange, coldestNight, possiblePhases } from './frostInsight.ts';

const badem = [
  { stage_label: 'Uyku (kış)', kill10_c: -6.7, kill90_c: null, phase: 'pre' },
  { stage_label: 'Yeşil uç', kill10_c: -3.9, kill90_c: null, phase: 'pre' },
  { stage_label: 'Tam çiçek', kill10_c: -2.2, kill90_c: null, phase: 'bloom' },
  { stage_label: 'Küçük meyve', kill10_c: -1.1, kill90_c: null, phase: 'post' },
];
const bloom = { status: 'forecast', crop_key: 'badem', bloom: { earliest: '2027-04-05', latest: '2027-04-15' } };

test('tahmin aralığı hata payıyla genişler, gözlem genişlemez', () => {
  assert.deepEqual(bloomRange(bloom), { earliest: '2027-03-22', latest: '2027-04-29', observed: false });
  const seen = { status: 'observed', crop_key: 'badem', bloom: { earliest: '2027-03-28', latest: '2027-03-28' } };
  assert.deepEqual(bloomRange(seen), { earliest: '2027-03-28', latest: '2027-03-28', observed: true });
  assert.equal(bloomRange({ status: 'chill_only', bloom: null }), null);
});

test('kışın çiçek sınırı uygulanmaz, belirsiz dönemde en hassas evre seçilir', () => {
  const range = bloomRange(bloom);
  assert.equal(assessNight(-12, '2026-12-18', badem, range).level, 'dormant');
  const v = assessNight(-1.5, '2027-04-08', badem, range);
  assert.equal(v.criticalC, -1.1);
  assert.equal(v.level, 'loss');
  assert.deepEqual(possiblePhases('2027-02-20', range), ['pre']);
  assert.equal(assessNight(-3, '2027-02-20', badem, range).level, 'near');
});

test('tahmin yoksa şubat–mayıs tüm evreler hesaba katılır', () => {
  assert.equal(assessNight(-1.2, '2027-03-10', badem, null).level, 'loss');
  assert.equal(assessNight(-1.2, '2026-12-16', badem, null).level, 'dormant');
});

test('çukur tarla düzeltmesi yalnız açık ve sakin gecede soğutur, asla ısıtmaz', () => {
  const h = [
    { tempC: 1, windKmh: 3, cloudPct: 10, isDay: false },
    { tempC: 1, windKmh: 30, cloudPct: 10, isDay: false },
    { tempC: 1, windKmh: 3, cloudPct: 10, isDay: true },
  ];
  assert.deepEqual(applyColdPool(h, -2).map((x) => x.tempC), [-1, 1, 1]);
  assert.deepEqual(applyColdPool(h, 1).map((x) => x.tempC), [1, 1, 1]);
  assert.equal(coldestNight([{ date: '2027-03-01', temperature_min_c: -1, terrain_adjusted_min_c: 0 }]).fieldC, -1);
});
