import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cropRiskItems, cropRiskTopic } from './cropRiskView.ts';
import { evaluateCropRisk, riskCropOf, riskSeries } from './cropRisk.ts';

// Elazığ ve İzmir 2024 günlük havası ile orijinal iAgro PDM 3.0 (Python) çıktısı.
const fixture = JSON.parse(readFileSync(new URL('./iagro2024.fixture.json', import.meta.url), 'utf8'));
const letter = { high: 'h', moderate: 'm', low: 'l', out: 'o' };
const daysOf = (f) => f.tmax.map((tmax, i) => ({
  date: new Date(Date.parse(`${f.start}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10), tmax, tmin: f.tmin[i], rh: f.rh[i], rain: f.rain[i],
}));

for (const [place, f] of Object.entries(fixture)) for (const [key, want] of Object.entries(f.models)) {
  test(`${place} ${key}: orijinal modelle gün gün aynı`, () => {
    riskSeries(daysOf(f), ...key.split(':')).forEach((d, i) => {
      assert.ok(Math.abs(d.score - want.score[i]) <= 0.11, `${d.date} ${d.score} ≠ ${want.score[i]}`);
      assert.equal(letter[d.cls], want.cls[i], `${d.date} ${d.score}`);
    });
  });
}

const elazig = daysOf(fixture.elazig), izmir = daysOf(fixture.izmir);
const at = (days, crop, today, bloom = null) => evaluateCropRisk(crop, days.filter((d) => d.date <= new Date(Date.parse(`${today}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10)), today, bloom);
const state = (r, id) => r.states.find((s) => s.id === id);

test('monilya yalnız çiçekte, dip kurdu yalnız sezon başında', () => {
  const bloom = { earliest: '2024-04-01', latest: '2024-04-08' };
  assert.ok(state(at(elazig, 'almond', '2024-04-08', bloom), 'monilia').days.length > 0);
  assert.equal(state(at(elazig, 'almond', '2024-05-22', bloom), 'monilia').days.length, 0);
  assert.equal(state(at(elazig, 'almond', '2024-06-15'), 'capnodis').start, '2024-06-04');
  const name = (d) => d;
  assert.ok(cropRiskItems(at(elazig, 'almond', '2024-06-10'), '2024-06-10', name).some((i) => i.id === 'resultcapnodis-risk'));
  assert.ok(!cropRiskItems(at(elazig, 'almond', '2024-07-10'), '2024-07-10', name).some((i) => i.id === 'resultcapnodis-risk'));
});

test('kışın sessiz; her gün uygun olan dönemde Pusula tekrar etmez', () => {
  const name = (d) => d;
  for (const crop of ['almond', 'grape', 'pistachio', 'cherry', 'apricot']) {
    const r = at(elazig, crop, '2024-01-10');
    assert.equal(cropRiskItems(r, '2024-01-10', name).length, 0, crop);
    assert.match(cropRiskTopic(r, '2024-01-10', name).line, /Risk yok/, crop);
  }
  let constant = 0;
  for (const d of izmir.slice(150, 200)) {
    const r = at(izmir, 'grape', d.date);
    if (!state(r, 'powdery').constant) continue;
    constant += 1;
    assert.ok(!cropRiskItems(r, d.date, name).some((i) => i.id === 'resultpowdery-risk'));
  }
  assert.ok(constant > 0);
});

test('hiçbir metin ilaç ya da doz önermez; ürün adları doğru eşlenir', () => {
  for (const crop of ['almond', 'grape', 'olive', 'pistachio', 'cherry', 'apricot']) for (const d of izmir.filter((_, i) => i % 9 === 0)) {
    for (const i of cropRiskItems(at(izmir, crop, d.date), d.date, (x) => x)) assert.ok(!/ilaçla|doz|fungisit|insektisit/i.test(i.title + i.action));
  }
  assert.deepEqual(['Antep Fıstığı', 'yer fıstığı', 'Üzüm', 'kiraz', 'Kayısı', 'Limon', 'Buğday'].map(riskCropOf), ['pistachio', null, 'grape', 'cherry', 'apricot', null, null]);
});
