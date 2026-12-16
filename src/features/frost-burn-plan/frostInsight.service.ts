import { supabase } from '../../supabaseClient';
import type { FrostThreshold } from './frostInsight';

export type FrostInsight = { terrain: any; bloom: any; days: any[]; thresholds: FrostThreshold[] };

const KEY = 'tp_frost_insight_v2:';
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
const thresholdKey = (crop: string) => {
  const c = crop.trim().toLocaleLowerCase('tr-TR');
  if (c === 'kayisi' || c === 'zerdali') return 'kayısı';
  return ['badem', 'kayısı', 'kiraz', 'elma'].includes(c) ? c : null;
};

const signature = (crop: string, lat: number, lon: number) => `${today()}|${crop}|${lat.toFixed(4)},${lon.toFixed(4)}`;

export function readCachedInsight(fieldId: string, crop: string, lat: number, lon: number): FrostInsight | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY + fieldId) ?? 'null');
    return raw?.sig === signature(crop, lat, lon) ? raw.data : null;
  } catch {
    return null;
  }
}

/** Kota için tarla başına günde bir kez sunucuya gider; sonuç cihazda saklanır. */
export async function loadFrostInsight(fieldId: string, crop: string, lat: number, lon: number, force = false): Promise<FrostInsight> {
  const cached = force ? null : readCachedInsight(fieldId, crop, lat, lon);
  if (cached) return cached;

  const key = thresholdKey(crop);
  const [risk, limits] = await Promise.all([
    supabase.functions.invoke('field-risk-weather', { body: { field_id: fieldId, mode: 'forecast' } }),
    key
      ? supabase.from('crop_frost_thresholds').select('crop_key,stage_key,stage_label,kill10_c,kill90_c,phase').eq('crop_key', key).neq('stage_key', 'dormant').order('stage_order')
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (risk.error || risk.data?.ok !== true) throw new Error('Arazi ve çiçeklenme bilgisi alınamadı.');
  if (limits.error) throw new Error('Kritik sıcaklıklar alınamadı.');

  const data: FrostInsight = {
    terrain: risk.data.terrain ?? null,
    bloom: risk.data.bloom ?? null,
    days: risk.data.days ?? [],
    thresholds: (limits.data ?? []) as FrostThreshold[],
  };
  try {
    window.localStorage.setItem(KEY + fieldId, JSON.stringify({ sig: signature(crop, lat, lon), data }));
  } catch {
    // Cihaz belleği kapalıysa kart yine çalışır.
  }
  return data;
}

/** Çiftçinin gördüğü tam çiçek tarihi; sunucu bundan sonra model yerine bunu kullanır. */
export async function saveFullBloom(fieldId: string, observedOn: string) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Kaydetmek için giriş yapmalısın.');
  const { error } = await supabase.from('bloom_observations').upsert(
    { field_id: fieldId, user_id: data.user.id, season_year: Number(observedOn.slice(0, 4)), stage: 'full_bloom', observed_on: observedOn },
    { onConflict: 'field_id,season_year,stage' },
  );
  if (error) throw new Error('Tarih kaydedilemedi. Tekrar dene.');
}
