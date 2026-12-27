// Tek yıllık ürünün verilerini toplar. Hava Open-Meteo'dan gelir (Supabase kotası harcamaz);
// son 10 yılın yağış ortalaması tarla konumu başına haftada bir hesaplanıp cihazda saklanır.
import { nitrogenTiming } from '../fertilizer-decision/fertilizerDecision';
import { fetchLatestFieldGrowthObservation } from '../phenology/services/fieldGrowthObservationAuthority.service';
import { isWorkableDay } from '../pusula/services/pusulaTodayBrief';
import { annualKindOf, cerealHarvest, cerealStageByCalendar, plantingCropOf, stageLabelOf } from './annualCrops';
import type { AnnualFacts, CerealStage } from './annualResults';

export type AnnualRef = {
  fieldId: string; crop: string; latitude: number | null; longitude: number | null;
  city?: string | null; irrigation?: 'irrigated' | 'rainfed' | 'partial' | null;
};

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

async function getJson(url: string) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Hava ${response.status}`);
    return await response.json();
  } finally { window.clearTimeout(timer); }
}

/** Arşivdeki günlük yağış: bu sezonun günleri ve önceki 10 sezonun aynı güne kadarki toplam ortalaması. */
type RainArchive = { at: number; season: string; current: Record<string, number>; normal: number[] };

async function rainArchive(lat: number, lon: number, seasonYear: number, today: Date): Promise<RainArchive> {
  const key = `tp_rain_archive_v1:${lat.toFixed(2)},${lon.toFixed(2)}`;
  const season = `${seasonYear}-10-01`;
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? 'null') as RainArchive | null;
    if (saved && saved.season === season && Date.now() - saved.at < WEEK) return saved;
  } catch { /* yeniden hesapla */ }
  const end = iso(new Date(today.getTime() - 3 * DAY));
  const j = await getJson(`https://archive-api.open-meteo.com/v1/archive?${new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4), start_date: `${seasonYear - 10}-10-01`, end_date: end < season ? season : end,
    daily: 'precipitation_sum', timezone: 'auto',
  })}`);
  const times: string[] = j?.daily?.time ?? [];
  const rain: unknown[] = j?.daily?.precipitation_sum ?? [];
  const current: Record<string, number> = {};
  const seasons = new Map<number, number[]>();
  times.forEach((date, i) => {
    const value = num(rain[i]);
    if (value === null) return;
    if (date >= season) { current[date] = value; return; }
    const y = Number(date.slice(0, 4)) - (date.slice(5) < '10-01' ? 1 : 0);
    const index = Math.round((Date.parse(date) - Date.parse(`${y}-10-01`)) / DAY);
    const list = seasons.get(y) ?? [];
    list[index] = value;
    seasons.set(y, list);
  });
  const full = [...seasons.values()].filter((list) => list.length >= 360);
  const normal: number[] = [];
  if (full.length >= 8) {
    let sum = 0;
    for (let i = 0; i < 365; i += 1) { sum += full.reduce((s, list) => s + (list[i] ?? 0), 0) / full.length; normal.push(Math.round(sum * 10) / 10); }
  }
  const value: RainArchive = { at: Date.now(), season, current, normal };
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* depolama kapalı */ }
  return value;
}

function observedStage(raw: string, canonical: string | null): CerealStage | null {
  const text = raw.toLocaleLowerCase('tr-TR');
  if (/sapa kalk/.test(text)) return 'jointing';
  if (/kardeşlen/.test(text)) return 'tillering';
  const map: Record<string, CerealStage> = {
    pre_sowing: 'sowing', establishment: 'sowing', reproductive: 'heading', flowering: 'heading', maturation: 'filling', harvest_window: 'harvest', post_harvest: 'fallow',
  };
  return canonical ? map[canonical] ?? null : null;
}

export async function collectAnnualFacts(ref: AnnualRef, today = new Date()): Promise<AnnualFacts | null> {
  const kind = annualKindOf(ref.crop);
  if (!kind) return null;
  const { latitude: lat, longitude: lon } = ref;
  const located = lat !== null && lon !== null;
  const month = today.getMonth() + 1;
  const seasonYear = month >= 10 ? today.getFullYear() : today.getFullYear() - 1;
  const seasonStart = `${seasonYear}-10-01`;
  const todayIso = iso(today);

  const [weatherR, archiveR, observedR] = await Promise.allSettled([
    located ? getJson(`https://api.open-meteo.com/v1/forecast?${new URLSearchParams({
      latitude: lat.toFixed(4), longitude: lon.toFixed(4), past_days: '14', forecast_days: '8', timezone: 'auto', wind_speed_unit: 'kmh',
      daily: 'temperature_2m_min,temperature_2m_max,temperature_2m_mean,precipitation_sum,wind_speed_10m_max',
      hourly: 'soil_temperature_6cm',
    })}`) : Promise.reject(new Error('konum yok')),
    located ? rainArchive(lat, lon, seasonYear, today) : Promise.reject(new Error('konum yok')),
    kind === 'cereal' ? fetchLatestFieldGrowthObservation(ref.fieldId, today) : Promise.resolve(null),
  ]);
  const weather = weatherR.status === 'fulfilled' ? weatherR.value : null;
  const archive = archiveR.status === 'fulfilled' ? archiveR.value : null;
  const observed = observedR.status === 'fulfilled' ? observedR.value : null;

  const d = weather?.daily ?? {};
  const daily = ((d.time ?? []) as string[]).map((date, i) => ({
    date, tmin: num(d.temperature_2m_min?.[i]), tmax: num(d.temperature_2m_max?.[i]), mean: num(d.temperature_2m_mean?.[i]),
    rain: num(d.precipitation_sum?.[i]), windMax: num(d.wind_speed_10m_max?.[i]), gustMax: null,
  }));
  const past = daily.filter((x) => x.date < todayIso);
  const next = daily.filter((x) => x.date >= todayIso).slice(0, 7)
    .map((x) => ({ date: x.date, tmin: x.tmin, rain: x.rain, workable: isWorkableDay(x) }));
  const lastMeans = past.slice(-3).map((x) => x.mean).filter((v): v is number => v !== null);

  // Arşiv birkaç gün geriden gelir; son günler tahmin servisinin gerçekleşen değerleriyle tamamlanır.
  let rain: AnnualFacts['rain'] = null;
  if (archive) {
    const all = { ...archive.current };
    past.forEach((x) => { if (x.date >= seasonStart && x.rain !== null) all[x.date] = x.rain; });
    const elapsed = Math.round((Date.parse(todayIso) - Date.parse(seasonStart)) / DAY);
    const known = Object.keys(all).filter((date) => date < todayIso).length;
    if (elapsed > 0 && known >= elapsed - 2) rain = {
      total: Object.entries(all).reduce((s, [date, v]) => (date < todayIso ? s + v : s), 0),
      normal: archive.normal[Math.min(364, elapsed - 1)] ?? null, since: '1 Ekim’den',
    };
  }

  const crop = plantingCropOf(ref.crop);
  const hours: string[] = weather?.hourly?.time ?? [];
  const soilValues = hours.map((time, i) => ({ time, v: num(weather?.hourly?.soil_temperature_6cm?.[i]) }))
    .filter((x) => x.v !== null && x.time.slice(0, 10) >= iso(new Date(today.getTime() - 2 * DAY)) && x.time.slice(0, 10) < todayIso);
  const soilTemp = soilValues.length >= 24 ? soilValues.reduce((s, x) => s + x.v!, 0) / soilValues.length : null;

  const recorded = observed && observed.ageDays !== null && observed.ageDays >= 0 && observed.ageDays <= 45
    ? observedStage(observed.rawStage, observed.canonicalStage) : null;
  const stageKey = kind === 'cereal' ? recorded ?? cerealStageByCalendar(ref.city, today) : null;
  const timing = nitrogenTiming(ref.crop, month, lat, lon, ref.irrigation === 'rainfed');
  if (!weather && !archive && !stageKey) return null;

  return {
    kind, crop: ref.crop, barley: /^arpa/i.test(ref.crop.trim()),
    stage: stageKey ? { key: stageKey, label: stageLabelOf(stageKey), fromRecord: Boolean(recorded) } : null,
    rain,
    recent: past.length >= 14 ? {
      wetDays: past.slice(-14).filter((x) => (x.rain ?? 0) >= 1 && x.mean !== null && x.mean >= 4 && x.mean <= 25).length,
      mean3: lastMeans.length === 3 ? lastMeans.reduce((s, v) => s + v, 0) / 3 : null,
    } : null,
    soil: crop ? { tempC: soilTemp, minC: crop.minSoilC, months: crop.months } : null,
    feed: timing ? { step: timing.step, label: timing.label, monthsUntil: timing.monthsUntil } : null,
    harvest: kind === 'cereal' ? cerealHarvest(ref.city, today) : null,
    frostSensitive: crop ? crop.frostSensitive : kind === 'vegetable',
    rainfed: ref.irrigation === 'rainfed',
    next,
  };
}
