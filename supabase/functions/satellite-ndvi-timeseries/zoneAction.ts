// Tarla bölgeleri: hesap tarla başına bir kez yapılır ve saklanır; sonraki açılışlar yalnız kayıttan okur.
import { fromUrl } from 'npm:geotiff@2.1.3';
import { computeZones, seasonOf, type Geometry } from './zones.ts';

const NAMESPACE = 'field-zones-v1';
const KEEP_DAYS = 300;
const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};

export async function fieldZones(db: any, field: any, geometry: Geometry) {
  const crop = String(field.crop ?? '');
  const signature = hash(JSON.stringify(geometry.coordinates) + seasonOf(crop).join());
  const cacheKey = `${field.id}:latest`;
  const { data: saved } = await db.from('field_map_layer_cache').select('payload,expires_at')
    .eq('user_id', field.user_id).eq('field_id', field.id).eq('namespace', NAMESPACE).eq('cache_key', cacheKey).maybeSingle();
  if (saved?.payload?.signature === signature && Date.parse(saved.expires_at) > Date.now()) {
    return { success: true, saved: true, result: saved.payload.result, outline: geometry };
  }
  const result = await computeZones(geometry, crop, new Date().getUTCFullYear(), (url) => fromUrl(url));
  const now = new Date();
  // Görüntü bulunamadıysa sonuç geçicidir; bir hafta sonra yeniden denenir.
  const days = result.status === 'no_images' ? 7 : KEEP_DAYS;
  const { error } = await db.from('field_map_layer_cache').upsert({
    user_id: field.user_id, field_id: field.id, namespace: NAMESPACE, cache_key: cacheKey, payload: { signature, result },
    saved_at: now.toISOString(), updated_at: now.toISOString(), expires_at: new Date(now.getTime() + days * 86_400_000).toISOString(),
  }, { onConflict: 'user_id,field_id,namespace,cache_key' });
  if (error) console.warn('[field-zones] kayıt', error.message);
  return { success: true, saved: false, result, outline: geometry };
}
