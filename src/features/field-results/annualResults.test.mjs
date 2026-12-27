import assert from 'node:assert/strict';
import test from 'node:test';
import { annualItems, annualTopics, evaluateSowing, feedingDay } from './annualResults.ts';

const name = (iso) => iso;
const day = (date, o = {}) => ({ date, tmin: 3, rain: 0, workable: true, ...o });
const wheat = {
  kind: 'cereal', crop: 'Buğday', barley: false, stage: { key: 'tillering', label: 'Kardeşlenme', fromRecord: false },
  rain: { total: 60, normal: 100, since: '1 Ekim’den' }, recent: { wetDays: 8, mean3: 9 }, soil: { tempC: 4, minC: 4, months: [9, 10, 11, 12] },
  feed: { step: 'Üst gübre', label: 'Şubat–Mart', monthsUntil: 2 }, harvest: { label: 'Temmuz 2027', days: 186 }, frostSensitive: false, rainfed: true, next: [day('2026-12-28')],
};
const line = (f, key, now = new Date('2026-12-27T10:00:00')) => annualTopics(f, now, name).find((t) => t.key === key)?.line;

test('kışın buğday: dönem takvimden diye yazar, hastalık ve ekim erken uyarı vermez', () => {
  assert.equal(line(wheat, 'stage'), 'Kardeşlenme (takvime göre)');
  assert.equal(line(wheat, 'disease'), 'İlkbaharda izlenecek');
  assert.equal(line(wheat, 'sow'), undefined);
  assert.equal(line(wheat, 'feed'), 'Şubat–Mart, yaklaşık 2 ay var');
  const ids = annualItems(wheat, wheat.next, new Date('2026-12-27T10:00:00'), name).map((i) => i.id);
  assert.deepEqual(ids, ['resultrain-dry']);
});

test('don eşiği döneme göre değişir', () => {
  const now = new Date('2027-04-10T10:00:00');
  const cold = [day('2027-04-12', { tmin: -5 })];
  assert.ok(!annualItems({ ...wheat, recent: null }, cold, now, name).some((i) => i.id.startsWith('resultfreeze')));
  const item = annualItems({ ...wheat, recent: null, stage: { key: 'jointing', label: 'Sapa kalkma', fromRecord: true } }, cold, now, name)[0];
  assert.equal(item.tone, 'danger');
  assert.match(item.title, /sapa kalkma döneminde/);
});

test('üst gübre günü ardından gelen yağmura bağlanır, sağanakta beklenir', () => {
  assert.equal(feedingDay([day('a'), day('b', { rain: 8, workable: false }), day('c')]).date, 'a');
  assert.equal(feedingDay([day('a'), day('b', { rain: 40, workable: false }), day('c')]), null);
  const feed = { step: 'Üst gübre', label: 'Şubat–Mart', monthsUntil: 0 };
  const now = new Date('2027-02-20T10:00:00');
  assert.ok(annualItems({ ...wheat, feed }, [day('a'), day('b', { rain: 40, workable: false })], now, name).some((i) => i.id === 'resultfeed-wait'));
});

test('ilkbaharda yağışlı hava ve 15 derece uyarıları', () => {
  const now = new Date('2027-04-10T10:00:00');
  const ids = annualItems({ ...wheat, stage: { key: 'jointing', label: 'Sapa kalkma', fromRecord: false }, recent: { wetDays: 7, mean3: 15.4 } }, [], now, name).map((i) => i.id);
  assert.ok(ids.includes('resultdisease-wet') && ids.includes('resultsune-warm'));
});

test('yazlık ürün: kışın ekime kalan ay, ekim ayında toprak sıcaklığı', () => {
  assert.equal(evaluateSowing({ tempC: 3, minC: 10, months: [4, 5, 6] }, 12).line, 'Ekim Nisan ayında başlar, yaklaşık 4 ay var');
  assert.equal(evaluateSowing({ tempC: 8, minC: 10, months: [4, 5, 6] }, 4).line, 'Toprak 8 °C, henüz soğuk');
});

test('yağış ortalaması bilinmiyorsa karşılaştırma yapılmaz', () => {
  const f = { ...wheat, rain: { total: 60, normal: null, since: '1 Ekim’den' } };
  assert.equal(line(f, 'rain'), '60 mm yağdı');
  assert.ok(!annualItems(f, [], new Date('2026-12-27T10:00:00'), name).some((i) => i.id.startsWith('resultrain')));
});
