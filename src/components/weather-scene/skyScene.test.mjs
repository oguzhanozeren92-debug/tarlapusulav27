import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyKind, skyPhase, sunTimesUtc } from './skyScene.ts';

const elazig = { latitude: 38.67, longitude: 39.22 };
test('hava metni doğru sahneye gider', () => {
  const pairs = { 'Kapalı': 'cloudy', 'Açık': 'clear', 'Güneşli': 'clear', 'Parçalı Bulutlu': 'partly', 'Yağmurlu': 'rain', 'Çisenti': 'rain', 'Sağanak Yağışlı': 'heavy', 'Karlı': 'snow', 'Kar Sağanaklı': 'snow', 'Sisli': 'fog', 'Gök Gürültülü': 'storm' };
  for (const [text, kind] of Object.entries(pairs)) assert.equal(skyKind(text), kind, text);
  assert.equal(skyKind(null), 'partly');
});
test('27 Aralık Elazığ: güneş 17:00 civarı batar; vakitler doğru', () => {
  const at = (h, m = 0) => new Date(Date.UTC(2026, 11, 27, h - 3, m));
  const set = sunTimesUtc(elazig.latitude, elazig.longitude, at(12)).set / 60 + 3;
  assert.ok(set > 16.3 && set < 17.3, String(set));
  assert.equal(skyPhase(elazig, at(12)), 'day');
  assert.equal(skyPhase(elazig, at(Math.floor(set), Math.round((set % 1) * 60))), 'dusk');
  assert.equal(skyPhase(elazig, at(18, 7)), 'night');
  assert.equal(skyPhase(elazig, at(2)), 'night');
  assert.equal(skyPhase(null, at(13)), 'day');
});
