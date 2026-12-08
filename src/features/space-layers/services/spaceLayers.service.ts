import { supabase } from '../../../supabaseClient';
import { fetchFieldNdviTimeSeries } from '../../satellite/services/ndviTimeSeries.service';

// ─── NASA FIRMS: yakındaki yangın noktaları ───
// Sunucu (cron) Türkiye'deki noktaları firms_hotspots tablosuna yazar;
// uygulama yalnız tarlanın çevresini tek sorguyla okur.
export type NearbyFire = {
  id: string;
  latitude: number;
  longitude: number;
  acquiredAt: string;
  satellite: string;
  distanceKm: number;
  direction: string;
};

const DIRS = ['kuzey', 'kuzeydoğu', 'doğu', 'güneydoğu', 'güney', 'güneybatı', 'batı', 'kuzeybatı'];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

function direction(lat1: number, lon1: number, lat2: number, lon2: number) {
  const y = Math.sin((lon2 - lon1) * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180);
  const x = Math.cos(lat1 * Math.PI / 180) * Math.sin(lat2 * Math.PI / 180)
    - Math.sin(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.cos((lon2 - lon1) * Math.PI / 180);
  const deg = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  return DIRS[Math.round(deg / 45) % 8];
}

export async function fetchNearbyFires(lat: number, lng: number, radiusKm = 10, hours = 72) {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.max(0.2, Math.cos(lat * Math.PI / 180)));
  const since = new Date(Date.now() - hours * 3_600_000).toISOString();
  const { data, error } = await supabase
    .from('firms_hotspots')
    .select('id,latitude,longitude,acquired_at,satellite,fetched_at')
    .gte('latitude', lat - dLat).lte('latitude', lat + dLat)
    .gte('longitude', lng - dLng).lte('longitude', lng + dLng)
    .gte('acquired_at', since)
    .order('acquired_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  const fires: NearbyFire[] = (data ?? [])
    .map((r: any) => ({
      id: String(r.id),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      acquiredAt: String(r.acquired_at),
      satellite: String(r.satellite ?? ''),
      distanceKm: haversineKm(lat, lng, Number(r.latitude), Number(r.longitude)),
      direction: direction(lat, lng, Number(r.latitude), Number(r.longitude)),
    }))
    .filter((f) => f.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
  return fires;
}

// ─── Landsat 8-9 termal + NDVI (sunucu, 24 saat önbellek) ───
export type LandsatPoint = {
  date: string;
  fieldTempC: number | null;
  surroundTempC: number | null;
  diffC: number | null;
  ndvi: number | null;
};

export type LandsatLayers = {
  series: LandsatPoint[];
  latest: LandsatPoint | null;
  observationCount: number;
  thermal: { status: 'warmer' | 'cooler' | 'similar' | 'unknown'; headline: string; summary: string; confidence: string };
  cautions: string[];
  source: string;
};

export async function fetchLandsatLayers(fieldId: string | number): Promise<LandsatLayers> {
  const { data, error } = await supabase.functions.invoke('satellite-ndvi-timeseries', {
    body: { action: 'landsat', field_id: String(fieldId) },
  });
  if (error) throw error;
  if (!data?.success) throw new Error(data?.message ?? 'Landsat verisi alınamadı.');
  return {
    series: Array.isArray(data.series) ? data.series : [],
    latest: data.latest ?? null,
    observationCount: Number(data.observationCount ?? 0),
    thermal: data.thermal,
    cautions: Array.isArray(data.cautions) ? data.cautions : [],
    source: String(data.source ?? 'Landsat 8-9'),
  };
}

// ─── Çok uydulu NDVI: Sentinel-2 + Landsat 8-9 birlikte ───
export type PassPoint = { date: string; ndvi: number; sensor: 'Sentinel-2' | 'Landsat' };

export async function fetchSatellitePasses(geometry: unknown, landsat: LandsatLayers | null) {
  const passes: PassPoint[] = [];
  try {
    const s2 = await fetchFieldNdviTimeSeries(geometry, { daysBack: 90 });
    for (const p of s2.points ?? []) {
      const v = Number((p as any).average);
      if (Number.isFinite(v)) passes.push({ date: String((p as any).date), ndvi: v, sensor: 'Sentinel-2' });
    }
  } catch {
    // Sentinel-2 alınamasa da Landsat gösterilir.
  }
  const cutoff = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
  for (const p of landsat?.series ?? []) {
    if (p.ndvi !== null && p.date >= cutoff) passes.push({ date: p.date, ndvi: p.ndvi, sensor: 'Landsat' });
  }
  return passes.sort((a, b) => a.date.localeCompare(b.date));
}

// ─── Google AlphaEarth: yıllık uydu parmak izi (sunucu, 7 gün önbellek) ───
export type AlphaEarthResult = {
  years: number[];
  pixelCount: number | null;
  changes: { from: number; to: number; similarity: number; level: 'same' | 'partial' | 'changed' }[];
  neighbors: number;
  cropGuess: { crop: string; share: number } | null;
  attribution: string;
};

export async function fetchAlphaEarth(fieldId: string | number): Promise<AlphaEarthResult> {
  const { data, error } = await supabase.functions.invoke('satellite-ndvi-timeseries', {
    body: { action: 'alphaearth', field_id: String(fieldId) },
  });
  if (error) throw error;
  if (!data?.success) throw new Error(data?.message ?? 'AlphaEarth verisi alınamadı.');
  return {
    years: Array.isArray(data.years) ? data.years : [],
    pixelCount: data.pixelCount ?? null,
    changes: Array.isArray(data.changes) ? data.changes : [],
    neighbors: Number(data.neighbors ?? 0),
    cropGuess: data.cropGuess ?? null,
    attribution: String(data.attribution ?? ''),
  };
}
