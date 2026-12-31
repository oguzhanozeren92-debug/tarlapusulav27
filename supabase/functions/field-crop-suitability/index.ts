import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.112.4';
import {
  almondRequirements, BLOOM_KEYS, CROPS, cropFor, rankVarieties, screen, waterOf,
  type Climate, type Requirement, type SeasonRow, type Water,
} from './suitability.ts';
import { longTerm, recentMonths, type Day, type LongTerm, type RecentMonth } from './climate.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const POWER = 'https://power.larc.nasa.gov/api/temporal/climatology/point';
const POWER_DAILY = 'https://power.larc.nasa.gov/api/temporal/daily/point';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = [31, 28.2425, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const YEARS = 5;
const CACHE_KIND = 'suitability';
const WARNINGS = [
  'Ön değerlendirmedir; verim tahmini veya ekim/dikim tavsiyesi değildir.',
  'Toprak derinliği, drenaj, tuzluluk, hastalık ve pazar durumu puana dahil değildir.',
  'Toprak pH değeri 250 m çözünürlüklü tahmindir; laboratuvar analizi esas alınmalıdır.',
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const finite = (v: unknown) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > -900 ? n : null;
};
async function getJson(url: URL | string, init: RequestInit = {}, ms = 25_000) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(`HTTP ${res.status}`);
  return body;
}

function location(field: any) {
  const lat = finite(field.parcel_centroid_lat ?? field.latitude);
  const lon = finite(field.parcel_centroid_lng ?? field.longitude);
  if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon, source: field.parcel_centroid_lat != null ? 'parcel_centroid' : 'field_coordinates' };
}

/** NASA POWER 1991–2020 aylık ortalamaları. Izgara kaba olduğu için sıcaklık, tarla ile ızgara arasındaki
 *  rakım farkına göre düzeltilir (100 m'de 0,65 °C). */
async function normals(lat: number, lon: number, elevationM: number | null) {
  const u = new URL(POWER);
  u.search = new URLSearchParams({ parameters: 'T2M,PRECTOTCORR', community: 'AG', longitude: String(lon), latitude: String(lat), format: 'JSON', start: '1991', end: '2020' }).toString();
  const payload = await getJson(u);
  const p = payload?.properties?.parameter;
  const gridM = finite(payload?.geometry?.coordinates?.[2]);
  const shift = elevationM === null || gridM === null ? 0 : (gridM - elevationM) * 0.0065;
  const temps = MONTHS.map((m) => finite(p?.T2M?.[m]));
  const rain = MONTHS.map((m) => finite(p?.PRECTOTCORR?.[m]));
  return {
    monthlyC: temps.some((x) => x === null) ? null : temps.map((x) => r1(x! + shift)),
    annualRainMm: rain.some((x) => x === null) ? null : rain.reduce<number>((s, x, i) => s + x! * DAYS[i], 0),
  };
}

/** NASA POWER günlük; sıcaklık rakım farkına göre düzeltilir. Bu yıl ve uzun yıllar aynı kaynaktan gelir ki karşılaştırma tutarlı olsun. */
async function powerDays(lat: number, lon: number, elevationM: number | null, start: string, end: string) {
  const u = new URL(POWER_DAILY);
  u.search = new URLSearchParams({ parameters: 'T2M,T2M_MIN,T2M_MAX,PRECTOTCORR', community: 'AG', longitude: String(lon), latitude: String(lat), format: 'JSON', start: start.replaceAll('-', ''), end: end.replaceAll('-', '') }).toString();
  const payload = await getJson(u, {}, 60_000);
  const p = payload?.properties?.parameter;
  if (!p?.T2M || !p?.PRECTOTCORR) throw new Error('NASA POWER günlük veri boş');
  const gridM = finite(payload?.geometry?.coordinates?.[2]);
  const shift = elevationM === null || gridM === null ? 0 : (gridM - elevationM) * 0.0065;
  const t = (v: unknown) => { const n = finite(v); return n === null ? null : n + shift; };
  const days: Day[] = Object.keys(p.T2M).sort().map((k) => ({
    date: `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`, mean: t(p.T2M[k]), min: t(p.T2M_MIN?.[k]), max: t(p.T2M_MAX?.[k]), rain: finite(p.PRECTOTCORR[k]),
  }));
  return { days, adjusted: shift !== 0 };
}

