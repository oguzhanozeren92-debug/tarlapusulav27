import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
test('tarlası olmayan kullanıcı formla değil ana ekranla karşılanır', () => {
  const auth = read('../../features/auth/hooks/useAuthOnboardingController.ts');
  assert.doesNotMatch(auth, /'addField'/);
  assert.match(auth, /setStartsWithoutField\(fieldCount === 0\);\s*setScreen\('home'\);/);
  const app = read('../../App.tsx');
  assert.match(app, /!realFields\.length && \(fieldsLoaded \|\| startsWithoutField\)/);
});
test('tarla kaydından sonra liste gelene kadar "tarlan yok" ekranı açılmaz', () => {
  const fields = read('../../features/fields/hooks/useFieldRegistryController.ts');
  assert.match(fields, /setFieldsLoaded\(false\);[^\n]*\n\s*resetFieldForm\(\);/);
});
