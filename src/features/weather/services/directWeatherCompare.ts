// Sunucu (weather-compare) Open-Meteo günlük kotasına takılınca aynı üç modeli doğrudan cihazdan çeker.
// Open-Meteo'nun ücretsiz kotası IP başına sayılır; Supabase sunucularının IP'si başka projelerle
// paylaşıldığı için sunucu tarafı kota erken dolabiliyor. Cihazın kendi IP'si ayrı kotaya sahiptir.
import type { WeatherForecastDay, WeatherProviderResult } from '../../../types';

const MODELS: Array<{ name: string; endpoint: string }> = [
  { name: 'ECMWF', endpoint: 'https://api.open-meteo.com/v1/ecmwf' },
  { name: 'GFS', endpoint: 'https://api.open-meteo.com/v1/gfs' },
  { name: 'DWD ICON', endpoint: 'https://api.open-meteo.com/v1/dwd-icon' },
];

const CACHE_KEY = 'tp_direct_weather_v1';
const CACHE_MS = 60 * 60 * 1000;

const num = (v: unknown) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function conditionText(code: number | null) {
  if (code === null) return 'Bilinmiyor';
  if (code === 0) return 'Güneşli';
  if (code === 1 || code === 2) return 'Parçalı Bulutlu';
  if (code === 3) return 'Kapalı';
  if (code === 45 || code === 48) return 'Sisli';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Çisenti';
  if ([61, 63, 65, 66, 67].includes(code)) return 'Yağmurlu';
  if ([71, 73, 75, 77].includes(code)) return 'Karlı';
  if ([80, 81, 82].includes(code)) return 'Sağanak Yağışlı';
  if ([85, 86].includes(code)) return 'Kar Sağanaklı';
  if ([95, 96, 99].includes(code)) return 'Gök Gürültülü';
  return 'Değişken';
}

function median(values: Array<number | null>) {
  const list = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (!list.length) return null;
  const m = Math.floor(list.length / 2);
  const v = list.length % 2 ? list[m] : (list[m - 1] + list[m]) / 2;
  return Number(v.toFixed(1));
}

async function fetchModel(name: string, endpoint: string, lat: number, lon: number): Promise<WeatherProviderResult | null> {
  const url = new URL(endpoint);
  url.searchParams.set('latitude', lat.toFixed(3));
  url.searchParams.set('longitude', lon.toFixed(3));
  url.searchParams.set('timezone', 'Europe/Istanbul');
  url.searchParams.set('forecast_days', '5');
  url.searchParams.set('wind_speed_unit', 'kmh');
  url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max');
  url.searchParams.set('hourly', 'relative_humidity_2m');
  try {
    const res = await fetch(url.toString());
    if (!res.ok) return null;
    const data = await res.json();
    const d = data?.daily;
    if (!Array.isArray(d?.time)) return null;
    const hum = (date: string) => {
      const times: string[] = data?.hourly?.time ?? [];
      const vals = times.map((t, i) => (t.startsWith(date) ? num(data.hourly.relative_humidity_2m?.[i]) : null)).filter((v): v is number => v !== null);
      return vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : null;
    };
    const forecast: WeatherForecastDay[] = d.time.slice(0, 5).map((date: string, i: number) => ({
      date,
      tempMax: num(d.temperature_2m_max?.[i]),
      tempMin: num(d.temperature_2m_min?.[i]),
      condition: conditionText(num(d.weather_code?.[i])),
      precipitationProbability: num(d.precipitation_probability_max?.[i]),
      precipitation: num(d.precipitation_sum?.[i]),
      humidity: hum(date),
      windSpeed: num(d.wind_speed_10m_max?.[i]),
    }));
    return forecast.length ? ({ name, forecast } as WeatherProviderResult) : null;
  } catch {
    return null;
  }
}

export async function fetchDirectWeatherCompare(lat: number, lon: number): Promise<{ forecast: WeatherForecastDay[]; providers: WeatherProviderResult[] } | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  try {
    const cached = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? 'null');
    if (cached?.key === key && Date.now() - Number(cached.at) < CACHE_MS) return cached.value;
  } catch { /* önbellek isteğe bağlı */ }

  const results = await Promise.all(MODELS.map((m) => fetchModel(m.name, m.endpoint, lat, lon)));
  const providers = results.filter((p): p is WeatherProviderResult => p !== null);
  if (!providers.length) return null;
  const forecast: WeatherForecastDay[] = providers[0].forecast.map((day, i) => {
    const days = providers.map((p) => (p.forecast as WeatherForecastDay[])[i]).filter(Boolean);
    const conditions = days.map((x) => x.condition);
    const top = conditions.sort((a, b) => conditions.filter((c) => c === b).length - conditions.filter((c) => c === a).length)[0];
    return {
      date: day.date,
      tempMax: median(days.map((x) => x.tempMax)),
      tempMin: median(days.map((x) => x.tempMin)),
      condition: top ?? day.condition,
      precipitationProbability: median(days.map((x) => x.precipitationProbability)),
      precipitation: median(days.map((x) => x.precipitation)),
      humidity: median(days.map((x) => x.humidity)),
      windSpeed: median(days.map((x) => x.windSpeed)),
    };
  });
  const value = { forecast, providers };
  try { window.localStorage.setItem(CACHE_KEY, JSON.stringify({ key, at: Date.now(), value })); } catch { /* yoksay */ }
  return value;
}
