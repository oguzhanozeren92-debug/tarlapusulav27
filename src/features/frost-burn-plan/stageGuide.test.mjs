import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { STAGE_GUIDE } from './stageGuide.ts';

test('her fotoğrafın dosyası, fotoğrafçısı, uygun lisansı ve kaynağı var', () => {
  assert.equal(Object.keys(STAGE_GUIDE).length, 25);
  for (const [key, { text, photo }] of Object.entries(STAGE_GUIDE)) {
    assert.ok(text.length > 10, key);
    if (!photo) continue;
    assert.ok(existsSync(new URL(`../../../public/stage-images/${photo.file}`, import.meta.url)), key);
    assert.ok(photo.artist && photo.page.startsWith('https://commons.wikimedia.org/'), key);
    assert.match(photo.license, /^(CC0|Kamu malı|CC BY(-SA)? [\d.]+)$/, key);
  }
});
