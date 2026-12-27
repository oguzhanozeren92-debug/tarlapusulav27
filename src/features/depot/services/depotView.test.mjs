import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterAdd, afterUse, depotList, depotPercent, depotTodos, depotTone, linkedFields, parseAmount } from './depotView.ts';

const p = (id, over = {}) => ({ id, productName: id, category: 'ilac', activeIngredients: null, totalAmount: 5, remainingAmount: 2, unit: 'lt', fieldIds: [], ...over });

test('kullanım stoktan düşer; kalandan fazlası ve geçersiz miktar kabul edilmez', () => {
  assert.equal(afterUse(p('a'), 0.5), 1.5);
  assert.equal(afterUse(p('a', { remainingAmount: 0.3 }), 0.1), 0.2);
  assert.equal(afterUse(p('a'), 2), 0);
  assert.equal(afterUse(p('a'), 2.1), null);
  assert.equal(afterUse(p('a'), null), null);
});
test('stok eklenince toplam yalnız gerekirse büyür', () => {
  assert.deepEqual(afterAdd(p('a'), 1), { remainingAmount: 3, totalAmount: 5 });
  assert.deepEqual(afterAdd(p('a'), 5), { remainingAmount: 7, totalAmount: 7 });
  assert.equal(afterAdd(p('a'), 0), null);
});
test('miktar virgül ve nokta ile okunur, anlamsız metin okunmaz', () => {
  assert.equal(parseAmount('0,5'), 0.5);
  assert.equal(parseAmount(' 1.25 '), 1.25);
  for (const bad of ['', '0', '-1', 'abc', '1,2,3', '2 lt']) assert.equal(parseAmount(bad), null);
});
test('durum: bitti, bitmek üzere, azalıyor, yeterli', () => {
  assert.deepEqual([0, 0.5, 1.25, 1.3].map((r) => depotTone(p('a', { remainingAmount: r }))), ['empty', 'critical', 'low', 'ok']);
  assert.equal(depotPercent(p('a', { totalAmount: 0 })), 0);
});
test('silinmiş tarla bağlantısı sayılmaz', () => {
  assert.deepEqual(linkedFields(p('a', { fieldIds: ['1', 'silinmis'] }), [{ id: '1' }, { id: '2' }]), [{ id: '1' }]);
});
test('azalanlar listede ve yapılacaklarda önce gelir; tarla yoksa tarla sorulmaz', () => {
  const list = [p('B'), p('A'), p('Z', { remainingAmount: 0.2 }), p('G', { category: 'gubre', fieldIds: ['1'] })];
  assert.deepEqual(depotList(list, 'all', '').map((x) => x.id), ['Z', 'A', 'B', 'G']);
  assert.deepEqual(depotList(list, 'gubre', '').map((x) => x.id), ['G']);
  assert.deepEqual(depotList([p('İLAÇ Ş')], 'all', 'ilac s').length, 1);
  assert.deepEqual(depotTodos(list, [{ id: '1' }]).map((t) => t.key), ['low-Z', 'field-B', 'field-A']);
  assert.deepEqual(depotTodos(list, []).map((t) => t.key), ['low-Z']);
});
