import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportMessage, fitWithin } from './issueReportRules.ts';

test('kısa mesaj görselle gönderilir ve sunucunun 10 karakter sınırını geçer', () => {
  assert.equal(buildReportMessage('Olmuyo', true), 'Olmuyo (ekran görüntüsü ekte)');
  assert.ok(buildReportMessage('', true).length >= 10);
});
test('görselsiz kısa mesaj gönderilmez, uzun mesaj değişmez', () => {
  assert.equal(buildReportMessage('Olmuyo', false), null);
  assert.equal(buildReportMessage('  Harita açılmıyor  ', true), 'Harita açılmıyor');
});
test('büyük fotoğraf küçülür, küçük görsel büyümez', () => {
  assert.deepEqual(fitWithin(4032, 3024), { width: 1800, height: 1350 });
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
});
