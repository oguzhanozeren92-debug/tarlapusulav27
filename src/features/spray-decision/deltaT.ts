// Delta T: kuru ve yaş termometre farkı. İlaç damlasının havada ne kadar çabuk kuruyacağını gösterir.
// Aralıklar OpenAgri WeatherService ile aynı (Apache-2.0): 2–8 uygun, 8–10 sınırda, 10 üstü uygun değil.
export const DELTA_T_IDEAL_MAX = 8;
export const DELTA_T_LIMIT = 10;

/** Yaş termometre sıcaklığı, Stull (2011) yaklaşımı; %5–99 nem ve −20–50 °C aralığında geçerlidir. */
export function wetBulbC(tempC: number, humidity: number) {
  const rh = Math.min(99, Math.max(5, humidity));
  return tempC * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(tempC + rh) - Math.atan(rh - 1.676331)
    + 0.00391838 * rh ** 1.5 * Math.atan(0.023101 * rh) - 4.686035;
}

export function deltaT(tempC: number | null | undefined, humidity: number | null | undefined) {
  if (tempC == null || humidity == null || !Number.isFinite(tempC) || !Number.isFinite(humidity)) return null;
  return Math.max(0, Math.round((tempC - wetBulbC(tempC, humidity)) * 10) / 10);
}
