import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTodayBrief, briefToInsight } from './pusulaTodayBrief.ts';

const day = (date, o = {}) => ({ date, tmin: 2, tmax: 10, rain: 0, windMax: 8, gustMax: 20, ...o });
function series(todayIso, pastRain = 0, overrides = {}) {
  const out = [];
  const t = new Date(`${todayIso}T12:00:00`);
  for (let i = -14; i <= 7; i++) {
    const d = new Date(t); d.setDate(t.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push(day(iso, { rain: i < 0 ? pastRain : 0, ...(overrides[i] ?? {}) }));
  }
  return out;
}

test('aralıkta badem: resmî takvimden somut kış işi ve uygun günler gelir', () => {
  const brief = buildTodayBrief({ today: new Date('2026-12-14T09:00:00'), crop: 'Badem', fieldName: 'Bahçe', days: series('2026-12-14') });
  assert.ok(brief.items.length >= 1);
  const pest = brief.items.find((i) => i.source === 'pest-calendar');
  assert.ok(pest, 'takvim maddesi olmalı');
  assert.match(pest.action, /\S{5,}/);
  assert.match(pest.when ?? '', /Uygun günler/);
  assert.ok(!/saha kontrolü yap/i.test(pest.action));
});

test('çiçeklenmede don tahmini en üstte ve gün adıyla', () => {
  const brief = buildTodayBrief({
    today: new Date('2026-03-10T09:00:00'), crop: 'Kayısı',
    days: series('2026-03-10', 2, { 2: { tmin: -3.4 } }),
  });
  assert.equal(brief.items[0].source, 'frost');
  assert.equal(brief.items[0].tone, 'danger');
  assert.match(brief.items[0].title, /-3,4|−3,4|-3.4/);
});

test('yazın kuraklık + sıcak → sulama maddesi', () => {
  const brief = buildTodayBrief({
    today: new Date('2026-07-10T09:00:00'), crop: 'Mısır',
    days: series('2026-07-10', 0, { 1: { tmax: 34 }, 2: { tmax: 35 }, 3: { tmax: 33 } }),
  });
  const water = brief.items.find((i) => i.source === 'water');
  assert.ok(water);
  assert.match(water.action, /sulama/i);
});

test('yakın yangın en öncelikli', () => {
  const brief = buildTodayBrief({
    today: new Date('2026-08-01T09:00:00'), crop: 'Buğday', days: series('2026-08-01'),
    fires: [{ distanceKm: 2.1, direction: 'kuzeybatı', acquiredAt: '2026-07-31T10:00:00Z' }],
  });
  assert.equal(brief.items[0].source, 'fire');
});

test('karar motoru uyarısı listeye girer, bilgi amaçlı düşük öncelik girmez', () => {
  const brief = buildTodayBrief({
    today: new Date('2026-05-05T09:00:00'), crop: 'Elma', days: series('2026-05-05', 3),
    decisions: [
      { id: 'a', priority: 88, severity: 'warning', title: 'Kuzey köşede NDVI düşüşü', detail: 'Son iki görüntüde %12 düşüş.', channels: ['pusula'] },
      { id: 'b', priority: 30, severity: 'info', title: 'Bilgi', detail: '', channels: ['pusula'] },
    ],
  });
  assert.ok(brief.items.some((i) => i.id === 'decision-a'));
  assert.ok(!brief.items.some((i) => i.id === 'decision-b'));
});

test('veri yokken boş liste; ürün yoksa haftalık iş önerisi', () => {
  assert.equal(buildTodayBrief({ today: new Date(), crop: null, days: [] }).items.length, 0);
  const b = buildTodayBrief({ today: new Date('2026-12-14T09:00:00'), crop: 'Yonca', days: series('2026-12-14') });
  assert.ok(b.items.some((i) => i.source === 'weekly'));
});

test('insight metni ilaç/doz içermez ve maddeleri listeler', () => {
  const brief = buildTodayBrief({ today: new Date('2026-12-14T09:00:00'), crop: 'Badem', fieldName: 'Bahçe', days: series('2026-12-14') });
  const insight = briefToInsight(brief);
  assert.ok(insight.gozlem.length > 10);
  assert.ok((insight.yonlendirme ?? '').length > 20);
  assert.ok(!/\b(ml|cc|g)\/(da|dekar|100 ?l)/i.test(insight.yonlendirme ?? ''));
  console.log('\n--- ÖRNEK (Aralık, badem) ---\n' + insight.gozlem + '\n\n' + insight.yonlendirme);
});
