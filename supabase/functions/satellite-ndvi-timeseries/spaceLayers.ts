// TarlaPusula · "Uzaydan" katmanları
// - NASA FIRMS (VIIRS) aktif yangın noktaları → firms_hotspots tablosu + yakın tarla bildirimi (cron)
// - Landsat 8-9 (Copernicus Data Space) termal yüzey sıcaklığı + NDVI, tarla ve çevresi (kullanıcı)
// - AlphaEarth (Google) yıllık uydu parmak izi: değişim + benzer tarlalar (kullanıcı)
// Kullanıcı rotası yalnız { action, field_id } kabul eder; geometri sunucudan okunur.
import { createClient } from 'npm:@supabase/supabase-js@2.112.4';
import { ANON_KEY, copernicusToken, matchesCronKey, SERVICE_KEY, SUPABASE_URL } from './env.ts';
import { historyDates, historyImage, historySeries, sameShape } from './history.ts';
import { fieldZones } from './zoneAction.ts';
import { alphaEarthForField, fieldYearVector, importTurkeyTiles, AEF_LATEST_YEAR, lastDebug } from './alphaearth.ts';
import { soilLayers } from './soil.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const STATISTICS_URL = 'https://sh.dataspace.copernicus.eu/statistics/v1';
const DAY = 86_400_000;
const TR_BOX = { minLat: 35.5, maxLat: 42.6, minLon: 25.4, maxLon: 45.0 };

type Geometry = { type: 'Polygon' | 'MultiPolygon'; coordinates: any };

// ───────────────────────── ortak yardımcılar ─────────────────────────
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const round = (v: number | null, d = 2) => (v === null ? null : Number(v.toFixed(d)));

