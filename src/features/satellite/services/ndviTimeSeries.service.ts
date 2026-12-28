import { supabase } from '../../../supabaseClient';
import { trendOf } from '../../../lib/ndviTrend';
import { seriesKey, sharedSeries } from './ndviSeriesStore';

import type {
  NdviTimeSeriesPoint,
  NdviTimeSeriesResult,
  NdviTimeSeriesTrend,
  NdviTrendQuality,
} from '../types/ndviTimeSeries';

const DEFAULT_DAYS_BACK = 90;
const DEFAULT_MAX_CLOUD_COVERAGE = 35;
const FULL_DAYS = 180;
/** Sunucu yeni bir tarlanın geçmişini parça parça ölçer; en çok bu kadar kez sorulur. */
const MAX_ROUNDS = 16;

function numberOrNull(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? parsed
    : null;
}

function normalizeParcelGeometry(value: any) {
  if (
    value?.type === 'Feature' &&
    value?.geometry &&
    (
      value.geometry.type === 'Polygon' ||
      value.geometry.type === 'MultiPolygon'
    ) &&
    Array.isArray(value.geometry.coordinates)
  ) {
    return value;
  }

  if (
    (
      value?.type === 'Polygon' ||
      value?.type === 'MultiPolygon'
    ) &&
    Array.isArray(value.coordinates)
  ) {
    return {
      type: 'Feature',
      properties: {},
      geometry: value,
    };
  }

  return null;
}

function normalizePoint(
  value: any,
): NdviTimeSeriesPoint | null {
  const date =
    String(value?.date ?? '').trim();

  const average =
    numberOrNull(value?.average);

  if (
    !date ||
    average === null ||
    average < -1 ||
    average > 1
  ) {
    return null;
  }

  const min = numberOrNull(value?.min);
  const max = numberOrNull(value?.max);

  return {
    date,
    average,
    min:
      min !== null &&
      min >= -1 &&
      min <= 1
        ? min
        : null,
    max:
      max !== null &&
      max >= -1 &&
      max <= 1
        ? max
        : null,
    sampleCount:
      numberOrNull(value?.sampleCount),
    noDataCount:
      numberOrNull(value?.noDataCount),
  };
}

function normalizeTrend(
  value: any,
  points: NdviTimeSeriesPoint[],
): NdviTimeSeriesTrend {
  const observationCount =
    Number.isFinite(
      Number(value?.observationCount),
    )
      ? Number(value.observationCount)
      : points.length;

  const spanDays =
    numberOrNull(value?.spanDays);

  const backendQuality:
    | NdviTrendQuality
    | null =
    value?.quality === 'usable' ||
    value?.quality === 'insufficient'
      ? value.quality
      : null;

  /*
    İstemci tarafında da koruma var:
    3'ten az gerçek gözlem veya
    12 günden kısa seriyle yön üretmiyoruz.
  */
  const quality: NdviTrendQuality =
    backendQuality === 'usable' &&
    observationCount >= 3 &&
    spanDays !== null &&
    spanDays >= 12
      ? 'usable'
      : 'insufficient';

  const rawDirection =
    value?.direction === 'rising' ||
    value?.direction === 'stable' ||
    value?.direction === 'falling'
      ? value.direction
      : 'unknown';

  return {
    direction:
      quality === 'usable'
        ? rawDirection
        : 'unknown',
    quality,
    slopePerDay:
      quality === 'usable'
        ? numberOrNull(
            value?.slopePerDay,
          )
        : null,
    changeFromPrevious:
      numberOrNull(
        value?.changeFromPrevious,
      ),
    changeFromFirst:
      numberOrNull(
        value?.changeFromFirst,
      ),
    latestAverage:
      numberOrNull(
        value?.latestAverage,
      ),
    previousAverage:
      numberOrNull(
        value?.previousAverage,
      ),
    firstAverage:
      numberOrNull(
        value?.firstAverage,
      ),
    observationCount,
    spanDays,
  };
}

/** İstenen döneme ait bölüm; yön aynı kuralla o bölümden hesaplanır. */
export function cutSeries(full: NdviTimeSeriesResult, daysBack: number, now = Date.now()): NdviTimeSeriesResult {
  const from = new Date(now - daysBack * 86_400_000).toISOString().slice(0, 10);
  const points = full.points.filter((point) => point.date >= from);
  const trend = trendOf(points);
  return {
    ...full,
    points,
    trend,
    period: { from: `${from}T00:00:00Z`, to: full.period?.to ?? new Date(now).toISOString() },
    message: !points.length
      ? 'Seçilen dönemde kullanılabilir bulutsuz NDVI gözlemi bulunamadı.'
      : trend.quality === 'insufficient'
        ? 'NDVI gözlemi var ancak güvenilir trend yönü için veri yetersiz.'
        : undefined,
  };
}

