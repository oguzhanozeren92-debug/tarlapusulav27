import { supabase } from '../supabaseClient';
import { isSatelliteServiceBusy, trackSatelliteSearch } from '../services/satelliteServiceStatus';

export type SatelliteHealthResult = {
  success: boolean;
  source?: string;
  status?: 'good' | 'check' | 'alert' | 'unknown';
  statusLabel?: string;
  summary?: string;
  recommendations?: string[];
  latestImageDate?: string | null;
  ndviAverage?: number | null;
  ndviMin?: number | null;
  ndviMax?: number | null;
  ndmiAverage?: number | null;
  ndreAverage?: number | null;
  saviAverage?: number | null;
  gndviAverage?: number | null;
  ndviImage?: string | null;
  trueColorImage?: string | null;
  bbox?: [number, number, number, number] | number[];
  healthyPercent?: number | null;
  warningPercent?: number | null;
  stressedPercent?: number | null;
  generatedAt?: string;
  message?: string;
};

const SATELLITE_TIMEOUT_MS = 30000;

function timeoutPromise(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    window.setTimeout(() => {
      reject(
        new Error(
          'Uydu sağlık analizi zaman aşımına uğradı. Lütfen yeniden deneyin.',
        ),
      );
    }, ms);
  });
}

/**
 * Önce sunucu (Copernicus). Kotası dolmuş, yanıt vermiyor ya da eski kayıt dönüyorsa
 * aynı uydunun kotasız açık arşivi okunur. İkisinden yenisi gösterilir.
 */
export function analyzeFieldSatellite(geometry: any): Promise<SatelliteHealthResult> {
  return trackSatelliteSearch(() => analyze(geometry));
}

async function analyze(geometry: any): Promise<SatelliteHealthResult> {
  let primary: (SatelliteHealthResult & { stale?: boolean }) | null = null;
  let failure: unknown = null;
  // Kota az önce dolu çıktıysa sunucuyu bekleme, doğrudan arşive bak.
  if (isSatelliteServiceBusy() && geometry?.geometry) failure = new Error('Uydu servisi şu an yoğun, biraz sonra tekrar dene.');
  else try { primary = await analyzeWithServer(geometry); } catch (error) { failure = error; }
  // Görüntü var ama ölçüm yoksa parsel o gün kar ya da bulut altındadır; boş harita yerine açık gün aranır.
  if (primary?.ndviImage && !primary.stale && primary.ndviAverage != null) return primary;
  if (geometry?.geometry) {
    try {
      const { openSatelliteAnalysis } = await import('./openSentinel');
      const open = await openSatelliteAnalysis(geometry);
      if (open && String(open.latestImageDate) >= String(primary?.ndviImage && primary.ndviAverage != null ? primary.latestImageDate ?? '' : '')) return open;
    } catch (error) { console.warn('Açık uydu arşivi okunamadı:', error); }
  }
  if (primary) return primary;
  throw failure;
}

async function analyzeWithServer(
  geometry: any,
): Promise<SatelliteHealthResult> {
  if (!supabase) {
    throw new Error('Uydu servisine bağlanılamadı.');
  }

  if (!geometry?.geometry) {
    throw new Error('Bu tarla için gerçek parsel geometrisi bulunamadı.');
  }

  const invokePromise = supabase.functions.invoke('satellite-field-analysis', {
    body: {
      geometry,
      daysBack: 45,
      maxCloudCoverage: 30,
    },
  });

  const result = await Promise.race([
    invokePromise,
    timeoutPromise(SATELLITE_TIMEOUT_MS),
  ]);

  const { data, error } = result as Awaited<typeof invokePromise>;

  if (error) throw error;

  if (!data?.success) {
    throw new Error(data?.message ?? 'Uydu analizi tamamlanamadı.');
  }

  return data as SatelliteHealthResult;
}