function rawGeometry(value: any): Geometry | null {
  const g = value?.type === 'Feature' ? value.geometry : value;
  if (!g || !['Polygon', 'MultiPolygon'].includes(String(g.type)) || !Array.isArray(g.coordinates)) return null;
  return g as Geometry;
}
function points(value: unknown, out: Array<[number, number]> = []) {
  if (!Array.isArray(value)) return out;
  if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') { out.push([value[0], value[1]]); return out; }
  for (const c of value) points(c, out);
  return out;
}
function bbox(g: Geometry) {
  const p = points(g.coordinates);
  return {
    minLon: Math.min(...p.map((x) => x[0])), maxLon: Math.max(...p.map((x) => x[0])),
    minLat: Math.min(...p.map((x) => x[1])), maxLat: Math.max(...p.map((x) => x[1])),
  };
}
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
function directionTr(lat1: number, lon1: number, lat2: number, lon2: number) {
  const y = Math.sin((lon2 - lon1) * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180);
  const x = Math.cos(lat1 * Math.PI / 180) * Math.sin(lat2 * Math.PI / 180) -
    Math.sin(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.cos((lon2 - lon1) * Math.PI / 180);
  const deg = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  const i = Math.round(deg / 45) % 8;
  return {
    name: ['kuzey', 'kuzeydoğu', 'doğu', 'güneydoğu', 'güney', 'güneybatı', 'batı', 'kuzeybatı'][i],
    locative: ['kuzeyinde', 'kuzeydoğusunda', 'doğusunda', 'güneydoğusunda', 'güneyinde', 'güneybatısında', 'batısında', 'kuzeybatısında'][i],
  };
}

// ───────────────────────── NASA FIRMS ─────────────────────────
const FIRMS_BASE = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire';
const FIRMS_FEEDS = [
  { sat: 'NOAA-20', path: 'noaa-20-viirs-c2/csv/J1_VIIRS_C2' },
  { sat: 'NOAA-21', path: 'noaa-21-viirs-c2/csv/J2_VIIRS_C2' },
];
const firmsRegions = () => (Deno.env.get('FIRMS_REGIONS') || 'Europe,Russia_Asia').split(',').map((s) => s.trim()).filter(Boolean);

type Hotspot = {
  id: string; latitude: number; longitude: number; acquired_at: string;
  satellite: string; confidence: string | null; frp: number | null; daynight: string | null;
};

async function fetchFirmsFeed(sat: string, path: string, region: string, window = '48h') {
  const res = await fetch(`${FIRMS_BASE}/${path}_${region}_${window}.csv`);
  if (!res.ok) return { ok: false, status: res.status, rows: [] as Hotspot[], total: 0 };
  const text = await res.text();
  const lines = text.split('\n');
  const h = (lines[0] ?? '').trim().split(',');
  const ix = (k: string) => h.indexOf(k);
  const [iLat, iLon, iDate, iTime, iConf, iFrp, iDn] =
    ['latitude', 'longitude', 'acq_date', 'acq_time', 'confidence', 'frp', 'daynight'].map(ix);
  const rows: Hotspot[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const c = line.split(',');
    const lat = Number(c[iLat]); const lon = Number(c[iLon]);
    if (!(lat > TR_BOX.minLat && lat < TR_BOX.maxLat && lon > TR_BOX.minLon && lon < TR_BOX.maxLon)) continue;
    const time = String(c[iTime] ?? '').padStart(4, '0');
    const acquired = `${c[iDate]}T${time.slice(0, 2)}:${time.slice(2, 4)}:00Z`;
    if (!Number.isFinite(Date.parse(acquired))) continue;
    rows.push({
      id: `${sat}:${c[iDate]}:${time}:${lat.toFixed(4)}:${lon.toFixed(4)}`,
      latitude: lat, longitude: lon, acquired_at: acquired, satellite: sat,
      confidence: iConf >= 0 ? String(c[iConf] ?? '') || null : null,
      frp: iFrp >= 0 ? num(c[iFrp]) : null,
      daynight: iDn >= 0 ? String(c[iDn] ?? '').trim() || null : null,
    });
  }
  return { ok: true, status: res.status, rows, total: lines.length - 2 };
}

async function collectTurkeyHotspots() {
  const seen = new Map<string, Hotspot>();
  const feeds: Record<string, unknown>[] = [];
  for (const region of firmsRegions()) {
    for (const f of FIRMS_FEEDS) {
      try {
        const r = await fetchFirmsFeed(f.sat, f.path, region);
        feeds.push({ region, sat: f.sat, status: r.status, total: r.total, turkey: r.rows.length });
        for (const row of r.rows) seen.set(row.id, row);
      } catch (e) {
        feeds.push({ region, sat: f.sat, error: e instanceof Error ? e.message : String(e) });
      }
    }
  }
  return { hotspots: [...seen.values()], feeds };
}

async function runFireScan(now = new Date()) {
  const db = admin();
  const { hotspots, feeds } = await collectTurkeyHotspots();
  const inserted: Hotspot[] = [];
  for (let i = 0; i < hotspots.length; i += 500) {
    const chunk = hotspots.slice(i, i + 500).map((h) => ({ ...h, fetched_at: now.toISOString() }));
    const { data, error } = await db.from('firms_hotspots')
      .upsert(chunk, { onConflict: 'id', ignoreDuplicates: true }).select('id');
    if (error) throw error;
    const ids = new Set((data ?? []).map((r: any) => String(r.id)));
    for (const h of chunk) if (ids.has(h.id)) inserted.push(h);
  }
  await db.from('firms_hotspots').delete().lt('acquired_at', new Date(now.getTime() - 7 * DAY).toISOString());

  // Yalnız son 24 saatteki YENİ noktalar için, 5 km içindeki tarlalara bildirim.
  const fresh = inserted.filter((h) => now.getTime() - Date.parse(h.acquired_at) <= DAY);
  let notified = 0;
  if (fresh.length) {
    const { data: fields, error } = await db.from('fields')
      .select('id,user_id,name,crop,latitude,longitude,parcel_centroid_lat,parcel_centroid_lng').limit(5000);
    if (error) throw error;
    for (const f of fields ?? []) {
      const lat = num(f.parcel_centroid_lat) ?? num(f.latitude);
      const lon = num(f.parcel_centroid_lng) ?? num(f.longitude);
      if (lat === null || lon === null) continue;
      let best: { h: Hotspot; km: number } | null = null;
      for (const h of fresh) {
        if (Math.abs(h.latitude - lat) > 0.06 || Math.abs(h.longitude - lon) > 0.08) continue;
        const km = haversineKm(lat, lon, h.latitude, h.longitude);
        if (km <= 5 && (!best || km < best.km)) best = { h, km };
      }
      if (!best) continue;
      const name = String(f.name || 'Tarlan').replace(/\s+/g, ' ').trim().slice(0, 60);
      const dir = directionTr(lat, lon, best.h.latitude, best.h.longitude);
      const hour = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })
        .format(new Date(best.h.acquired_at));
      const km = best.km < 1 ? 'tarlanın hemen yakınında' : `tarlanın yaklaşık ${best.km.toFixed(1).replace('.', ',')} km ${dir.locative}`;
      const message = `${name}: NASA uydusu bugün ${hour} civarında ${km} aktif yangın veya yüksek ısı noktası tespit etti. ` +
        'Anız ya da arazi yangını olabilir. Önce kendi güvenliğini düşün; yangın görürsen 112\'yi ara.';
      const { data: row, error: insErr } = await db.from('app_notifications').upsert({
        user_id: f.user_id, kind: 'fire_nearby', source: 'nasa-firms', severity: 'warning',
        title: 'Pusula · Yakında yangın tespit edildi', message: message.slice(0, 320), target: 'home',
        data: {
          fieldId: f.id, fieldName: name, distanceKm: round(best.km, 1), direction: dir.name,
          latitude: best.h.latitude, longitude: best.h.longitude, acquiredAt: best.h.acquired_at,
          satellite: best.h.satellite, source: 'NASA FIRMS VIIRS', actionTarget: 'field-detail',
        },
        category: 'critical', push_eligible: true, push_critical: true, push_available_at: now.toISOString(),
        dedupe_key: `firms:${f.id}:${best.h.acquired_at.slice(0, 10)}`,
      }, { onConflict: 'dedupe_key', ignoreDuplicates: true }).select('id').maybeSingle();
      if (insErr) throw insErr;
      if (row?.id) notified++;
    }
  }
  return { feeds, turkeyHotspots: hotspots.length, newHotspots: inserted.length, freshNew: fresh.length, notified };
}