/** Hep 180 gün istenir ve saklanır; ekranlar kendi dönemini bu tek cevaptan alır. */
export async function fetchFieldNdviTimeSeries(
  geometry: any,
  options?: {
    daysBack?: number;
    maxCloudCoverage?: number;
  },
): Promise<NdviTimeSeriesResult> {
  const parcelGeometry = normalizeParcelGeometry(geometry);
  if (!parcelGeometry) {
    throw new Error('NDVI zaman serisi için gerçek Polygon/MultiPolygon parsel geometrisi bulunamadı.');
  }
  const asked = Number(options?.daysBack ?? DEFAULT_DAYS_BACK);
  const daysBack = Math.max(14, Math.min(FULL_DAYS, Number.isFinite(asked) ? asked : DEFAULT_DAYS_BACK));
  const full = await sharedSeries(
    seriesKey(parcelGeometry),
    () => requestNdviTimeSeries(parcelGeometry, { daysBack: FULL_DAYS, maxCloudCoverage: options?.maxCloudCoverage }),
  );
  return cutSeries(full, daysBack);
}

async function requestNdviTimeSeries(
  geometry: any,
  options?: {
    daysBack?: number;
    maxCloudCoverage?: number;
  },
): Promise<NdviTimeSeriesResult> {
  const parcelGeometry =
    normalizeParcelGeometry(geometry);

  if (!parcelGeometry) {
    throw new Error(
      'NDVI zaman serisi için gerçek Polygon/MultiPolygon parsel geometrisi bulunamadı.',
    );
  }

  const rawDaysBack =
    Number(
      options?.daysBack ??
      DEFAULT_DAYS_BACK,
    );

  const daysBack =
    Math.max(
      14,
      Math.min(
        180,
        Number.isFinite(rawDaysBack)
          ? rawDaysBack
          : DEFAULT_DAYS_BACK,
      ),
    );

  const rawCloud =
    Number(
      options?.maxCloudCoverage ??
      DEFAULT_MAX_CLOUD_COVERAGE,
    );

  const maxCloudCoverage =
    Math.max(
      0,
      Math.min(
        100,
        Number.isFinite(rawCloud)
          ? rawCloud
          : DEFAULT_MAX_CLOUD_COVERAGE,
      ),
    );

  let data: any = null;
  let error: any = null;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const answer = await supabase.functions.invoke('satellite-ndvi-timeseries', {
      body: { geometry: parcelGeometry, daysBack, maxCloudCoverage },
    });
    // Ara turda bağlantı koparsa o ana kadar ölçülen günler kullanılır.
    if (data?.success && (answer.error || !answer.data?.success)) break;
    data = answer.data;
    error = answer.error;
    if (error || !data?.success || data.more !== true) break;
  }

  if (error || !data?.success) {
    // Copernicus kotası doluyken aynı uydunun açık arşivinden birkaç kare okunur.
    try {
      const { openNdviSeries, OPEN_SOURCE } = await import('../../../lib/openSentinel');
      const open = await openNdviSeries(parcelGeometry, daysBack, maxCloudCoverage);
      if (open) return { success: true, source: OPEN_SOURCE, ...open, generatedAt: new Date().toISOString(),
        message: open.trend.quality === 'insufficient' ? 'NDVI gözlemi var ancak güvenilir trend yönü için veri yetersiz.' : undefined };
    } catch (openError) { console.warn('Açık uydu serisi okunamadı:', openError); }
  }

  if (error) {
    throw error;
  }

  if (!data?.success) {
    throw new Error(
      data?.message ??
      'NDVI zaman serisi alınamadı.',
    );
  }

  const points:
    NdviTimeSeriesPoint[] =
    Array.isArray(data?.points)
      ? data.points
          .map(normalizePoint)
          .filter(
            (
              point:
                | NdviTimeSeriesPoint
                | null,
            ): point is NdviTimeSeriesPoint =>
              Boolean(point),
          )
      : [];

  const trend =
    normalizeTrend(
      data?.trend,
      points,
    );

  const message =
    data?.message
      ? String(data.message)
      : trend.quality ===
          'insufficient'
        ? 'NDVI gözlemi var ancak güvenilir trend yönü için veri yetersiz.'
        : undefined;

  return {
    success: true,
    source:
      String(
        data?.source ??
        'Copernicus Data Space · Sentinel-2 L2A',
      ),
    period:
      data?.period
        ? {
            from:
              String(
                data.period.from ??
                '',
              ),
            to:
              String(
                data.period.to ??
                '',
              ),
          }
        : undefined,
    points,
    trend,
    generatedAt:
      data?.generatedAt
        ? String(
            data.generatedAt,
          )
        : undefined,
    message,
  };
}
