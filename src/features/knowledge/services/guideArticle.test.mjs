import { test } from 'node:test';
import assert from 'node:assert/strict';
import { articleFromGuide, shorten } from './guideArticle.ts';
import { GUIDE_ARTICLES, curatedArticle } from '../data/guideArticles.ts';
import { readFileSync } from 'node:fs';
test('yeni kart: tekrar eden madde bir kez, bölümler sınırlı', () => {
  const a = articleFromGuide({ quick_answer: 'Kısa cevap. İkinci cümle.', what_to_look_for: ['Lekeye bak', 'Renge bak'], field_check_steps: ['Lekeye bak.', 'Not al'], avoid: ['A', 'B', 'C', 'D', 'E'] }, { summary: '', body: '' });
  assert.equal(a.short, 'Kısa cevap. İkinci cümle.');
  assert.deepEqual(a.sections.map((s) => [s.kind, s.items.length]), [['look', 2], ['steps', 1], ['avoid', 4]]);
});
test('yapısız metin: özet tekrarlanmaz; ondalık sayı cümleyi bölmez', () => {
  const a = articleFromGuide(null, { summary: 'İlk cümle.', body: 'İlk cümle. İkinci cümle burada. Oran 1.5 olur.' });
  assert.deepEqual(a.sections[0].items, ['İkinci cümle burada.', 'Oran 1.5 olur.']);
  assert.ok(shorten('Çok uzun bir cümle. '.repeat(40)).length <= 220);
});
test('düzenlenmiş 17 kart: dengeli uzunluk, geçerli fotoğraf, değişen kartta devreye girmez', () => {
  const photos = readFileSync(new URL('../data/guidePhotos.ts', import.meta.url), 'utf8');
  const list = Object.entries(GUIDE_ARTICLES); assert.equal(list.length, 17);
  for (const [id, a] of list) {
    assert.ok(a.short.length >= 80 && a.short.length <= 200, `${id} özet ${a.short.length}`);
    assert.ok(a.sections.length >= 3 && a.sections.length <= 5, id);
    for (const s of a.sections) { assert.ok(s.items.length <= 6); for (const i of s.items) assert.ok(i.length <= 150, `${id}: ${i}`); for (const [n] of s.photos ?? []) assert.match(photos, new RegExp(`\\b${n}: `)); }
    assert.ok(curatedArticle(`${id}-x`, 'x'.repeat(a.len))); assert.equal(curatedArticle(`${id}-x`, 'x'), null);
  }
});
