// Beklenen verim yalnız cihazda saklanır (sunucu isteği yok).
import { toKernelYield, type AlmondYieldInput } from './almondNitrogen';
import { isValidPistachioYield } from './regionalNitrogen';
import { isValidWalnutYield } from './walnutNitrogen';

const almondKey = (fieldId: unknown) => `tp_almond_yield_${String(fieldId)}`;
const walnutKey = (fieldId: unknown) => `tp_walnut_yield_${String(fieldId)}`;

export function readAlmondYield(fieldId: unknown): AlmondYieldInput | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(almondKey(fieldId)) ?? 'null') as AlmondYieldInput | null;
    return toKernelYield(v) === null ? null : v;
  } catch { return null; }
}
export function readWalnutYield(fieldId: unknown): number | null {
  try {
    const v = Number(window.localStorage.getItem(walnutKey(fieldId)));
    return isValidWalnutYield(v) ? v : null;
  } catch { return null; }
}
export function saveAlmondYield(fieldId: unknown, value: AlmondYieldInput) {
  try { window.localStorage.setItem(almondKey(fieldId), JSON.stringify(value)); } catch { /* yalnız bu oturumda kalır */ }
}
export function saveWalnutYield(fieldId: unknown, value: number) {
  try { window.localStorage.setItem(walnutKey(fieldId), String(value)); } catch { /* yalnız bu oturumda kalır */ }
}

const pistachioKey = (fieldId: unknown) => `tp_pistachio_yield_${String(fieldId)}`;
export function readPistachioYield(fieldId: unknown): number | null {
  try {
    const v = Number(window.localStorage.getItem(pistachioKey(fieldId)));
    return isValidPistachioYield(v) ? v : null;
  } catch { return null; }
}
export function savePistachioYield(fieldId: unknown, value: number) {
  try { window.localStorage.setItem(pistachioKey(fieldId), String(value)); } catch { /* yalnız bu oturumda kalır */ }
}

// Son toprak analizindeki organik madde (%); Pusula logosu gübre bölümüyle aynı rakamı göstersin diye saklanır.
const omKey = (fieldId: unknown) => `tp_soil_om_${String(fieldId)}`;
export function readOrganicMatter(fieldId: unknown): number | null {
  try {
    const raw = window.localStorage.getItem(omKey(fieldId));
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 20 ? v : null;
  } catch { return null; }
}
export function saveOrganicMatter(fieldId: unknown, value: number | null) {
  try {
    if (value === null) window.localStorage.removeItem(omKey(fieldId));
    else window.localStorage.setItem(omKey(fieldId), String(value));
  } catch { /* depolama kapalı */ }
}