// ───────────────────────── Landsat 8-9 termal + NDVI ─────────────────────────
const LANDSAT_SCRIPT = `//VERSION=3
function setup(){return{input:[{bands:["B04","B05","B10","BQA","dataMask"]}],output:[{id:"bt",bands:1,sampleType:"FLOAT32"},{id:"ndvi",bands:1,sampleType:"FLOAT32"},{id:"dataMask",bands:1}]}}
function evaluatePixel(s){var q=s.BQA;var bad=((q>>1)&1)||((q>>2)&1)||((q>>3)&1)||((q>>4)&1)||((q>>5)&1);
if(!s.dataMask||bad||s.B10<=0)return{bt:[0],ndvi:[0],dataMask:[0]};var d=s.B05+s.B04;
return{bt:[s.B10-273.15],ndvi:[d>0?(s.B05-s.B04)/d:0],dataMask:[1]}}`;

type LandsatRow = { date: string; bt: number; ndvi: number | null; validFraction: number };

async function landsatStats(token: string, geometry: Geometry, from: string, to: string): Promise<LandsatRow[]> {
  const timeRange = { from, to };
  const res = await fetch(STATISTICS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      input: {
        bounds: { geometry, properties: { crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84' } },
        data: [{ type: 'landsat-ot-l1', dataFilter: { timeRange, maxCloudCoverage: 70 } }],
      },
      aggregation: { timeRange, aggregationInterval: { of: 'P1D' }, resx: 0.0003, resy: 0.0003, evalscript: LANDSAT_SCRIPT },
      calculations: { default: {} },
    }),
  });
  if (!res.ok) throw new Error(`Copernicus Statistics API HTTP ${res.status}`);
  const payload = await res.json();
  const rows: LandsatRow[] = [];
  for (const item of payload?.data ?? []) {
    const bt = item?.outputs?.bt?.bands?.B0?.stats;
    const nd = item?.outputs?.ndvi?.bands?.B0?.stats;
    const date = String(item?.interval?.from ?? '').slice(0, 10);
    const mean = num(bt?.mean); const n = num(bt?.sampleCount); const nodata = num(bt?.noDataCount);
    if (!date || mean === null || n === null || nodata === null || n <= 0) continue;
    const validFraction = (n - nodata) / n;
    if (validFraction < 0.5 || mean < -40 || mean > 80) continue;
    const ndvi = num(nd?.mean);
    rows.push({ date, bt: mean, ndvi: ndvi !== null && ndvi >= -1 && ndvi <= 1 ? ndvi : null, validFraction });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

function ringPolygon(g: Geometry, meters = 600): Geometry {
  const b = bbox(g);
  const lat = (b.minLat + b.maxLat) / 2;
  const dLat = meters / 111_320;
  const dLon = meters / (111_320 * Math.max(0.2, Math.cos(lat * Math.PI / 180)));
  const w = b.minLon - dLon, e = b.maxLon + dLon, s = b.minLat - dLat, n = b.maxLat + dLat;
  return { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
}

async function landsatLayers(geometry: Geometry, areaDecare: number | null) {
  const end = new Date();
  const start = new Date(end.getTime() - 150 * DAY);
  const from = `${start.toISOString().slice(0, 10)}T00:00:00Z`;
  const to = `${end.toISOString().slice(0, 10)}T23:59:59Z`;
  const token = await copernicusToken();
  const [field, ring] = await Promise.all([
    landsatStats(token, geometry, from, to),
    landsatStats(token, ringPolygon(geometry), from, to),
  ]);
  const ringByDate = new Map(ring.map((r) => [r.date, r]));
  const series = field.map((f) => {
    const r = ringByDate.get(f.date);
    return {
      date: f.date,
      fieldTempC: round(f.bt, 1),
      surroundTempC: r ? round(r.bt, 1) : null,
      diffC: r ? round(f.bt - r.bt, 1) : null,
      ndvi: round(f.ndvi, 3),
    };
  });
  const withDiff = series.filter((p) => p.diffC !== null);
  const latest = withDiff.at(-1) ?? null;
  const month = end.getUTCMonth() + 1;
  const winter = month >= 11 || month <= 2;
  const small = areaDecare !== null && areaDecare < 10;

  let status: 'warmer' | 'cooler' | 'similar' | 'unknown' = 'unknown';
  let headline = 'Yeterli bulutsuz Landsat geçişi yok';
  let summary = 'Son 5 ayda tarlanın üzerinden bulutsuz bir termal ölçüm alınamadı. Yeni geçişlerle güncellenecek.';
  if (latest && latest.diffC !== null) {
    const d = latest.diffC;
    const abs = Math.abs(d).toFixed(1).replace('.', ',');
    if (d >= 2) {
      status = 'warmer';
      headline = `Tarlan çevresinden ${abs} °C daha sıcak`;
      summary = 'Yeşil ve suyu yeterli bitki örtüsü yüzeyi serin tutar. Çevreye göre belirgin sıcaklık; su stresi, seyrek bitki örtüsü ya da çıplak toprak işareti olabilir. Sahada kontrol et.';
    } else if (d <= -2) {
      status = 'cooler';
      headline = `Tarlan çevresinden ${abs} °C daha serin`;
      summary = 'Serin yüzey; yoğun yeşil örtü ya da yakın zamanda sulama/yağışla uyumlu. Su stresi sinyali yok.';
    } else {
      status = 'similar';
      headline = 'Tarlan çevresiyle benzer sıcaklıkta';
      summary = 'Yüzey sıcaklığında çevreye göre belirgin bir fark yok.';
    }
  }
  const cautions: string[] = [
    'Landsat termal bandı 100 m çözünürlüklüdür ve yaklaşık 8 günde bir geçer; değer bulutsuz geçiş günündeki yüzey (parlaklık) sıcaklığıdır, hava sıcaklığı değildir.',
  ];
  if (small) cautions.push('Tarlan 10 dekardan küçük; komşu alanlar ölçüme karışabilir, sonucu temkinli yorumla.');
  if (winter) cautions.push('Kış aylarında yüzey sıcaklık farkları küçüktür; bu dönemde yorum sınırlıdır.');

  return {
    success: true,
    source: 'USGS/NASA Landsat 8-9 · Copernicus Data Space',
    period: { from, to },
    series,
    latest,
    observationCount: series.length,
    thermal: { status, headline, summary, confidence: small || winter ? 'low' : withDiff.length >= 3 ? 'medium' : 'low' },
    cautions,
    generatedAt: new Date().toISOString(),
  };
}

// ───────────────────────── kullanıcı rotası ─────────────────────────
async function userAndField(req: Request, fieldId: string) {
  const authorization = req.headers.get('Authorization') ?? '';
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) throw Object.assign(new Error('Geçerli kullanıcı oturumu gerekli.'), { status: 401 });
  const { data: field, error: fErr } = await admin().from('fields')
    .select('id,user_id,crop,area_decare,parcel_geometry,parcel_centroid_lat,parcel_centroid_lng,latitude,longitude').eq('id', fieldId).eq('user_id', data.user.id).maybeSingle();
  if (fErr) throw fErr;
  if (!field) throw Object.assign(new Error('Tarla bulunamadı.'), { status: 404 });
  return field;
}

/** Kayıtlı tarlanın NDVI serisi kotasız arşivden; tarla eşleşmezse null (eski yol çalışır). */
export async function storedSeries(req: Request, geometry: any) {
  const { data } = await createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false, autoRefreshToken: false },
  }).auth.getUser();
  if (!data?.user) return null;
  const { data: rows } = await admin().from('fields').select('id,user_id,parcel_geometry').eq('user_id', data.user.id);
  for (const field of rows ?? []) {
    const saved = rawGeometry(field.parcel_geometry);
    if (saved && sameShape(saved, geometry)) return historySeries(admin(), field, saved);
  }
  return null;
}

