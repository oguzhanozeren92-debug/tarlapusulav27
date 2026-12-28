import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
const code = fs.readFileSync(new URL('./ndviSeriesStore.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(code, { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText;
const fresh = (n) => import(`data:text/javascript,${encodeURIComponent(`${js}\n//${n}`)}`);
const data = { success: true, points: [{ date: '2026-12-19', average: 0.2 }] };

test('aynı anda ve sonradan gelen istekler tek soru sorar; uygulama yeniden açılınca kayıt okunur', async () => {
  const { sharedSeries } = await fresh(1); let asked = 0;
  const load = async () => { asked += 1; return data; };
  await Promise.all(Array.from({ length: 10 }, () => sharedSeries('a', load)));
  await sharedSeries('a', load);
  assert.equal(asked, 1);
  const again = await fresh(2);
  await again.sharedSeries('a', load);
  assert.equal(asked, 1);
});
test('hata saklanmaz, süresi geçen kayıt kullanılmaz', async () => {
  const { sharedSeries, readSeries } = await fresh(3); let asked = 0;
  await assert.rejects(sharedSeries('b', async () => { asked += 1; throw new Error('x'); }));
  await sharedSeries('b', async () => { asked += 1; return data; });
  assert.equal(asked, 2);
  assert.ok(readSeries('b'));
  assert.equal(readSeries('b', Date.now() + 21 * 3_600_000), null);
});
test('sınır değişirse anahtar değişir', async () => {
  const { seriesKey } = await fresh(4); const g = (x) => ({ type: 'Polygon', coordinates: [[[38, 39], [x, 39], [38, 39]]] });
  assert.notEqual(seriesKey(g(38.1)), seriesKey(g(38.2)));
  assert.equal(seriesKey(g(38.1)), seriesKey({ type: 'Feature', geometry: g(38.1) }));
});
