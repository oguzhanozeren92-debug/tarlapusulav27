import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { almondRiskItems, almondRiskTopic } from './almondRiskView.ts';
import { almondSeries, evaluateAlmondRisk } from './almondRisk.ts';

// Elazığ 2024 günlük havası ve orijinal iAgro PDM 3.0 (Python) çıktısı.
const rows = JSON.parse(readFileSync(new URL('./elazig2024.fixture.json', import.meta.url), 'utf8'));
const days = rows.map(([date, tmax, tmin, rh, rain]) => ({ date, tmax, tmin, rh, rain }));
const letter = { high: 'h', moderate: 'm', low: 'l', out: 'o' };

for (const [key, at] of [['curl', 5], ['monilia', 7], ['capnodis', 9]]) {
  test(`${key}: orijinal modelle gün gün aynı`, () => {
    almondSeries(days, key).forEach((d, i) => {
      assert.ok(Math.abs(d.score - rows[i][at]) <= 0.11, `${d.date} ${d.score} ≠ ${rows[i][at]}`);
      assert.equal(letter[d.cls], rows[i][at + 1], d.date);
    });
  });
}

const until = (iso) => days.filter((d) => d.date <= iso);
test('monilya yalnız çiçek döneminde sayılır', () => {
  const bloom = { earliest: '2024-04-01', latest: '2024-04-08' };
  assert.ok(evaluateAlmondRisk(until('2024-04-12'), '2024-04-08', bloom).monilia.days.length > 0);
  assert.equal(evaluateAlmondRisk(until('2024-05-27'), '2024-05-22', bloom).monilia.days.length, 0);
});

test('kışın risk yok, dip kurdu yazın başlar', () => {
  const winter = evaluateAlmondRisk(until('2024-01-10'), '2024-01-05', null);
  assert.deepEqual([winter.curl.days.length, winter.curl.inSeason, winter.capnodisStart], [0, false, null]);
  assert.equal(evaluateAlmondRisk(until('2024-06-20'), '2024-06-15', null).capnodisStart, '2024-06-04');
});

test('Pusula yalnız risk varken konuşur ve ilaç önermez', () => {
  const name = (d) => d;
  const none = { curl: { days: [], inSeason: false }, monilia: { days: [], inBloom: false }, capnodisStart: null };
  assert.equal(almondRiskItems(none, '2027-01-05', name).length, 0);
  assert.match(almondRiskTopic(none, '2027-01-05', name).line, /Risk yok/);
  const spring = { curl: { days: ['2027-03-19', '2027-03-21'], inSeason: true }, monilia: { days: ['2027-03-21'], inBloom: true }, capnodisStart: null };
  const items = almondRiskItems(spring, '2027-03-20', name);
  assert.deepEqual(items.map((i) => i.id), ['resultmonilia-risk', 'resultcurl-risk']);
  assert.ok(items.every((i) => !/ilaçla|doz|fungisit/i.test(i.title + i.action)));
  const summer = { ...none, capnodisStart: '2027-06-04' };
  assert.equal(almondRiskItems(summer, '2027-06-10', name).length, 1);
  assert.equal(almondRiskItems(summer, '2027-07-10', name).length, 0);
});