export async function handleSpaceAction(req: Request, body: Record<string, unknown>): Promise<Response> {
  const action = String(body.action ?? '');
  const fieldId = String(body.field_id ?? '').trim();
  if (Object.keys(body).some((k) => !['action', 'field_id'].includes(k) && !(action === 'history_image' && k === 'date'))) {
    return json({ success: false, error: 'server_derived_only', message: 'Yalnız action ve field_id kabul edilir.' }, 400);
  }
  if (!fieldId) return json({ success: false, error: 'field_id_required', message: 'field_id gerekli.' }, 400);
  try {
    const field = await userAndField(req, fieldId);
    if (action === 'soil') {
      const lat = num(field.parcel_centroid_lat) ?? num(field.latitude);
      const lon = num(field.parcel_centroid_lng) ?? num(field.longitude);
      if (lat === null || lon === null) return json({ success: false, error: 'no_location', message: 'Tarla konumu yok.' }, 200);
      return json(await soilLayers(lat, lon));
    }
    const geometry = rawGeometry(field.parcel_geometry);
    if (!geometry) return json({ success: false, error: 'no_geometry', message: 'Bu tarla için kayıtlı parsel sınırı yok.' }, 200);
    if (action === 'history_dates') return json(await historyDates(admin(), field, geometry));
    if (action === 'history_image') return json(await historyImage(admin(), field, geometry, String(body?.date ?? '')));
    if (action === 'zones') return json(await fieldZones(admin(), field, geometry));
    if (action === 'landsat') return json(await landsatLayers(geometry, num(field.area_decare)));
    if (action === 'alphaearth') {
      const lat = num(field.parcel_centroid_lat) ?? num(field.latitude);
      const lon = num(field.parcel_centroid_lng) ?? num(field.longitude);
      if (lat === null || lon === null) return json({ success: false, error: 'no_location', message: 'Tarla konumu yok.' }, 200);
      return json(await alphaEarthForField(admin(), field, geometry, lat, lon));
    }
    return json({ success: false, error: 'unknown_action', message: 'Bilinmeyen işlem.' }, 400);
  } catch (error) {
    const status = Number((error as any)?.status) || 500;
    const message = error instanceof Error ? error.message : 'Uydu katmanı alınamadı.';
    console.error('[space-layers]', action, message);
    return json({ success: false, error: 'space_layer_error', message }, status);
  }
}

