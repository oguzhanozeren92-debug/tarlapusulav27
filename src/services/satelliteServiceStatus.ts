/*
  Uydu edge function'ları (Copernicus) kota/limit nedeniyle veri üretemediğinde
  sunucu `code: "satellite_service_busy"` döner. Haritadaki "Veri bulunamadı"
  rozeti bu durumda kullanıcıya "Uydu servisi yoğun" gösterir; böylece
  tarlada gerçekten veri yokmuş gibi algılanmaz.
*/
const BUSY_WINDOW_MS = 10 * 60 * 1000;
const EVENT_NAME = 'tp:satellite-service-busy';

let busyAt = 0;

export function markSatelliteServiceBusy() {
  busyAt = Date.now();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EVENT_NAME));
  }
}

export function isSatelliteServiceBusy() {
  return busyAt > 0 && Date.now() - busyAt < BUSY_WINDOW_MS;
}

export function onSatelliteServiceBusy(listener: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}

// Supabase istemcisinin fetch'i: yalnız edge function JSON yanıtlarına bakar,
// yanıtı değiştirmez (kopyası okunur).
export const satelliteAwareFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  try {
    const url = typeof input === 'string'
      ? input
      : input instanceof URL ? input.href : (input as Request).url;
    if (
      url.includes('/functions/v1/') &&
      (response.headers.get('content-type') ?? '').includes('application/json')
    ) {
      void response.clone().json().then((body) => {
        if (body?.code === 'satellite_service_busy') markSatelliteServiceBusy();
      }).catch(() => {});
    }
  } catch {
    // Gözlem hatası asıl isteği etkilemez.
  }
  return response;
};
