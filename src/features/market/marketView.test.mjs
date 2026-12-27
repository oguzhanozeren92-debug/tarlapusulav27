import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCropCards, buildFertilizers, buildFuel, exchangeOf, familyIdOfCrop, reachedAlarms, repairText } from './marketView.ts';
import { pricePerKg } from './pricePerKg.ts';
const row = (product, marketName, price, date) => { const avgPrice = pricePerKg(price); return { id: product + marketName + date, product, marketName, avgPrice, minPrice: avgPrice, maxPrice: avgPrice, date: `${date}T09:00:00Z` }; };
test('ton fiyatı kilo fiyatına çevrilir, kilo fiyatına dokunulmaz', () => { assert.equal(pricePerKg(12881), 12.881); assert.equal(pricePerKg(2350), 2350); assert.equal(pricePerKg(14.2), 14.2); });
test('bozuk Türkçe harfler ve borsa adları düzelir', () => {
  assert.equal(repairText('BUÄ\u009eDAY EKMEKLÄ°K'), 'BUĞDAY EKMEKLİK'); assert.equal(repairText('KÃœTAHYA'), 'KÜTAHYA');
  assert.equal(exchangeOf('ESKISEHIR TICARET BORSASI').label, 'Eskişehir'); assert.equal(exchangeOf('EREGLI/KONYA TICARET BORSASI').label, 'Ereğli (Konya)'); assert.equal(exchangeOf('KONYA TÄ°CARET BORSASI').label, 'Konya');
});
test('ürünler gruplanır, en yakın borsa gerçekten en yakındır, hatalı giriş elenir', () => {
  const cards = buildCropCards([row('MISIR SARI', 'ESKISEHIR TICARET BORSASI', 12881, '2026-12-26'), row('MISIR SARI', 'ADANA TİCARET BORSASI', 14, '2026-12-24'), row('MISIR SARI', 'ADANA TİCARET BORSASI', 0.4, '2026-12-25'),
    row('BUÄ\u009eDAY YEMLÄ°K KIRMIZI', 'ANKARA TICARET BORSASI', 15, '2026-12-24'), row('BUĞDAY YEMLİK KIRMIZI', 'ANKARA TICARET BORSASI', 16, '2026-12-25'), row('BUĞDAY UNU TİP 2', 'ANKARA TICARET BORSASI', 945, '2026-12-25')], { lat: 38.67, lng: 39.22 });
  assert.deepEqual(cards.map((c) => c.id).sort(), ['misir', 'yemlikbugday']);
  const corn = cards.find((c) => c.id === 'misir').main;
  assert.equal(corn.exchanges[0].name, 'Adana'); assert.ok(corn.exchanges[0].km > 350 && corn.exchanges[0].km < 420); assert.ok(corn.price > 13 && corn.price < 14);
  assert.equal(cards.find((c) => c.id === 'yemlikbugday').varieties.length, 1);
  const alarms = [{ id: 'a', product: 'Mısır Sarı', targetPrice: 13 }, { id: 'b', product: 'Mısır Sarı', targetPrice: 20 }, { id: 'c', product: 'Mısır Sarı', targetPrice: 13, triggeredAt: 'x' }];
  assert.deepEqual(reachedAlarms(alarms, cards).map((h) => h.alarm.id), ['a']);
});
test('tarladaki ürün piyasa ürünüyle eşleşir', () => { assert.equal(familyIdOfCrop('Buğday'), 'bugday'); assert.equal(familyIdOfCrop('BADEM'), 'badem'); assert.equal(familyIdOfCrop('Kiraz'), null); assert.equal(familyIdOfCrop('Antep Fıstığı'), 'fistik'); });
test('mazotta hatalı marka fiyatı dışarıda kalır; gübrede çuval ve azot hesabı', () => {
  const f = buildFuel([['A', 91.9], ['B', 92], ['C', 90], ['HATA', 55.7]].map(([brand, price]) => ({ city: 'ELAZIĞ', brand, price, date: '2026-12-25T09:00:00Z' })))[0];
  assert.equal(f.city, 'Elazığ'); assert.equal(f.brands[0].price, 90); assert.equal(f.brands.length, 3);
  const g = buildFertilizers([{ product: 'ÜRE', price: 30040, date: '2026-10-31' }, { product: 'ÜRE', price: 29158, date: '2026-09-30' }])[0];
  assert.equal(g.bag, 1502); assert.equal(Math.round(g.nitrogenKg), 65); assert.ok(g.change > 3 && g.change < 3.1);
});
