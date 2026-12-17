import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStoreReviewState, shouldAskStoreReview, storeReviewUrl, withUsageDay, REVIEW_MIN_AGE_MS,
} from './storeReview.core.ts';

const now = 1_800_000_000_000;
const ask = (over = {}) => shouldAskStoreReview({
  state: { days: ['a', 'b', 'c'], askedAt: 0 }, fieldCount: 1, firstOpenAt: now, now, ...over,
});

test('üç ayrı gün kullanan ve tarlası olan kullanıcıya sorulur', () => assert.equal(ask(), true));
test('tarlası olmayana sorulmaz', () => assert.equal(ask({ fieldCount: 0 }), false));
test('yalnız bir kez sorulur', () =>
  assert.equal(ask({ state: { days: ['a', 'b', 'c'], askedAt: 1 }, firstOpenAt: 1 }), false));
test('yeni kullanıcı bekletilir, bir haftalık eski kullanıcı bekletilmez', () => {
  const state = { days: ['a'], askedAt: 0 };
  assert.equal(ask({ state }), false);
  assert.equal(ask({ state, firstOpenAt: 0 }), false);
  assert.equal(ask({ state, firstOpenAt: now - REVIEW_MIN_AGE_MS }), true);
});
test('aynı gün iki kez sayılmaz, bozuk kayıt sıfırdan başlar', () => {
  const one = withUsageDay({ days: [], askedAt: 0 }, 'a');
  assert.deepEqual(withUsageDay(one, 'a').days, ['a']);
  assert.deepEqual(withUsageDay(one, 'b').days, ['a', 'b']);
  assert.deepEqual(parseStoreReviewState('{bozuk'), { days: [], askedAt: 0 });
});
test('mağaza adresleri', () => {
  assert.match(storeReviewUrl('ios'), /id6819761937\?action=write-review/);
  assert.match(storeReviewUrl('android'), /id=com\.tarlapusula\.app/);
  assert.equal(storeReviewUrl('web'), null);
});
