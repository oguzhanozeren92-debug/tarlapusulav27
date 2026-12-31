import { supabase } from '../supabaseClient';

export type CropSuitabilityConfidence =
  | 'high'
  | 'medium'
  | 'low'
  | 'unavailable';

export type CropSuitabilityFactor = {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  score: number | null;
  rule: {
    absMin: number;
    optMin: number;
    optMax: number;
    absMax: number;
  };
  evidence: {
    source?: string | null;
    provider?: string | null;
    product?: string | null;
  } | null;
};

export type CropSuitabilityScreening = {
  score: number | null;
  band: string;
  label: string;
  confidence: CropSuitabilityConfidence;
  limitingFactor: {
    key: string;
    label: string;
    score: number | null;
    value: number | null;
    unit: string;
  } | null;
  factors: CropSuitabilityFactor[];
  method: string;
  missingFactors: string[];
};

export type CropSuitabilityCrop = {
  key: string;
  label: string;
  scientificName: string;
  ecocropId: number;
  requirementsSource: string;
  sourceUrl: string;
};

export type CropSuitabilitySharedEvidence = {
  climate: {
    annualMeanTemperatureC?: number | null;
    annualRainfallMm?: number | null;
    source?: string | null;
    provider?: string | null;
    product?: string | null;
    meteorologyResolution?: string | null;
  } | null;
  soil: {
    source?: string | null;
    provider?: string | null;
    product?: string | null;
    spatialResolutionMeters?: number | null;
    ph0To30?: number | null;
  } | null;
};

export type CropFit = { score: number | null; label: string; limit: string | null };
export type CropAlternative = { key: string; label: string; perennial: boolean; irrigated: CropFit; rainfed: CropFit };
/** Tarihler ay-gün (MM-DD); yıllar son tamamlanan kışlardır. */
export type CropVarietyFit = {
  key: string; label?: string | null; score: number | null; bloomEarliest: string | null; bloomMedian: string | null; bloomLatest: string | null;
  frostYears: number | null; chillYears: number; years: number; confidence: string | null;
};

/** Aylık diziler Ocak–Aralık; ay-gün alanları MM-DD. */
export type LongTermClimate = {
  period: string; recordPeriod: string; elevationAdjusted: boolean; monthlyC: number[]; monthlyRainMm: number[]; rainByYear: Record<string, number[]>;
  coldest: { value: number; date: string } | null; hottest: { value: number; date: string } | null;
  wettestYear: { year: number; mm: number } | null; driestYear: { year: number; mm: number } | null;
  lastFrost: { median: string; latest: string } | null; firstFrost: { median: string; earliest: string } | null; frostFreeDays: number | null;
};
export type RecentClimateMonth = { month: string; meanC: number | null; rainMm: number; complete: boolean; until: string };
export type FieldClimate = { longTerm: LongTermClimate; recent: RecentClimateMonth[] };

export type CropSuitabilityResponse = {
  water?: 'irrigated' | 'partial' | 'rainfed';
  alternatives?: CropAlternative[];
  varieties?: Record<string, CropVarietyFit[]>;
  ok: boolean;
  status:
    | 'ready'
    | 'partial'
    | 'unavailable'
    | 'unsupported_crop';
  field_id: string;
  field?: {
    name: string | null;
    registeredCrop: string | null;
  };
  requestedCrop?: string | null;
  crop?: CropSuitabilityCrop;
  supportedCrops?: Array<{
    key: string;
    label: string;
    scientificName: string;
  }>;
  screening?: CropSuitabilityScreening;
  evidence?: CropSuitabilitySharedEvidence;
  missing_inputs?: string[];
  location_source?: string | null;
  input_authority?: string;
  client_supplied_coordinates_accepted?: boolean;
  production_authority?: boolean;
  note?: string | null;
  warnings?: string[];
  generated_at?: string;
  error?: string;
};

async function normalizeFunctionError(error: any) {
  try {
    if (error?.context instanceof Response) {
      const payload = await error.context
        .clone()
        .json()
        .catch(() => null);

      if (payload?.error) {
        return String(payload.error);
      }
    }
  } catch {
    // no-op
  }

  return (
    error?.message ||
    'Ürün uygunluk analizi alınamadı.'
  );
}

async function invokeCropSuitability<T>(
  body: Record<string, unknown>,
): Promise<T> {
  if (!supabase) {
    throw new Error(
      'Ürün uygunluk servisi için Supabase bağlantısı hazır değil.',
    );
  }

  const { data, error } =
    await supabase.functions.invoke(
      'field-crop-suitability',
      {
        body,
      },
    );

  if (error) {
    throw new Error(
      await normalizeFunctionError(error),
    );
  }

  if (!data) {
    throw new Error(
      'Ürün uygunluk servisi boş yanıt döndürdü.',
    );
  }

  if (data.ok === false) {
    throw new Error(
      data.error ||
        'Ürün uygunluk analizi hazırlanamadı.',
    );
  }

  return data as T;
}

export async function fetchFieldCropSuitability(
  fieldIdInput: string | number,
  crop?: string | null,
): Promise<CropSuitabilityResponse> {
  const fieldId = String(
    fieldIdInput ?? '',
  ).trim();

  if (!fieldId) {
    throw new Error(
      'Ürün uygunluk analizi için tarla seçilmedi.',
    );
  }

  const body: {
    field_id: string;
    crop?: string;
  } = {
    field_id: fieldId,
  };

  const normalizedCrop =
    String(crop ?? '').trim();

  if (normalizedCrop) {
    body.crop = normalizedCrop;
  }

  return invokeCropSuitability<CropSuitabilityResponse>(
    body,
  );
}

const CLIMATE_KEY = 'tp_field_climate_v1:';
const CLIMATE_TTL_MS = 3 * 86_400_000;

/** Kota için cihazda üç gün saklanır. */
export async function fetchFieldClimate(fieldId: string, latitude: number, longitude: number): Promise<FieldClimate | null> {
  const place = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  try {
    const hit = JSON.parse(window.localStorage.getItem(CLIMATE_KEY + fieldId) ?? 'null');
    if (hit?.place === place && Date.now() - hit.at < CLIMATE_TTL_MS && hit.data?.longTerm?.monthlyC?.length === 12) return hit.data;
  } catch { /* bellek kapalıysa sunucudan alınır */ }
  const { longTerm, recent } = await invokeCropSuitability<{ longTerm?: LongTermClimate | null; recent?: RecentClimateMonth[] }>({ field_id: fieldId, mode: 'climate' });
  if (!longTerm) return null;
  const data: FieldClimate = { longTerm, recent: recent ?? [] };
  if (data.recent.length) {
    try { window.localStorage.setItem(CLIMATE_KEY + fieldId, JSON.stringify({ place, at: Date.now(), data })); } catch { /* isteğe bağlı */ }
  }
  return data;
}
