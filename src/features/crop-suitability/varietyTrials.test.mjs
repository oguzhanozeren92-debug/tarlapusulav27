import test from 'node:test';
import assert from 'node:assert/strict';
import { TRIAL_CROPS, trialCrop, VARIETY_TRIALS, ageWarning, bloomLag, nearbyTrials } from './varietyTrials.ts';

test('en yakın deneme önce gelir, uzaktaki gösterilmez', () => {
  const elazig = [38.67, 39.22];
  assert.deepEqual(nearbyTrials('Buğday', ...elazig).map((t) => t.id), ['malatya-ekmeklik', 'diyarbakir-ekmeklik', 'diyarbakir-makarnalik']);
  assert.deepEqual(nearbyTrials('Makarnalık Buğday', ...elazig).map((t) => t.id), ['diyarbakir-makarnalik']);
  assert.equal(nearbyTrials('Nohut', ...elazig)[0].id, 'elazig-nohut');
  assert.equal(nearbyTrials('Badem', ...elazig)[0].id, 'malatya-badem');
  assert.deepEqual(nearbyTrials('Yer Fıstığı', ...elazig), []);
  assert.deepEqual(nearbyTrials('Zeytin', ...elazig), []);
  assert.deepEqual(nearbyTrials('Arpa', null, null), []);
});
test('verimler büyükten küçüğe', () => {
  for (const t of VARIETY_TRIALS) assert.deepEqual(t.yields.map((y) => y[1]), t.yields.map((y) => y[1]).sort((a, b) => b - a), t.id);
});
test('badem çiçeği tarih değil gün farkıyla yazılır', () => {
  const items = [{ key: 'peerless', bloomMedian: '03-31' }, { key: 'nonpareil', bloomMedian: '04-01' }, { key: 'ferragnes', bloomMedian: '04-09' }];
  assert.equal(bloomLag(items, items[2]), 'Nonpareil’den yaklaşık 8 gün geç açar');
  assert.equal(bloomLag(items, items[0]), 'Nonpareil’den yaklaşık 1 gün erken açar');
  assert.equal(bloomLag(items, items[1]), 'Karşılaştırma çeşidi');
});
test('Türkiye genelinde buğday, arpa ve nohut için en az bir deneme bulunur', () => {
  const cities = { edirne: [41.68, 26.56], istanbul: [41.0, 29.0], izmir: [38.42, 27.14], mugla: [37.21, 28.36], antalya: [36.9, 30.7], adana: [37.0, 35.32], hatay: [36.2, 36.16], konya: [37.87, 32.48], ankara: [39.93, 32.86], sivas: [39.75, 37.01], samsun: [41.29, 36.33], trabzon: [41.0, 39.72], artvin: [41.18, 41.82], kars: [40.6, 43.1], van: [38.49, 43.38], hakkari: [37.57, 43.74], sanliurfa: [37.16, 38.79], elazig: [38.67, 39.22] };
  for (const crop of ['Buğday', 'Arpa', 'Nohut']) for (const [city, at] of Object.entries(cities)) assert.ok(nearbyTrials(crop, ...at).length, `${crop} ${city}`);
});
test('ağaç yaşı farkı uyarılır', () => {
  const kiraz = VARIETY_TRIALS.find((t) => t.id === 'amasya-kiraz');
  assert.match(ageWarning(kiraz, 2020, 2026), /6 yaşında, denemedekiler 17–18/);
  assert.equal(ageWarning(kiraz, 2010, 2026), null);
  assert.equal(ageWarning(kiraz, null, 2026), null);
});

test('seçicideki her ürün kendi denemelerine çözülür', () => {
  for (const c of TRIAL_CROPS) assert.equal(trialCrop(c.label), c.key, c.label);
  assert.deepEqual([...new Set(VARIETY_TRIALS.map((t) => t.crop))].sort(), TRIAL_CROPS.map((c) => c.key).sort());
});
