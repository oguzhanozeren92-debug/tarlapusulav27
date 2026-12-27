// Ceviz yıllık azot ihtiyacı. Kaynak: CDFA/FREP – UC Davis ceviz gübreleme rehberi
// (cdfa.ca.gov/is/ffldrs/frep/FertilizationGuidelines/Walnut.html).
// Kaynak tablosu 1 short ton/acre (2.000 lb kabuklu) için: kaldırılan + yaprak/budama 48 lb,
// damlamayla 68 lb, bölünmüş serpme 86 lb N. lb/lb = kg/kg olduğundan katsayılar 2.000'e bölünür.
// Dikkat: "40 lb/ton" short tondur; metrik ton başına 20 kg N eder (18 değil).
import { nitrogenSeason } from './almondNitrogen';

export const N_DRIP = 68 / 2000;
export const N_BROADCAST = 86 / 2000;
export const DEFAULT_INSHELL_YIELD = 200; // kg/da kabuklu; ekranda varsayım olduğu yazılır
export const MAX_INSHELL_YIELD = 1200;
const UREA_N = 0.46;
const AMMONIUM_SULFATE_N = 0.21;

// Ağaç başına saf azot (gram), 1.–5. büyüme sezonu; kaynakta ons (2–5, 6–12, 12–25, 16–31, 18–37).
const YOUNG_TREE_N: Array<[number, number]> = [[60, 140], [170, 340], [340, 710], [450, 880], [510, 1050]];

export type NitrogenDose = { nKgDa: number; ureaKgDa: number; amsulKgDa: number };
export type WalnutNitrogen =
  | { status: 'no-age' }
  | { status: 'young'; age: number; season: number; minG: number; maxG: number }
  | { status: 'needs-yield'; age: number; season: number }
  | { status: 'ok'; age: number; season: number; yieldKgDa: number; yieldSource: 'user' | 'default'; drip: NitrogenDose; broadcast: NitrogenDose };

export const isWalnut = (crop: string) => /ceviz/.test(crop.toLocaleLowerCase('tr-TR'));
export const isValidWalnutYield = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_INSHELL_YIELD;

const dose = (nKgDa: number): NitrogenDose => ({ nKgDa, ureaKgDa: nKgDa / UREA_N, amsulKgDa: nKgDa / AMMONIUM_SULFATE_N });

export function calculateWalnutNitrogen(input: {
  plantingYear: number | null; year: number; month: number; bearing: boolean | null; yieldKgDa: number | null;
}): WalnutNitrogen {
  const { plantingYear } = input;
  if (plantingYear === null || !Number.isInteger(plantingYear) || plantingYear < 1900 || plantingYear > input.year) return { status: 'no-age' };
  const season = nitrogenSeason(input.year, input.month);
  const age = season - plantingYear;
  if (age <= 5) {
    const [minG, maxG] = YOUNG_TREE_N[Math.max(1, age) - 1];
    return { status: 'young', age, season, minG, maxG };
  }
  const own = isValidWalnutYield(input.yieldKgDa) ? input.yieldKgDa : null;
  // Slayttaki verim tablosu 8 yaşından itibaren; öncesinde ya da verimsiz bahçede verim varsayılmaz.
  if (own === null && (age < 8 || input.bearing === false)) return { status: 'needs-yield', age, season };
  const yieldKgDa = own ?? DEFAULT_INSHELL_YIELD;
  return {
    status: 'ok', age, season, yieldKgDa, yieldSource: own !== null ? 'user' : 'default',
    drip: dose(yieldKgDa * N_DRIP), broadcast: dose(yieldKgDa * N_BROADCAST),
  };
}
