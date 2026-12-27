import assert from 'node:assert/strict';
import test from 'node:test';
import { resultItems, topicResults } from './fieldResults.ts';
import { buildTodayBrief } from '../pusula/services/pusulaTodayBrief.ts';

const empty = { chill: null, trees: null, pollination: null, harvest: null, quality: null, zoneCount: null };
const trees = { count: 10, flowering: 0, waterStress: 0, stress: 0, fruitLevel: null, fruitMean: null };
const day = (date, o = {}) => ({ date, tmin: 3, rain: 0, workable: true, ...o });
const name = (iso) => iso;

test('veri yoksa sonuç uydurulmaz', () => {
  assert.deepEqual(topicResults(empty), {});
  assert.deepEqual(resultItems(empty, [], new Date('2026-12-27T10:00:00'), name), []);
});

test('kış soğuğu net sayıyla yazılır, gereken bilinmiyorsa kalan söylenmez', () => {
  assert.equal(topicResults({ ...empty, chill: { hours: 412, required: 500 } }).chill, '412 saat birikti, 88 saat kaldı');
  assert.equal(topicResults({ ...empty, chill: { hours: 412, required: null } }).chill, '412 saat soğuk birikti');
  const [item] = resultItems({ ...empty, chill: { hours: 520, required: 500 } }, [], new Date('2027-01-20T10:00:00'), name);
  assert.match(item.title, /tamamlandı/);
  assert.match(item.action, /don tahminini/);
  assert.equal(resultItems({ ...empty, chill: { hours: 520, required: 500 } }, [], new Date('2027-07-20T10:00:00'), name).length, 0);
});

test('çiçek kaydı don tahminiyle birleşir', () => {
  const facts = { ...empty, trees: { ...trees, flowering: 4 }, pollination: { mode: 'insect', today: 'good', from: '11:00', to: '15:00', limiting: null } };
  const now = new Date('2027-03-10T10:00:00');
  assert.equal(resultItems(facts, [day('2027-03-12', { tmin: -2.4 })], now, name)[0].tone, 'danger');
  assert.match(resultItems(facts, [day('2027-03-12')], now, name)[0].action, /Arıların/);
});

test('kış dinlenmesinde hasat yalnız başlıkta görünür, Pusula uyarısı olmaz', () => {
  const facts = { ...empty, harvest: { status: 'early', days: 231, label: 'Ağustos ortası – Eylül ortası 2027', dormant: true } };
  assert.equal(topicResults(facts).harvest, 'Yaklaşık 8 ay var · Ağustos ortası – Eylül ortası 2027');
  assert.equal(resultItems(facts, [], new Date('2026-12-27T10:00:00'), name).length, 0);
});

test('yaklaşan hasat uygun günlere bağlanır', () => {
  const facts = { ...empty, harvest: { status: 'window', days: 9, label: null, dormant: false }, trees: { ...trees, fruitLevel: 'high' } };
  const [item] = resultItems(facts, [day('2027-08-20', { workable: false }), day('2027-08-21')], new Date('2027-08-20T10:00:00'), name);
  assert.match(item.title, /9 gün kaldı\. Yük yüksek/);
  assert.equal(item.when, 'Uygun günler: 2027-08-21');
});

test('Pusula özetinde bahçe sonucu dört maddenin içinde kalır ve don tekrar edilmez', () => {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: `2027-03-${10 + i}`, tmin: i === 2 ? -3 : 4, tmax: 15, rain: 0, windMax: 8, gustMax: 15 }));
  const facts = { ...empty, trees: { ...trees, flowering: 3 } };
  const brief = buildTodayBrief({ today: new Date('2027-03-10T09:00:00'), crop: 'Badem', days, facts });
  assert.ok(brief.items.some((i) => i.id === 'resultbloom-frost'));
  assert.ok(!brief.items.some((i) => i.source === 'frost'));
  assert.ok(brief.items.filter((i) => i.source !== 'nitrogen').length <= 4);
});
