// Gökyüzü sahnesinin kararı: hava türü + günün vakti. Tahmin yoksa sade gündüz/gece gösterilir.
export type SkyKind = 'clear' | 'partly' | 'cloudy' | 'rain' | 'heavy' | 'storm' | 'snow' | 'fog';
export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

export function skyKind(condition: string | null | undefined): SkyKind {
  const v = String(condition ?? '').toLocaleLowerCase('tr-TR');
  if (/gürült|fırt|şimş|storm|thunder/.test(v)) return 'storm';
  if (/kar|snow/.test(v)) return 'snow';
  if (/sis|fog|mist/.test(v)) return 'fog';
  if (/sağanak|kuvvetli yağ|shower|heavy/.test(v)) return 'heavy';
  if (/yağ|çise|rain|drizzle/.test(v)) return 'rain';
  if (/parçalı|az bulut|partly/.test(v)) return 'partly';
  if (/açık|güneş|clear|sun/.test(v)) return 'clear';
  return v.trim() ? 'cloudy' : 'partly';
}

/** Tarlanın yerine göre güneşin doğuş ve batışı (NOAA yaklaşık formülü), UTC dakika. */
export function sunTimesUtc(lat: number, lng: number, date: Date): { rise: number; set: number } | null {
  const rad = Math.PI / 180;
  const doy = Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000) + 1;
  const g = (2 * Math.PI / 365) * (doy - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cos = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  if (!Number.isFinite(cos) || cos < -1 || cos > 1) return null;
  const ha = Math.acos(cos) / rad;
  return { rise: 720 - 4 * (lng + ha) - eq, set: 720 - 4 * (lng - ha) - eq };
}

export function skyPhase(center: { latitude: number; longitude: number } | null | undefined, now: Date): SkyPhase {
  // Konum yoksa Türkiye'nin ortası.
  const sun = sunTimesUtc(center?.latitude ?? 39, center?.longitude ?? 35, now);
  if (!sun) return 'day';
  const minute = now.getUTCHours() * 60 + now.getUTCMinutes();
  const diff = (a: number, b: number) => ((((a - b) % 1440) + 2160) % 1440) - 720;
  const fromRise = diff(minute, sun.rise); const fromSet = diff(minute, sun.set);
  if (Math.abs(fromRise) <= 35) return 'dawn';
  if (Math.abs(fromSet) <= 35) return 'dusk';
  return fromRise > 0 && fromSet < 0 ? 'day' : 'night';
}
