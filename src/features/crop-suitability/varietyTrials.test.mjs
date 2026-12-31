import test from 'node:test';
import assert from 'node:assert/strict';
import { VARIETY_TRIALS, bloomLag, nearbyTrials } from './varietyTrials.ts';

test('en yakın deneme önce gelir, uzaktaki gösterilmez', () => {
  const elazig = [38.67, 39.22];
  assert.deepEqual(nearbyTrials('Buğday', ...elazig).map((t) => t.id), ['malatya-ekmeklik', 'diyarbakir-ekmeklik', 'diyarbakir-makarnalik']);
  assert.deepEqual(nearbyTrials('Makarnalık Buğday', ...elazig).map((t) => t.id), ['diyarbakir-makarnalik']);
  assert.equal(nearbyTrials('Nohut', ...elazig)[0].id, 'elazig-nohut');
  assert.deepEqual(nearbyTrials('Arpa', 41.67, 26.56), []);
  assert.deepEqual(nearbyTrials('Badem', ...elazig), []);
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