// ───────────────────────── cron rotası ─────────────────────────
async function verifyCron(req: Request) {
  const supplied = req.headers.get('x-cron-secret') ?? '';
  if (!supplied) return false;
  if (matchesCronKey(supplied)) return true;
  const { data, error } = await admin().rpc('verify_push_dispatch_secret', { p_secret: supplied });
  return !error && data === true;
}

async function step(name: string, fn: () => Promise<unknown>) {
  const t = Date.now();
  try { return { name, ok: true, ms: Date.now() - t, result: await fn() }; }
  catch (e) { return { name, ok: false, ms: Date.now() - t, error: e instanceof Error ? e.message : String(e) }; }
}

export async function handleSpaceCron(req: Request): Promise<Response> {
  if (!(await verifyCron(req))) return json({ ok: false, error: 'unauthorized' }, 401);
  const body = await req.json().catch(() => ({}));
  const task = String((body as any)?.task ?? 'fire_scan');
  if (task === 'fire_scan') {
    try { return json({ ok: true, ...(await runFireScan()) }); }
    catch (e) { console.error('[fire-scan]', e); return json({ ok: false, error: e instanceof Error ? e.message : 'fire_scan_error' }, 500); }
  }
  if (task === 'aef_import') {
    try { return json({ ok: true, ...(await importTurkeyTiles(admin())) }); }
    catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : 'aef_import_error' }, 500); }
  }
  if (task === 'selftest') {
    const out: unknown[] = [];
    out.push(await step('aef_import', async () => {
      const { count } = await admin().from('aef_tiles').select('path', { count: 'exact', head: true });
      if ((count ?? 0) > 0) return { alreadyImported: count };
      return await importTurkeyTiles(admin());
    }));
    out.push(await step('aef_first_field', async () => {
      const { data } = await admin().from('fields').select('id,parcel_geometry,parcel_centroid_lat,parcel_centroid_lng,latitude,longitude')
        .not('parcel_geometry', 'is', null).limit(1).maybeSingle();
      const g = rawGeometry(data?.parcel_geometry);
      const lat = num(data?.parcel_centroid_lat) ?? num(data?.latitude);
      const lon = num(data?.parcel_centroid_lng) ?? num(data?.longitude);
      if (!g || lat === null || lon === null) return 'konum yok';
      const t = Date.now();
      const v = await fieldYearVector(admin(), g, lat, lon, AEF_LATEST_YEAR);
      return { ms: Date.now() - t, pixelCount: v?.pixelCount ?? null, head: v?.vector.slice(0, 4) ?? null, debug: lastDebug };
    }));
    out.push(await step('soil', async () => {
      const { data } = await admin().from('fields').select('parcel_centroid_lat,parcel_centroid_lng,latitude,longitude')
        .not('latitude', 'is', null).limit(1).maybeSingle();
      const lat = num(data?.parcel_centroid_lat) ?? num(data?.latitude);
      const lon = num(data?.parcel_centroid_lng) ?? num(data?.longitude);
      if (lat === null || lon === null) return 'konum yok';
      const s = await soilLayers(lat, lon);
      return { nasa: s.nasa ? { ...s.nasa, series: s.nasa.series.length } : null, nasaError: s.nasaError, meteo: s.meteo, meteoError: s.meteoError };
    }));
    return json({ ok: true, out });
  }
  return json({ ok: false, error: 'unknown_task' }, 400);
}
