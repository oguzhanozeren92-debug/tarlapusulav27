import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('2. tarla eşiği uygulamada ve veritabanı geçişinde aynı (200 puan)', () => {
  const store = read('./useGamificationStore.ts');
  const migration = read('../../supabase/migrations/20261224080000_second_field_threshold_200.sql');
  assert.match(store, /FIELD_2: 200,/);
  assert.match(store, /FIELD_3: 1200,/);
  assert.match(read('../components/PusulaPointsModal.tsx'), /field_number: 2, required_points: 200 /);
  assert.match(migration, /set required_points = 200, updated_at = now\(\)\s+where field_number = 2;/);
});
