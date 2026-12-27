import { supabase } from '../../supabaseClient';

export type ZonePoint = { n: number; zone: 1 | 2 | 3; lon: number; lat: number };
export type FieldZones = {
  status: 'ready' | 'uniform' | 'too_small' | 'no_images' | 'no_boundary';
  years: number[]; agreement: number | null; width: number; height: number; cells: string;
  corners: Array<[number, number]>; areas: { weak: number; mid: number; strong: number }; points: ZonePoint[];
  outline: Array<Array<[number, number]>>;
};

const KEY = 'tp_field_zones_v1:';
const TTL = 30 * 86_400_000;
type Stored = { at: number; sig: string; zones: FieldZones };

/** Sınır ya da ürün değişirse cihazdaki kayıt geçersiz olur. */
export const zoneSignature = (field: any) => {
  const g = field?.parcelGeometry ?? field?.parcel_geometry;
  const text = g ? JSON.stringify(g?.geometry?.coordinates ?? g?.coordinates ?? '') : '';
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return `${String(field?.crop ?? '')}|${h}`;
};

export function readZones(fieldId: string, sig: string): FieldZones | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(KEY + fieldId) ?? 'null') as Stored | null;
    return s && s.sig === sig && Date.now() - s.at < TTL ? s.zones : null;
  } catch { return null; }
}

const NO_BOUNDARY: FieldZones = {
  status: 'no_boundary', years: [], agreement: null, width: 0, height: 0, cells: '', corners: [], areas: { weak: 0, mid: 0, strong: 0 }, points: [], outline: [],
};

/** Sunucu tarla başına bir kez hesaplar; sonuç birkaç KB'tır ve cihazda bir ay saklanır. */
export async function loadZones(fieldId: string, sig: string): Promise<FieldZones> {
  const cached = readZones(fieldId, sig);
  if (cached) return cached;
  const { data, error } = await supabase.functions.invoke('satellite-ndvi-timeseries', { body: { action: 'zones', field_id: fieldId } });
  if (data?.error === 'no_geometry') return NO_BOUNDARY;
  if (error || !data?.success) throw new Error('Bölge haritası şu an hazırlanamadı. Biraz sonra tekrar dene.');
  const g = data.outline;
  const zones = { ...data.result, outline: !g ? [] : g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p: any) => p[0]) } as FieldZones;
  if (zones.status !== 'no_images') {
    try { window.localStorage.setItem(KEY + fieldId, JSON.stringify({ at: Date.now(), sig, zones })); } catch { /* depolama kapalı */ }
  }
  return zones;
}

const da = (v: number) => `${Math.round(v).toLocaleString('tr-TR')} da`;
export function zoneLine(z: FieldZones | null): string | undefined {
  if (!z) return undefined;
  if (z.status === 'ready') return `Güçlü ${da(z.areas.strong)}, zayıf ${da(z.areas.weak)}`;
  if (z.status === 'uniform') return 'Kalıcı güçlü ya da zayıf yer yok';
  if (z.status === 'too_small') return 'Tarla bu harita için küçük';
  return z.status === 'no_boundary' ? 'Tarla sınırı kayıtlı değil' : undefined;
}
