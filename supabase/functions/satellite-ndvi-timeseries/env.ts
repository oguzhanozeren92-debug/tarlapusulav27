// Ortam değişkenleri ve Copernicus girişi tek yerde.
export const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
export const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
export const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

export function matchesCronKey(supplied: string) {
  const expected = Deno.env.get('PUSH_CRON_SECRET') ?? '';
  return expected !== '' && supplied === expected;
}

export async function copernicusToken() {
  const id = Deno.env.get('COPERNICUS_CLIENT_ID')?.trim() || Deno.env.get('CDSE_CLIENT_ID')?.trim();
  const secret = Deno.env.get('COPERNICUS_CLIENT_SECRET')?.trim() || Deno.env.get('CDSE_CLIENT_SECRET')?.trim();
  if (!id || !secret) throw new Error('Copernicus kimlik bilgileri bulunamadı.');
  const res = await fetch('https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.access_token) throw new Error(`Copernicus yetkilendirmesi başarısız (HTTP ${res.status}).`);
  return String(payload.access_token);
}
