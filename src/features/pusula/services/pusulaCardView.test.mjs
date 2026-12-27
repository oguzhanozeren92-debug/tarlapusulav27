import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pusulaCardView } from './pusulaCardView.ts';
import { buildPusulaMemoryEvents, memoryEventAsInsight } from './pusulaEventMemory.ts';

test('başlık, açıklama, yapılacak ve nedenler ayrılır; hiçbir bilgi kaybolmaz', () => {
  const v = pusulaCardView({
    gozlem: 'Badem için don riski öne çıkıyor. Hassas dokular için bugün koruma planını kontrol et.',
    yonlendirme: 'Neden: ürün: Badem; tarih: 27 Aralık; rüzgâr 20 km/sa.', tone: 'danger',
  });
  assert.equal(v.title, 'Badem için don riski öne çıkıyor');
  assert.equal(v.detail, 'Hassas dokular için bugün koruma planını kontrol et.');
  assert.deepEqual(v.actions, []);
  assert.deepEqual(v.reasons, ['Ürün: Badem', 'Tarih: 27 Aralık', 'Rüzgâr 20 km/sa']);
  assert.equal(v.tone, 'danger');
});

test('günün özeti maddelere bölünür, kartın rengi başlığın ait olduğu ilk maddeden gelir', () => {
  const v = pusulaCardView({ gozlem: 'Yarın gecesi -3,5 °C bekleniyor.', yonlendirme: '🔴 Genç fidanı sar.\n\n🟢 Budama yap. (yarın)' });
  assert.deepEqual(v.actions, [{ tone: 'danger', text: 'Genç fidanı sar.' }, { tone: 'ok', text: 'Budama yap. (yarın)' }]);
  assert.equal(v.tone, 'danger');
  assert.equal(v.title, 'Yarın gecesi -3,5 °C bekleniyor');
});

test('yönlendirme içindeki iş korunur, "Neden" ayrılır; ondalık sayıda bölünmez', () => {
  const v = pusulaCardView({ gozlem: 'Son 14 günde 3.5 mm yağış düştü', yonlendirme: 'Nemi izlemeye devam et. Neden: yağış az.' });
  assert.equal(v.title, 'Son 14 günde 3.5 mm yağış düştü');
  assert.equal(v.detail, null);
  assert.deepEqual(v.actions, [{ tone: null, text: 'Nemi izlemeye devam et.' }]);
  assert.deepEqual(v.reasons, ['Yağış az']);
  assert.equal(v.tone, 'info');
});

test('geçici hava bağlantı hatası Pusula önerisi olarak saklanmaz; dünden kalan tahminsiz uyarı gösterilmez', () => {
  const now = new Date('2026-12-27T14:48:00Z');
  const make = (n) => buildPusulaMemoryEvents({ fieldId: 'f', fieldName: 'şenpınar', now, notifications: [{ fieldId: 'f', category: 'weather', severity: 'danger', ...n }] });
  assert.deepEqual(make({ id: 'weather:f:error:2026-12-27', title: 'Hava Verisini Kontrol Et', message: 'Hava verisi olmadan tarımsal karar verme', created_at: now.toISOString() }), []);
  assert.deepEqual(make({ id: 'x', title: 'Hava Verisini Kontrol Et', message: 'Hava verisi olmadan sulama kararı verme', created_at: now.toISOString() }), []);
  assert.deepEqual(make({ id: 'r', title: 'Kuvvetli yağış', message: '30 mm', created_at: '2026-12-26T15:00:00Z' }), []);
  const live = make({ id: 'r2', title: 'Kuvvetli yağış', message: '30 mm', created_at: '2026-12-27T09:00:00Z' });
  assert.equal(live.length, 1);
  assert.equal(memoryEventAsInsight(live[0], 'şenpınar').tone, 'danger');
  assert.equal(make({ id: 'd', title: 'Don riski', message: '-2°C', created_at: '2026-12-26T15:00:00Z', data: { forecastAt: '2026-12-28T01:00:00Z' } }).length, 1);
});