/** Uzun yıllar yılda bir, son 12 ay beş günde bir yenilenir; ikisi de tarla başına saklanır (kota). */
async function loadClimate(service: any, field: any, l: { lat: number; lon: number }): Promise<{ longTerm: LongTerm | null; recent: RecentMonth[] }> {
  const now = new Date();
  const year = now.getUTCFullYear();
  const elevation = finite(field.terrain?.elevation_m);
  const place = `${l.lat.toFixed(4)},${l.lon.toFixed(4)}|${elevation ?? ''}`;
  const cached = async <T>(kind: string, key: string, make: () => Promise<T | null>): Promise<T | null> => {
    const { data: hit } = await service.from('bloom_cache').select('cache_key,data').eq('field_id', field.id).eq('kind', kind).maybeSingle();
    if (hit?.cache_key === key) return hit.data;
    try {
      const data = await make();
      if (data) await service.from('bloom_cache').upsert({ field_id: field.id, kind, cache_key: key, data, updated_at: now.toISOString() });
      return data;
    } catch (e) {
      console.warn('[field-crop-suitability]', kind, String(e));
      return null;
    }
  };
  const from = `${year - 1}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const [long, recent] = await Promise.all([
    cached('climate_long', `v1|${year}|${place}`, async () => {
      const { days, adjusted } = await powerDays(l.lat, l.lon, elevation, '1991-01-01', `${year - 1}-12-31`);
      return longTerm(days, { normalFrom: 1991, normalTo: 2020, elevationAdjusted: adjusted });
    }),
    cached('climate_recent', `v1|${Math.floor(now.getTime() / (5 * 86_400_000))}|${place}`, async () => {
      const months = recentMonths((await powerDays(l.lat, l.lon, elevation, from, now.toISOString().slice(0, 10))).days);
      return months.length ? months : null;
    }),
  ]);
  return { longTerm: long, recent: recent ?? [] };
}

const utah = (t: number) => (t <= 1.4 ? 0 : t <= 2.4 ? 0.5 : t <= 9.1 ? 1 : t <= 12.4 ? 0.5 : t <= 15.9 ? 0 : t <= 18 ? -0.5 : -1);
const gdh = (t: number) => (t <= 4.5 ? 0 : Math.min(t, 25) - 4.5);
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Son 5 tam yılın saatlik sıcaklığından: aylık ortalama, kış dibi, soğuklama ve Ekim–Haziran günlük dizileri. */
async function recentYears(lat: number, lon: number, startYear: number, offsetC: number) {
  const u = new URL(ARCHIVE);
  u.search = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), start_date: `${startYear - YEARS}-10-01`, end_date: `${startYear}-09-30`, hourly: 'temperature_2m', timezone: 'auto',
  }).toString();
  const h = (await getJson(u)).hourly;
  if (!Array.isArray(h?.time) || !Array.isArray(h?.temperature_2m)) throw new Error('Open-Meteo boş');
  const byDay = new Map<string, { n: number; sum: number; cu: number; gdh: number; min: number }>();
  h.time.forEach((time: string, i: number) => {
    const raw = finite(h.temperature_2m[i]);
    if (raw === null) return;
    const date = time.slice(0, 10);
    const d = byDay.get(date) ?? { n: 0, sum: 0, cu: 0, gdh: 0, min: Infinity };
    // Bakı düzeltmesi yalnız çiçeklenme hesabında; en düşük ve ortalama ham kalır.
    d.n++; d.sum += raw; d.cu += utah(raw + offsetC); d.gdh += gdh(raw + offsetC); d.min = Math.min(d.min, raw);
    byDay.set(date, d);
  });
  const month = Array.from({ length: 12 }, () => ({ n: 0, sum: 0 }));
  const seasons: SeasonRow[] = [];
  for (let y = startYear - YEARS; y < startYear; y++) seasons.push({ start_year: y, days: [] });
  for (const [date, d] of [...byDay].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (d.n < 20) continue;
    const m = Number(date.slice(5, 7));
    month[m - 1].n += d.n; month[m - 1].sum += d.sum;
    if (m >= 7 && m <= 9) continue;
    const y = Number(date.slice(0, 4)) - (m >= 10 ? 0 : 1);
    seasons.find((s) => s.start_year === y)?.days.push({ md: date.slice(5), cu: r1(d.cu * (24 / d.n)), gdh: r1(d.gdh * (24 / d.n)), min: r1(d.min) });
  }
  const full = seasons.filter((s) => s.days.length > 250);
  if (!full.length || month.some((x) => !x.n)) throw new Error('Open-Meteo eksik');
  return {
    monthlyC: month.map((x) => r1(x.sum / x.n)),
    winterMinsC: full.map((s) => Math.min(...s.days.map((d) => d.min))),
    winterChillCu: full.map((s) => Math.round(s.days.filter((d) => d.md >= '10-01' || d.md < '04-01').reduce((c, d) => Math.max(0, c + d.cu), 0))),
    seasons: full,
  };
}

async function soilPh(url: string, anon: string, auth: string, lat: number, lon: number) {
  const p = await getJson(`${url}/functions/v1/soilgrids`, {
    method: 'POST', headers: { Authorization: auth, apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ latitude: lat, longitude: lon }),
  }, 35_000);
  return finite(p?.properties?.ph?.topsoil0To30);
}

type Base = { climate: Climate; ph: number | null; seasons: SeasonRow[] };

/** İklim yılda bir değişir: tarla başına bir kez hesaplanır, sonuç saklanır (kota). */
async function loadBase(service: any, field: any, l: { lat: number; lon: number }, soilArgs: [string, string, string]): Promise<Base> {
  const now = new Date();
  const startYear = now.getUTCMonth() >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const aspect = finite(field.terrain?.aspect_deg);
  const offset = aspect === null || Number(field.terrain?.slope_percent ?? 0) < 5 ? 0 : aspect >= 112.5 && aspect <= 247.5 ? 0.5 : aspect >= 292.5 || aspect <= 67.5 ? -0.5 : 0;
  const key = `v2|${startYear}|${l.lat.toFixed(4)},${l.lon.toFixed(4)}|${offset}`;
  const { data: hit } = await service.from('bloom_cache').select('cache_key,data').eq('field_id', field.id).eq('kind', CACHE_KIND).maybeSingle();
  if (hit?.cache_key === key) return hit.data;

  const [n, y, s] = await Promise.allSettled([normals(l.lat, l.lon, finite(field.terrain?.elevation_m)), recentYears(l.lat, l.lon, startYear, offset), soilPh(...soilArgs, l.lat, l.lon)]);
  for (const x of [n, y, s]) if (x.status === 'rejected') console.warn('[field-crop-suitability]', String(x.reason));
  const recent = y.status === 'fulfilled' ? y.value : null;
  const base: Base = {
    climate: {
      monthlyC: recent?.monthlyC ?? (n.status === 'fulfilled' ? n.value.monthlyC : null),
      annualRainMm: n.status === 'fulfilled' ? n.value.annualRainMm : null,
      winterMinsC: recent?.winterMinsC ?? [],
      winterChillCu: recent?.winterChillCu ?? [],
    },
    ph: s.status === 'fulfilled' ? s.value : null,
    seasons: recent?.seasons ?? [],
  };
  // Eksik kaynakla hesaplanan sonuç saklanmaz; bir sonraki açılışta yeniden denenir.
  if (recent && base.climate.annualRainMm !== null && base.ph !== null) {
    const { error } = await service.from('bloom_cache').upsert({ field_id: field.id, kind: CACHE_KIND, cache_key: key, data: base, updated_at: new Date().toISOString() });
    if (error) console.warn('[field-crop-suitability] cache', error.message);
  }
  return base;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'Yalnız POST desteklenir.' }, 405);
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const url = Deno.env.get('SUPABASE_URL') ?? '';
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!auth || !url || !anon || !serviceKey) return json({ ok: false, error: 'Oturum veya sunucu bağlantısı eksik.' }, 401);
    const body = await req.json().catch(() => ({}));
    const fieldId = String(body?.field_id ?? body?.fieldId ?? '').trim();
    if (!fieldId) return json({ ok: false, error: 'field_id gerekli.' }, 400);

    const client = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: user, error: userError } = await client.auth.getUser();
    if (userError || !user.user) return json({ ok: false, error: 'Geçerli kullanıcı oturumu gerekli.' }, 401);
    const { data: field, error } = await client.from('fields')
      .select('id,name,crop,irrigation_status,terrain,latitude,longitude,parcel_centroid_lat,parcel_centroid_lng')
      .eq('id', fieldId).eq('user_id', user.user.id).maybeSingle();
    if (error) throw error;
    if (!field) return json({ ok: false, error: 'Tarla bulunamadı veya kullanıcıya ait değil.' }, 404);
    const l = location(field);
    if (!l) return json({ ok: true, status: 'unavailable', field_id: fieldId, missing_inputs: ['field_location'], production_authority: false });

    const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    if (body?.mode === 'climate') return json({ ok: true, field_id: fieldId, ...(await loadClimate(service, field, l)) });
    const base = await loadBase(service, field, l, [url, anon, auth]);
    const water = waterOf(field.irrigation_status);
    const cropInfo = (c: typeof CROPS[number]) => ({
      key: c.key, label: c.label, scientificName: c.scientificName, ecocropId: c.ecocropId, requirementsSource: 'FAO ECOCROP',
      sourceUrl: `https://ecocrop.apps.fao.org/ecocrop/srv/en/dataSheet?id=${c.ecocropId}`,
    });
    const common = {
      field_id: fieldId, field: { name: field.name ?? null, registeredCrop: field.crop ?? null }, location_source: l.source,
      input_authority: 'server-derived', client_supplied_coordinates_accepted: false, production_authority: false,
      evidence: {
        climate: { annualRainfallMm: base.climate.annualRainMm === null ? null : Math.round(base.climate.annualRainMm), source: 'Open-Meteo (son 5 yıl) + NASA POWER (1991–2020)' },
        soil: base.ph === null ? null : { source: 'SoilGrids', provider: 'ISRIC', spatialResolutionMeters: 250, ph0To30: base.ph },
      },
      warnings: WARNINGS, generated_at: new Date().toISOString(),
    };
    const supportedCrops = CROPS.map((c) => ({ key: c.key, label: c.label, scientificName: c.scientificName }));

    // Yayındaki eski sürümler için.
    if (body?.mode === 'compare_all') {
      const comparisons = CROPS.map((c) => ({ crop: cropInfo(c), screening: screen(c, base.climate, base.ph, water) }))
        .sort((a, b) => (b.screening.score ?? -1) - (a.screening.score ?? -1));
      return json({ ok: true, status: comparisons[0].screening.score === null ? 'partial' : 'ready', mode: 'compare_all', comparisons, supportedCrops, ...common });
    }

    const crop = cropFor(String(body?.crop ?? '').trim() || field.crop);
    const scoreFor = (c: typeof CROPS[number], w: Water) => {
      const x = screen(c, base.climate, base.ph, w);
      return { score: x.score, label: x.label, limit: x.limitingFactor?.label ?? null };
    };
    const alternatives = CROPS.filter((c) => c.suggest !== false && c.key !== crop?.key)
      .map((c) => ({ key: c.key, label: c.label, perennial: c.season === 'orchard' || c.season === 'evergreen', irrigated: scoreFor(c, 'irrigated'), rainfed: scoreFor(c, 'rainfed') }));

    // Çeşit: yalnız çeşit bazında ölçülmüş soğuklama değeri olan ürünlerde.
    const varieties: Record<string, unknown> = {};
    if (base.seasons.length) {
      const { data: reqs } = await service.from('bloom_requirements').select('crop_key,variety_key,chill_cu,heat_gdh,confidence');
      for (const [key, bloomKey] of Object.entries(BLOOM_KEYS)) {
        const measured = (reqs ?? []).filter((q: any) => q.crop_key === bloomKey && q.variety_key)
          .map((q: any): Requirement => ({ variety_key: q.variety_key, chill_cu: Number(q.chill_cu), heat_gdh: q.heat_gdh === null ? null : Number(q.heat_gdh), confidence: q.confidence }));
        const rows = bloomKey === 'badem' ? almondRequirements(measured) : measured;
        // Bütün çeşitlerin değeri aynıysa (kayısı) sıralama yanıltıcı olur.
        if (new Set(rows.map((q) => `${q.chill_cu}|${q.heat_gdh}|${q.offsetDays ?? 0}`)).size < 2) continue;
        varieties[key] = rankVarieties(bloomKey, rows, base.seasons, Number(finite(field.terrain?.frost_adjust_c) ?? 0));
      }
    }

    const extra = { water, alternatives, varieties, supportedCrops, ...common };
    if (!crop) return json({ ok: true, status: 'unsupported_crop', requestedCrop: field.crop ?? null, note: 'Bu ürün için kaynaklı iklim aralığı henüz eklenmedi.', ...extra });
    const screening = screen(crop, base.climate, base.ph, water);
    return json({ ok: true, status: screening.score === null ? 'partial' : 'ready', crop: cropInfo(crop), screening, ...extra });
  } catch (e) {
    console.error('[field-crop-suitability]', e instanceof Error ? e.message : e);
    return json({ ok: false, error: 'Ürün uygunluğu hazırlanamadı.', production_authority: false }, 502);
  }
});
