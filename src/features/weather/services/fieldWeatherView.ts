import { DELTA_T_LIMIT, deltaT } from '../../spray-decision/deltaT';
// Hava ekranının tek bakışta okunan özeti. Yalnız gerçek tahmin değerlerini kullanır; eksik veri uydurulmaz.
import type { WeatherForecastDay } from '../../../types';
import {
  buildHourlySprayPlan, formatForecastHour, isHourlySprayForecastFresh, localForecastDay, screenedHour,
  type HourlySprayForecast, type SprayHour, type SprayWindow,
} from './hourlySprayForecast.ts';

const HOUR = 3600000;
export type WeatherTone = 'ok' | 'watch' | 'bad' | 'info';
export type WeatherTask = { tone: WeatherTone; value: string; sub: string };

/** Şu anki saat dilimi; tahmin bu saati kapsamıyorsa null. */
export function hourAt(data: HourlySprayForecast | null | undefined, now: number): SprayHour | null {
  return data?.hours.find((h) => h.time <= now && now < h.time + HOUR) ?? null;
}

export function nextHours(data: HourlySprayForecast | null | undefined, now: number, count = 24): SprayHour[] {
  return (data?.hours ?? []).filter((h) => h.time + HOUR > now).slice(0, count);
}

/** Her saat için ilaçlama ön elemesi: tek başına kalan saat işlem için sayılmaz. */
export function sprayFlags(data: HourlySprayForecast | null | undefined, hours: SprayHour[]): boolean[] {
  const all = data?.hours ?? [];
  const ok = hours.map((h) => {
    const at = all.indexOf(h);
    return at >= 0 && screenedHour(h, all.slice(at + 1, at + 3));
  });
  return ok.map((v, i) => v && (ok[i - 1] === true || ok[i + 1] === true));
}

