import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coldestModel, dayName, fromToday, frostTask, hourAt, nightLow, rainTask, sprayDay, sprayFlags, sprayTask, weatherCodeText, windFrom, windTask } from './fieldWeatherView.ts';

const base = Date.UTC(2026, 11, 26, 21); // 27 Aralık 00:00 (İstanbul)
const at = (hour) => base + hour * 3600000;
const data = (over = () => ({}), updated = at(12)) => ({
  timezone: 'Europe/Istanbul', updatedAt: updated,
  hours: Array.from({ length: 48 }, (_, i) => ({
    time: at(i), windKmh: 10, gustKmh: 14, rainChance: 5, rainMm: 0, temperatureC: 14, humidity: 60,
    isDay: i % 24 >= 7 && i % 24 < 17, windFromDeg: 0, feelsLikeC: 12, weatherCode: 3, ...over(i),
  })),
});
const day = (date, over = {}) => ({ date, tempMin: 3, tempMax: 11, humidity: 60, precipitation: 0, precipitationProbability: 0, windSpeed: 12, condition: 'Kapalı', ...over });

test('anlık değer o saatin tahminidir; günün ortalaması değildir', () => {
  const d = data((i) => ({ temperatureC: i }));
  assert.equal(hourAt(d, at(13) + 1000).temperatureC, 13);
  assert.equal(hourAt(d, at(60)), null);
});

test('rüzgâr yönü derece ile adlandırılır, veri yoksa boş kalır', () => {
  assert.equal(windFrom(0), 'Kuzeyden');
  assert.equal(windFrom(359), 'Kuzeyden');
  assert.equal(windFrom(225), 'Güneybatıdan');
  assert.equal(windFrom(null), null);
  assert.equal(windFrom(undefined), null);
});

test('ilaçlama: bugün uygunsa saat, değilse yarın ve bugünün nedeni', () => {
  assert.equal(sprayTask(data(), at(12)).value, '12:00–17:00');
  const cold = sprayTask(data((i) => ({ temperatureC: i < 24 ? 6 : 14 })), at(12));
  assert.match(cold.value, /^Yarın 07:00–17:00/);
  assert.match(cold.sub, /soğuk/);
  const windy = sprayTask(data(() => ({ windKmh: 25 })), at(12));
  assert.equal(windy.tone, 'bad');
  assert.equal(windy.sub, 'Rüzgâr sert');
  assert.equal(sprayTask(data((i) => ({ temperatureC: i < 24 ? 14 : 5 }), at(19)), at(19)).value, 'Yarın da uygun değil');
  assert.equal(sprayTask(data(() => ({}), at(1)), at(12)).value, 'Tahmin eskidi');
  assert.equal(sprayTask(null, at(12)).tone, 'info');
});

test('tek saatlik aralık şeritte uygun gösterilmez', () => {
  const d = data((i) => ({ windKmh: i === 12 ? 10 : 25 }));
  assert.ok(!sprayFlags(d, d.hours).some(Boolean));
});

test('don: yalnız ilk gecenin en düşüğüne bakar ve değerle çelişmez', () => {
  const d = data((i) => ({ temperatureC: i === 29 ? -2 : i > 41 ? -9 : 5 }));
  assert.deepEqual(nightLow(d, at(12)), { temp: -2, time: at(29) });
  assert.match(frostTask(d, at(12), null).value, /-2°C · don var/);
  assert.equal(frostTask(data(() => ({ temperatureC: 2.6 })), at(12), null).tone, 'watch');
  assert.match(frostTask(null, at(12), 8).value, /8°C · don yok/);
  assert.match(frostTask(null, at(12), -0.2).value, /^0°C · don var/);
  assert.equal(frostTask(null, at(12), null).tone, 'info');
});

test('yağış: ilk yağışlı günü ve toplamı verir; veri yoksa "yok" demez', () => {
  assert.equal(rainTask([day('2026-12-27'), day('2026-12-28')], '2026-12-27').value, 'Beklenmiyor');
  const r = rainTask([day('2026-12-27'), day('2026-12-28', { precipitation: 8.2 }), day('2026-12-29', { precipitation: 1 })], '2026-12-27');
  assert.equal(r.value, 'Yarın 8,2 mm');
  assert.match(r.sub, /9,2 mm/);
  assert.equal(rainTask([day('2026-12-27', { precipitation: null, precipitationProbability: null })], '2026-12-27').tone, 'info');
});

test('dünün tahmini Bugün diye gösterilmez', () => {
  const days = fromToday([day('2026-12-26'), day('2026-12-27'), day('2026-12-28')], '2026-12-27');
  assert.deepEqual(days.map((d) => dayName(d.date, '2026-12-27')), ['Bugün', 'Yarın']);
  assert.equal(dayName('2026-12-29', '2026-12-27'), 'Salı');
});

test('rüzgâr görevi en sert saati bulur, hava kodu bilinmiyorsa uydurmaz', () => {
  const w = windTask(data((i) => ({ windKmh: i === 15 ? 32 : 8, gustKmh: 40 })), at(12));
  assert.equal(w.value, '32 km/sa');
  assert.match(w.sub, /15:00/);
  assert.equal(weatherCodeText(null), null);
  assert.equal(weatherCodeText(63), 'Yağmurlu');
});

test('bir model don gösteriyorsa don satırı bunu söyler', () => {
  const mins = coldestModel([{ forecast: [day('2026-12-28', { tempMin: 1 })] }, { forecast: [day('2026-12-28', { tempMin: -2 }), day('2026-12-29', { tempMin: -9 })] }], '2026-12-28');
  assert.equal(mins, -2);
  const f = frostTask(data(() => ({ temperatureC: 1.4 })), at(12), null, mins);
  assert.equal(f.value, '1°C · don riski');
  assert.match(f.sub, /-2°C/);
  assert.equal(coldestModel([], '2026-12-28'), null);
});

test('ilaçlama günü: her saatin nedeni vardır, uygun saatler plandaki aralıkla aynıdır', () => {
  const d = data((i) => ({ temperatureC: i < 24 ? 14 : i === 31 ? 4 : 14, windKmh: i === 33 ? 25 : 10, rainChance: i === 38 ? 60 : 5 }));
  const today = sprayDay(d, at(12), 0);
  assert.equal(today.hours.length, 5);
  assert.ok(today.hours.every((h) => h.block === null));
  const tomorrow = sprayDay(d, at(12), 1);
  assert.equal(tomorrow.key, '2026-12-28');
  const by = Object.fromEntries(tomorrow.hours.map((h) => [(h.time - base) / 3600000 - 24, h.block]));
  assert.equal(by[7], 'cold');
  assert.equal(by[8], 'short');
  assert.equal(by[9], 'wind');
  assert.equal(by[10], null);
  assert.equal(by[14], 'rain');
  assert.equal(by[13], 'rainSoon');
  assert.equal(tomorrow.reason, null);
});

test('ilaçlama günü: akşam bugünden saat kalmaz, eski veride hiçbir saat gösterilmez', () => {
  assert.equal(sprayDay(data(() => ({}), at(19)), at(19), 0).hours.length, 0);
  assert.equal(sprayDay(data(() => ({}), at(1)), at(12), 0), null);
  assert.equal(sprayDay(data(() => ({ temperatureC: 3 })), at(12), 1).reason, 'Hava soğuk, 10°C altı');
});
