import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegionalNitrogen, regionalCropOf, regionOfCity } from './regionalNitrogen.ts';
import { nitrogenSchedule } from './fertilizerDecision.ts';
import { buildNitrogenBrief } from './nitrogenBrief.ts';

const base = { crop: 'Buğday', city: 'Elazığ', year: 2026, month: 12, plantingYear: 2010, bearing: true, irrigation: 'rainfed', organicMatter: null, area: 20, pistachioYield: null };
const run = (o) => buildRegionalNitrogen({ ...base, ...o });

test('ürün ayrımı', () => {
  assert.equal(regionalCropOf('Karabuğday'), null); assert.equal(regionalCropOf('Frenk Üzümü'), null);
  assert.equal(regionalCropOf('Yer Fıstığı'), null); assert.equal(regionalCropOf('Antep Fıstığı'), 'antep');
});
test('iller bölgelere bağlı; Göller illeri tahmin edilmez', () => {
  assert.equal(regionOfCity('ELAZIĞ'), 'dogu'); assert.equal(regionOfCity('İstanbul'), 'marmara'); assert.equal(regionOfCity('Iğdır'), 'dogu');
  assert.equal(regionOfCity('Şanlıurfa'), 'guneydogu'); assert.equal(regionOfCity('Isparta'), null);
  assert.equal(run({ city: 'Burdur' }).headline, null);
});
test('buğday: Elazığ kuru 8, sulu 11; analizle sütun değişir; durum bilinmiyorsa ikisi', () => {
  assert.match(run({}).headline, /2027: dekara ~8 kg azot \(~17 kg üre\)/);
  assert.match(run({ irrigation: 'irrigated' }).headline, /~11 kg/);
  assert.match(run({ organicMatter: 2.4 }).headline, /~6 kg/); assert.equal(run({ organicMatter: 2.4 }).assumption, null);
  assert.match(run({ irrigation: null }).headline, /kuruda ~8, suluda ~11/);
});
test('üzüm: tablo, genç bağda rakam yok, yıl yoksa da çalışır', () => {
  assert.match(run({ crop: 'Üzüm', city: 'Manisa', irrigation: 'irrigated', plantingYear: null }).headline, /~13 kg/);
  assert.equal(run({ crop: 'Üzüm', plantingYear: 2025 }).headline, null);
});
test('Antep fıstığı: kuru tablo, sulu verime göre', () => {
  assert.match(run({ crop: 'Antep Fıstığı', city: 'Gaziantep' }).headline, /~8 kg/);
  assert.equal(run({ crop: 'Antep Fıstığı', irrigation: 'irrigated' }).ask, 'pistachio-yield');
  assert.match(run({ crop: 'Antep Fıstığı', irrigation: 'irrigated', pistachioYield: 200 }).headline, /damlada ~8 kg/);
  assert.equal(run({ crop: 'Antep Fıstığı', plantingYear: 2022 }).headline, null);
});
test('kayısı: yaş başına 100–150 g amonyum sülfat', () => {
  const r = run({ crop: 'Kayısı', plantingYear: 2017 });
  assert.match(r.headline, /1–1,5 kg amonyum sülfat/); assert.deepEqual(r.view.table.rows[1].values, ['210 g', '315 g']);
  assert.equal(run({ crop: 'Kayısı', plantingYear: 2026 }).headline, null);
});
test('logoda yalnız azot döneminde', () => {
  const b = (crop, date, o = {}) => buildNitrogenBrief({ crop, today: new Date(`${date}T09:00:00`), lat: 38.67, lon: 39.22, plantingYear: 2010, bearing: true, almondYield: null, walnutYield: null, city: 'Elazığ', irrigation: 'rainfed', ...o });
  assert.match(b('Buğday', '2027-03-10').title, /Buğday azot zamanı: yıllık toplam ~8 kg\/da/);
  assert.match(b('Kayısı', '2027-03-01').title, /Kayısı azot zamanı/);
  assert.match(b('Üzüm', '2027-04-10').title, /Bağ azot zamanı/);
  assert.match(b('Antep Fıstığı', '2027-01-10').title, /Antep fıstığı azot zamanı/);
  for (const c of ['Buğday', 'Kayısı', 'Üzüm', 'Antep Fıstığı']) assert.equal(b(c, '2026-12-27'), null, c);
});
test('tablo: üre ve tüm tarla', () => {
  const t = run({ irrigation: null }).view.table;
  assert.deepEqual(t.columns, ['Kuru', 'Sulu']);
  assert.deepEqual(t.rows.map((r) => r.values), [['8', '11'], ['17', '24'], ['38', '52'], ['350 kg', '480 kg']]);
});
test('her azot döneminin payı ve ayı şeritte var', () => {
  for (const c of ['Badem', 'Ceviz', 'Buğday', 'Üzüm', 'Antep Fıstığı', 'Kayısı']) {
    const steps = nitrogenSchedule(c, 38.67, 39.22);
    assert.ok(steps.length >= 2 && steps.every((x) => x.share && x.label), c);
  }
});