const DIRECTIONS = ['Kuzeyden', 'Kuzeydoğudan', 'Doğudan', 'Güneydoğudan', 'Güneyden', 'Güneybatıdan', 'Batıdan', 'Kuzeybatıdan'];
export function windFrom(deg: number | null | undefined): string | null {
  if (deg === null || deg === undefined || !Number.isFinite(deg)) return null;
  return DIRECTIONS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export function weatherCodeText(code: number | null | undefined): string | null {
  if (code === null || code === undefined) return null;
  if (code === 0) return 'Açık';
  if (code <= 2) return 'Parçalı bulutlu';
  if (code === 3) return 'Kapalı';
  if (code === 45 || code === 48) return 'Sisli';
  if (code >= 51 && code <= 57) return 'Çisenti';
  if (code >= 61 && code <= 67) return 'Yağmurlu';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Karlı';
  if (code >= 80 && code <= 82) return 'Sağanak yağışlı';
  if (code >= 95) return 'Gök gürültülü';
  return null;
}

/** Eski tahmin gece yarısını geçince dün "Bugün" diye görünmesin. */
export function fromToday(days: WeatherForecastDay[], today: string): WeatherForecastDay[] {
  return days.filter((d) => !/^\d{4}-\d{2}-\d{2}/.test(String(d?.date ?? '')) || d.date.slice(0, 10) >= today);
}

export function dayName(date: string, today: string): string {
  const day = date.slice(0, 10);
  if (day === today) return 'Bugün';
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  if (day === next.toISOString().slice(0, 10)) return 'Yarın';
  return new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
}

export type SprayBlock = 'missing' | 'rain' | 'wind' | 'cold' | 'hot' | 'dry' | 'calm' | 'rainSoon' | 'short';
const BLOCK_TEXT: Record<SprayBlock, string> = {
  missing: 'Saatlik veri eksik', rain: 'Yağış ihtimali var', wind: 'Rüzgâr sert', cold: 'Hava soğuk, 10°C altı', hot: 'Hava sıcak, 28°C üstü',
  dry: 'Hava çok kuru, damla kurur', calm: 'Rüzgâr çok hafif, ilaç asılı kalır', rainSoon: 'Ardından yağış geliyor', short: 'Uygun saatler çok kısa',
};

function ownBlock(h: SprayHour): SprayBlock | null {
  if (h.windKmh === null || h.gustKmh === null || h.rainChance === null || h.rainMm === null || h.temperatureC === null || h.humidity === null) return 'missing';
  if (h.rainMm >= 0.2 || h.rainChance >= 25) return 'rain';
  if (h.windKmh > 15 || h.gustKmh > 20) return 'wind';
  if (h.temperatureC < 10) return 'cold';
  if (h.temperatureC > 28) return 'hot';
  if ((deltaT(h.temperatureC, h.humidity) ?? 0) > DELTA_T_LIMIT) return 'dry';
  if (h.windKmh < 5) return 'calm';
  return null;
}

function mainBlocker(hours: SprayHour[]): string {
  const count = new Map<SprayBlock, number>();
  hours.forEach((h) => { const b = ownBlock(h) ?? 'short'; count.set(b, (count.get(b) ?? 0) + 1); });
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'short';
  return BLOCK_TEXT[top];
}

export type SprayDayHour = SprayHour & { block: SprayBlock | null };
export type SprayDayView = { key: string; hours: SprayDayHour[]; windows: SprayWindow[]; reason: string | null };

/** Bir günün kalan gündüz saatleri: hangisi uygun, uygun değilse neden. Pencereler asıl ilaçlama planından gelir. */
export function sprayDay(data: HourlySprayForecast | null | undefined, now: number, offset: 0 | 1): SprayDayView | null {
  if (!data?.hours.length || !isHourlySprayForecastFresh(data, now)) return null;
  const todayKey = localForecastDay(now, data.timezone);
  const start = offset === 0 ? now : data.hours.find((h) => h.time > now && localForecastDay(h.time, data.timezone) !== todayKey)?.time;
  if (start === undefined) return null;
  const key = localForecastDay(start, data.timezone);
  const windows = buildHourlySprayPlan(offset === 0 ? data : { ...data, updatedAt: start }, start).windows;
  const hours = data.hours
    .filter((h) => h.time >= start && h.isDay === true && localForecastDay(h.time, data.timezone) === key)
    .map((h): SprayDayHour => {
      if (windows.some((w) => h.time >= w.from && h.time < w.to)) return { ...h, block: null };
      const at = data.hours.findIndex((x) => x.time === h.time);
      return { ...h, block: ownBlock(h) ?? (screenedHour(h, data.hours.slice(at + 1, at + 3)) ? 'short' : 'rainSoon') };
    });
  return { key, hours, windows, reason: windows.length || !hours.length ? null : mainBlocker(hours) };
}

export function sprayTask(data: HourlySprayForecast | null | undefined, now: number): WeatherTask {
  if (!data?.hours.length) return { tone: 'info', value: 'Veri bekleniyor', sub: 'Saatlik tahmin gelince görünür' };
  if (!isHourlySprayForecastFresh(data, now)) return { tone: 'info', value: 'Tahmin eskidi', sub: 'Yenile düğmesine bas' };
  const range = (w: { from: number; to: number }) => `${formatForecastHour(w.from, data.timezone)}–${formatForecastHour(w.to, data.timezone)}`;

  const today = buildHourlySprayPlan(data, now).windows[0];
  if (today) return { tone: 'ok', value: range(today), sub: `Bugün · rüzgâr en çok ${Math.round(today.maxWindKmh)}` };

  const todayKey = localForecastDay(now, data.timezone);
  const start = data.hours.find((h) => h.time > now && localForecastDay(h.time, data.timezone) !== todayKey)?.time;
  const tomorrow = start ? buildHourlySprayPlan({ ...data, updatedAt: start }, start).windows[0] : undefined;
  const left = data.hours.filter((h) => h.time >= now && h.isDay === true && localForecastDay(h.time, data.timezone) === todayKey);
  const why = left.length >= 2 ? mainBlocker(left) : null;
  if (tomorrow) return { tone: 'watch', value: `Yarın ${range(tomorrow)}`, sub: why ? `Bugün olmaz: ${why.toLocaleLowerCase('tr-TR')}` : 'Bugün gündüz saati kalmadı' };
  if (why) return { tone: 'bad', value: 'Uygun saat yok', sub: why };
  const next = data.hours.filter((h) => start !== undefined && h.time >= start && h.isDay === true);
  return next.length >= 2
    ? { tone: 'bad', value: 'Yarın da uygun değil', sub: mainBlocker(next) }
    : { tone: 'info', value: 'Bugün bitti', sub: 'Yarının saatleri henüz yok' };
}

/** İçinde bulunulan ya da ilk gelecek gecenin en soğuk saati. */
export function nightLow(data: HourlySprayForecast | null | undefined, now: number): { temp: number; time: number } | null {
  let low: { temp: number; time: number } | null = null;
  let started = false;
  for (const h of nextHours(data, now, 48)) {
    if (h.isDay === false) {
      started = true;
      if (h.temperatureC !== null && (low === null || h.temperatureC < low.temp)) low = { temp: h.temperatureC, time: h.time };
    } else if (started) break;
  }
  return low;
}

export function frostTask(data: HourlySprayForecast | null | undefined, now: number, dailyMin: number | null, modelMin: number | null = null): WeatherTask {
  const night = nightLow(data, now);
  const temp = night?.temp ?? dailyMin;
  if (temp === null || temp === undefined) return { tone: 'info', value: 'Veri bekleniyor', sub: 'Gece sıcaklığı gelmedi' };
  const shown = Math.round(temp) === 0 ? 0 : Math.round(temp);
  const sub = night && data ? `En soğuk ${formatForecastHour(night.time, data.timezone)} civarı` : 'Günün en düşüğü';
  if (temp <= 0) return { tone: 'bad', value: `${shown}°C · don var`, sub };
  // Saatlik tahmin sıfırın üstünde olsa da başka bir model don gösteriyorsa susma.
  if (modelMin !== null && modelMin <= 0) return { tone: 'bad', value: `${shown}°C · don riski`, sub: `Bir model ${Math.round(modelMin) === 0 ? 0 : Math.round(modelMin)}°C gösteriyor` };
  if (temp <= 3) return { tone: 'watch', value: `${shown}°C · kırağı olabilir`, sub };
  return { tone: 'ok', value: `${shown}°C · don yok`, sub };
}

/** Gecenin düştüğü gün için modellerin en düşük değeri. */
export function coldestModel(sources: Array<{ forecast: WeatherForecastDay[] }>, day: string): number | null {
  const mins = sources.flatMap((x) => x.forecast).filter((d) => d.date.slice(0, 10) === day && d.tempMin !== null).map((d) => d.tempMin as number);
  return mins.length ? Math.min(...mins) : null;
}

export function rainTask(days: WeatherForecastDay[], today: string): WeatherTask {
  const known = days.filter((d) => d.precipitation !== null || d.precipitationProbability !== null);
  if (!known.length) return { tone: 'info', value: 'Veri bekleniyor', sub: 'Günlük tahmin gelmedi' };
  const wet = known.find((d) => (d.precipitation ?? 0) >= 1 || (d.precipitationProbability ?? 0) >= 50);
  const total = known.reduce((t, d) => t + (d.precipitation ?? 0), 0);
  if (!wet) return { tone: 'ok', value: 'Beklenmiyor', sub: `Önümüzdeki ${known.length} gün` };
  const name = dayName(wet.date, today);
  const amount = wet.precipitation !== null ? `${wet.precipitation.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mm` : `%${Math.round(wet.precipitationProbability ?? 0)}`;
  return { tone: name === 'Bugün' ? 'bad' : 'watch', value: `${name} ${amount}`, sub: `${known.length} günde toplam ${total.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mm` };
}

export function windTask(data: HourlySprayForecast | null | undefined, now: number): WeatherTask {
  let top: SprayHour | null = null;
  for (const h of nextHours(data, now, 12)) {
    if (h.windKmh !== null && (top === null || h.windKmh > (top.windKmh ?? 0))) top = h;
  }
  if (!top || top.windKmh === null || !data) return { tone: 'info', value: 'Veri bekleniyor', sub: 'Saatlik rüzgâr gelmedi' };
  const gust = top.gustKmh !== null ? ` · ani ${Math.round(top.gustKmh)}` : '';
  return {
    tone: top.windKmh >= 30 ? 'bad' : top.windKmh > 15 || (top.gustKmh ?? 0) > 20 ? 'watch' : 'ok',
    value: `${Math.round(top.windKmh)} km/sa`,
    sub: `En sert ${formatForecastHour(top.time, data.timezone)}${gust}`,
  };
}
