import { riskCropOf } from '../disease-risk/cropRisk';
import type { FieldFacts } from './fieldResults';

const PREFIX = 'tp_field_facts_v3:';
const HOUR = 3_600_000;
export const FIELD_FACTS_CHANGED = 'tp:field-facts-changed';

type Stored = { at: number; crop: string; facts: FieldFacts };

function read(fieldId: string): Stored | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(PREFIX + fieldId) ?? 'null') as Stored | null;
    if (!value?.facts) return null;
    // Hastalık riski izlenen üründe hava o an alınamadıysa sonuç yarım kalmıştır; bir saat sonra yeniden dener.
    const partial = riskCropOf(value.crop) !== null && !value.facts.cropRisk;
    const ttl = partial ? HOUR : (value.facts.trees?.flowering ?? 0) > 0 ? 3 * HOUR : 12 * HOUR;
    return Date.now() - value.at < ttl ? value : null;
  } catch { return null; }
}

export function readFieldFacts(fieldId: string, crop: string): FieldFacts | null {
  const value = read(fieldId);
  return value && value.crop === crop ? value.facts : null;
}

/** Pusula özeti bu imza değişince yeniden kurulur. */
export const fieldFactsSignature = (fieldId: string | null, crop: string | null) =>
  JSON.stringify(fieldId && crop ? readFieldFacts(fieldId, crop.trim()) : null);

export function writeFieldFacts(fieldId: string, crop: string, facts: FieldFacts) {
  try { window.localStorage.setItem(PREFIX + fieldId, JSON.stringify({ at: Date.now(), crop, facts })); } catch { /* depolama kapalı */ }
}

export function clearFieldFacts(fieldId: string) {
  try { window.localStorage.removeItem(PREFIX + fieldId); } catch { /* depolama kapalı */ }
  window.dispatchEvent(new CustomEvent(FIELD_FACTS_CHANGED, { detail: { fieldId } }));
}
