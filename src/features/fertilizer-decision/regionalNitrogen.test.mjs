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
  for (const c of ['Badem', 'Ceviz', 'Buğday', 'Üzüm', 'Antep Fıstığı', 'Kayısı', 'Arpa', 'Mısır', 'Pamuk', 'Ayçiçeği', 'Şeker Pancarı', 'Patates', 'Elma', 'Nektarin', 'Domates', 'Zeytin']) {
    const steps = nitrogenSchedule(c, 38.67, 39.22);
    assert.ok(steps.length >= 2 && steps.every((x) => x.share && x.label), c);
  }
});
test('yeni ürünler: Elazığ ve örnek bölgeler', () => {
  const n = (crop, city, irrigation = 'irrigated', o = {}) => run({ crop, city, irrigation, ...o }).headline;
  assert.match(n('Arpa', 'Elazığ', 'rainfed'), /~7 kg/); assert.match(n('Mısır', 'Elazığ'), /~14 kg/);
  assert.match(n('Pamuk', 'Şanlıurfa'), /~14 kg/); assert.match(n('Çukurova Pamuğu', 'Adana'), /~16 kg/);
  assert.match(n('Ayçiçeği', 'Edirne', 'rainfed'), /~8 kg/); assert.match(n('Şeker Pancarı', 'Elazığ'), /~14 kg/);
  assert.match(n('Patates', 'Niğde'), /~15 kg/); assert.match(n('Elma', 'Elazığ'), /~10 kg/);
  assert.match(n('Domates', 'Antalya'), /~17 kg/); assert.match(n('Zeytin', 'Gaziantep', 'rainfed'), /~8 kg/);
});
test('tabloda yoksa rakam verilmez', () => {
  for (const o of [{ crop: 'Domates' }, { crop: 'Zeytin', city: 'Aydın' }, { crop: 'Elma', irrigation: 'rainfed' }, { crop: 'Kiraz', city: 'Edirne', irrigation: 'irrigated' },
    { crop: 'Pamuk', irrigation: 'rainfed' }, { crop: 'Elma', irrigation: 'irrigated', plantingYear: 2024 }]) {
    const r = run(o); assert.equal(r.headline, null, JSON.stringify(o)); assert.equal(r.brief, null); assert.ok(r.view.message);
  }
});
test('benzer adlı ürünler karışmaz', () => {
  for (const c of ['Yer Elması', 'Tatlı Patates', 'Şeker Mısırı', 'Pancar', 'Bal Kabağı', 'Karabuğday', 'Arpacık Soğan', 'Frenk Üzümü', 'Nohut', 'Mercimek']) {
    assert.equal(regionalCropOf(c), null, c); assert.equal(nitrogenSchedule(c, null, null).length, 0, c);
  }
});
test('2. ürün mısır ayrı sütun; yalnız 2. ürün varsa logoda çıkmaz', () => {
  assert.deepEqual(run({ crop: 'Mısır', city: 'İzmir', irrigation: 'irrigated' }).view.table.columns, ['Sulu', '2. ürün']);
  const r = run({ crop: 'Mısır', city: 'Şanlıurfa', irrigation: 'irrigated' });
  assert.match(r.headline, /2\. üründe ~16/); assert.equal(r.brief, null);
});
test('kuru ayçiçeği tek seferde, ekimle', () => {
  const s = nitrogenSchedule('Ayçiçeği', 41.6, 26.5, true);
  assert.equal(s.length, 1); assert.equal(s[0].share, 'Tamamı');
  assert.match(run({ crop: 'Ayçiçeği', city: 'Edirne' }).view.tips[0], /tamamını ekimle/);
});
test('yaz ürünlerinde sezon Eylülde değişir', () => {
  assert.match(run({ crop: 'Pamuk', irrigation: 'irrigated', month: 7 }).headline, /^2026/);
  assert.match(run({ crop: 'Pamuk', irrigation: 'irrigated', month: 10 }).headline, /^2027/);
});
