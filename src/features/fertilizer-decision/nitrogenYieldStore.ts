// Beklenen verim yalnız cihazda saklanır (sunucu isteği yok).
import { toKernelYield, type AlmondYieldInput } from './almondNitrogen';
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
