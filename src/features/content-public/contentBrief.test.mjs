import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { briefOf, placeLabel, topicLabel } from './contentBrief.ts';
import { NEWS_BRIEFS, PAPER_BRIEFS } from './contentBriefs.ts';
import { topicCover } from './contentTopics.ts';
const covers = readFileSync(new URL('./contentCovers.ts', import.meta.url), 'utf8');
test('48 haber ve 35 makale: kısa, kapak adı geçerli, makalede materyal var', () => {
  assert.equal(Object.keys(NEWS_BRIEFS).length, 48); assert.equal(Object.keys(PAPER_BRIEFS).length, 35);
  for (const [id, b] of [...Object.entries(NEWS_BRIEFS), ...Object.entries(PAPER_BRIEFS)]) {
    assert.ok(b.short.length >= 60 && b.short.length <= 230, `${id} ${b.short.length}`);
    for (const p of [...(b.points ?? []), ...(b.result ?? [])]) assert.ok(p.length <= 130, `${id}: ${p}`);
    if (b.cover) assert.match(covers, new RegExp(`import ${b.cover} from`), id);
  }
  for (const [id, b] of Object.entries(PAPER_BRIEFS)) { assert.ok(b.material.length > 15, id); assert.ok(b.result.length >= 2, id); }
});
test('yeni içerik otomatik kısalır; değişen içerikte eski özet kullanılmaz', () => {
  const base = { id: '405133d2-x', title: 'Aydın’da enginar', excerpt: 'Yeni metin. Kaynak tarihi belirtmiyor.', body: 'x', content_subtype: 'general', structured_body: { findings: ['Bir.', 'Kaynak miktar belirtmiyor.', 'İki.'] } };
  const b = briefOf(base); assert.equal(b.short, 'Yeni metin.'); assert.deepEqual(b.points, ['Bir.', 'İki.']); assert.equal(b.cover, null);
  assert.equal(briefOf({ ...base, body: 'x'.repeat(748) }).cover, 'enginar');
  assert.equal(topicCover('Buğday fiyatı yükseldi'), 'bugday'); assert.equal(topicCover('Pamukta verim'), 'pamuk'); assert.equal(topicCover('Genel kurul'), 'parsel');
});
test('etiket ve yer okunur', () => {
  assert.equal(topicLabel('iklim-riski'), 'İklim riski'); assert.equal(topicLabel('piyasa'), 'Piyasa');
  assert.equal(placeLabel('Kaynak bu ayrıntıyı belirtmiyor'), ''); assert.equal(placeLabel('Çin, ulusal (31 eyalet, 2.000 işletme)'), 'Çin, ulusal'); assert.equal(placeLabel('Van, Ercis, Gevas'), 'Van, Ercis');
});
