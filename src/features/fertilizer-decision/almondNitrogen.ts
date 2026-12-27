// Badem yıllık azot ihtiyacı. Kaynak: Kaliforniya Üniversitesi (UC Davis / UCCE) badem azot bütçesi:
// ihtiyaç = yaşa göre büyüme azotu + iç badem verimi × 0,068 (1.000 kg iç badem ≈ 68 kg N).
// İhtiyaç, kullanım etkinliğine bölünerek uygulanacak miktara çevrilir (%70 varsayım).

export const N_PER_KG_KERNEL = 0.068;
export const N_USE_EFFICIENCY = 0.7;
export const DEFAULT_KERNEL_YIELD = 100; // kg/da iç badem; ekranda varsayım olduğu yazılır
export const MAX_KERNEL_YIELD = 600;
const UREA_N = 0.46;
const AMMONIUM_SULFATE_N = 0.21;

export type AlmondYieldInput = { kgDa: number; kind: 'ic' | 'kabuklu'; kernelPct: number | null };

export type AlmondNitrogen =
  | { status: 'no-age' }
  | { status: 'too-young'; age: number; season: number }
  | {
      status: 'ok'; age: number; season: number; kernelYield: number;
      yieldSource: 'user' | 'default' | 'growth-only';
      needKgDa: number; applyKgDa: number; ureaKgDa: number; amsulKgDa: number;
    };

export const isAlmond = (crop: string) => /badem/.test(crop.toLocaleLowerCase('tr-TR'));

/** Azot dönemi bittikten sonra (Temmuz+) hesap gelecek sezonu gösterir. */
export const nitrogenSeason = (year: number, month: number) => (month >= 7 ? year + 1 : year);

function growthNitrogen(age: number) {
  if (age <= 3) return 7.3;
  if (age === 4) return 6.1;
  if (age === 5) return 5;
  if (age <= 15) return 4.5;
  return 3.75; // tablo 25 yaşa kadar; daha yaşlı bahçede son değer korunur
}

/** Dekara iç badem verimi; giriş geçersizse null. */
export function toKernelYield(input: AlmondYieldInput | null): number | null {
  if (!input || !Number.isFinite(input.kgDa) || input.kgDa < 0) return null;
  let kernel = input.kgDa;
  if (input.kind === 'kabuklu') {
    const pct = input.kernelPct;
    if (pct === null || !Number.isFinite(pct) || pct < 10 || pct > 80) return null;
    kernel = (input.kgDa * pct) / 100;
  }
  return kernel <= MAX_KERNEL_YIELD ? kernel : null;
}

export function calculateAlmondNitrogen(input: {
  plantingYear: number | null; year: number; month: number; bearing: boolean | null; yieldInput: AlmondYieldInput | null;
}): AlmondNitrogen {
  const { plantingYear } = input;
  if (plantingYear === null || !Number.isInteger(plantingYear) || plantingYear < 1900 || plantingYear > input.year) return { status: 'no-age' };
  const season = nitrogenSeason(input.year, input.month);
  const age = season - plantingYear;
  if (age < 3) return { status: 'too-young', age, season };

  const own = toKernelYield(input.yieldInput);
  const growthOnly = own === null && (input.bearing === false || age < 6);
  const kernelYield = own ?? (growthOnly ? 0 : DEFAULT_KERNEL_YIELD);
  const needKgDa = growthNitrogen(age) + kernelYield * N_PER_KG_KERNEL;
  const applyKgDa = needKgDa / N_USE_EFFICIENCY;
  return {
    status: 'ok', age, season, kernelYield,
    yieldSource: own !== null ? 'user' : growthOnly ? 'growth-only' : 'default',
    needKgDa, applyKgDa, ureaKgDa: applyKgDa / UREA_N, amsulKgDa: applyKgDa / AMMONIUM_SULFATE_N,
  };
}
