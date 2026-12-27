import { withSatelliteCache, HOUR, DAY } from './cache.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ParcelGeometry = {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: any;
  };
};

type SatelliteRequest = {
  geometry?: ParcelGeometry;
  daysBack?: number;
  maxCloudCoverage?: number;
  imageDate?: string;
  listScenes?: boolean;
  statisticsOnly?: boolean;
};

type TimeRange = { from: string; to: string };

type CatalogScene = {
  id: string | null;
  datetime: string;
  date: string;
  cloudCoverage: number | null;
};

const TOKEN_URL =
  'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token';

// Güncel Copernicus Data Space Sentinel Hub uç noktaları.
const PROCESS_URL = 'https://sh.dataspace.copernicus.eu/process/v1';
const STATISTICS_URL = 'https://sh.dataspace.copernicus.eu/statistics/v1';
const CATALOG_URL = 'https://sh.dataspace.copernicus.eu/catalog/v1/search';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const safeNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

const buildTimeRange = (daysBack: number): TimeRange => {
  const end = new Date();
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - daysBack);

  return {
    from: `${dateOnly(start)}T00:00:00Z`,
    to: `${dateOnly(end)}T23:59:59Z`,
  };
};

const buildDayTimeRange = (date: string): TimeRange => ({
  from: `${date}T00:00:00Z`,
  to: `${date}T23:59:59Z`,
});

const getToken = async () => {
  const clientId = Deno.env.get('COPERNICUS_CLIENT_ID')?.trim();
  const clientSecret = Deno.env.get('COPERNICUS_CLIENT_SECRET')?.trim();

  if (!clientId || !clientSecret) {
    throw new Error('Copernicus Client ID veya Client Secret bulunamadı.');
  }

  const params = new URLSearchParams();
  params.set('grant_type', 'client_credentials');
  params.set('client_id', clientId);
  params.set('client_secret', clientSecret);

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error('Copernicus OAuth error:', response.status, detail);
    throw new Error('Copernicus yetkilendirmesi başarısız.');
  }

  const data = await response.json();
  if (!data?.access_token) {
    throw new Error('Copernicus access token alınamadı.');
  }

  return String(data.access_token);
};

const collectCoordinates = (
  coordinates: any,
  result: [number, number][] = [],
) => {
  if (!Array.isArray(coordinates)) return result;

  if (
    coordinates.length >= 2 &&
    typeof coordinates[0] === 'number' &&
    typeof coordinates[1] === 'number'
  ) {
    result.push([Number(coordinates[0]), Number(coordinates[1])]);
    return result;
  }

  for (const item of coordinates) collectCoordinates(item, result);
  return result;
};

const calculateBBox = (geometry: ParcelGeometry) => {
  const points = collectCoordinates(geometry.geometry.coordinates);
  if (!points.length) return null;

  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);

  return [
    Math.min(...lngs),
    Math.min(...lats),
    Math.max(...lngs),
    Math.max(...lats),
  ];
};

// 10 m Sentinel-2 pikselini CRS84 derecesine çevirir (enleme göre boylam düzeltmeli).
const resolutionDegrees = (bbox: number[]) => {
  const lat = (bbox[1] + bbox[3]) / 2;
  const meters = 10;
  const resy = meters / 111_320;
  const resx = meters / (111_320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return { resx: Number(resx.toFixed(8)), resy: Number(resy.toFixed(8)) };
};

const makeBounds = (geometry: ParcelGeometry) => ({
  geometry: {
    type: geometry.geometry.type,
    coordinates: geometry.geometry.coordinates,
  },
  properties: {
    crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84',
  },
});

const fetchSceneList = async (
  token: string,
  geometry: ParcelGeometry,
  timeRange: TimeRange,
  maxCloudCoverage: number,
): Promise<CatalogScene[]> => {
  const response = await fetch(CATALOG_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      collections: ['sentinel-2-l2a'],
      datetime: `${timeRange.from}/${timeRange.to}`,
      intersects: geometry.geometry,
      limit: 100,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error('Catalog API error:', response.status, detail);
    throw new Error(`Uydu tarih listesi alınamadı (${response.status}).`);
  }

  const data = await response.json();
  const features = Array.isArray(data?.features) ? data.features : [];

  const scenes = features
    .map((feature: any) => {
      const rawDatetime = String(
        feature?.properties?.datetime ??
          feature?.properties?.start_datetime ??
          '',
      ).trim();

      if (!rawDatetime) return null;

      const parsed = new Date(rawDatetime);
      if (Number.isNaN(parsed.getTime())) return null;

      const cloudCoverage = safeNumber(feature?.properties?.['eo:cloud_cover']);

      return {
        id: feature?.id ? String(feature.id) : null,
        datetime: parsed.toISOString(),
        date: parsed.toISOString().slice(0, 10),
        cloudCoverage,
      } satisfies CatalogScene;
    })
    .filter(Boolean) as CatalogScene[];

  const suitable = scenes.filter(
    (scene) =>
      scene.cloudCoverage === null || scene.cloudCoverage <= maxCloudCoverage,
  );

  suitable.sort(
    (a, b) =>
      new Date(b.datetime).getTime() - new Date(a.datetime).getTime(),
  );

  return suitable;
};

const NDVI_IMAGE_SCRIPT = `
//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B04", "B08", "SCL", "dataMask"] }],
    output: { bands: 4 }
  };
}
function validPixel(scl) {
  return !(scl === 0 || scl === 1 || scl === 3 || scl === 8 || scl === 9 || scl === 10 || scl === 11);
}
function evaluatePixel(sample) {
  if (sample.dataMask === 0 || !validPixel(sample.SCL)) return [0,0,0,0];
  let denom = sample.B08 + sample.B04;
  if (denom === 0) return [0,0,0,0];
  let ndvi = (sample.B08 - sample.B04) / denom;
  if (ndvi < 0.20) return [0.90,0.10,0.08,0.88];
  if (ndvi < 0.35) return [0.96,0.43,0.10,0.86];
  if (ndvi < 0.50) return [0.95,0.76,0.12,0.80];
  if (ndvi < 0.65) return [0.44,0.75,0.24,0.76];
  return [0.05,0.48,0.18,0.76];
}
`;

const TRUE_COLOR_SCRIPT = `
//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B02", "B03", "B04", "SCL", "dataMask"] }],
    output: { bands: 4 }
  };
}
function validPixel(scl) {
  return !(scl === 0 || scl === 1 || scl === 3 || scl === 8 || scl === 9 || scl === 10 || scl === 11);
}
function evaluatePixel(sample) {
  if (sample.dataMask === 0 || !validPixel(sample.SCL)) return [0,0,0,0];
  return [2.5 * sample.B04, 2.5 * sample.B03, 2.5 * sample.B02, 1];
}
`;

const INDEX_STATS_SCRIPT = `
//VERSION=3
function setup() {
  return {
    input: [{
      bands: ["B03", "B04", "B05", "B08", "B11", "SCL", "dataMask"]
    }],
    output: [
      { id: "ndvi", bands: 1, sampleType: "FLOAT32" },
      { id: "ndmi", bands: 1, sampleType: "FLOAT32" },
      { id: "ndre", bands: 1, sampleType: "FLOAT32" },
      { id: "savi", bands: 1, sampleType: "FLOAT32" },
      { id: "gndvi", bands: 1, sampleType: "FLOAT32" },
      { id: "dataMask", bands: 1 }
    ]
  };
}
function validPixel(scl) {
  return !(scl === 0 || scl === 1 || scl === 3 || scl === 8 || scl === 9 || scl === 10 || scl === 11);
}
function ratio(a, b) {
  const d = a + b;
  return d === 0 ? 0 : (a - b) / d;
}
function evaluatePixel(sample) {
  const valid = sample.dataMask === 1 && validPixel(sample.SCL);
  if (!valid) {
    return {
      ndvi: [0], ndmi: [0], ndre: [0], savi: [0], gndvi: [0], dataMask: [0]
    };
  }

  const ndvi = ratio(sample.B08, sample.B04);
  const ndmi = ratio(sample.B08, sample.B11);
  const ndre = ratio(sample.B08, sample.B05);
  const gndvi = ratio(sample.B08, sample.B03);

  const saviDenom = sample.B08 + sample.B04 + 0.5;
  const savi = saviDenom === 0
    ? 0
    : 1.5 * (sample.B08 - sample.B04) / saviDenom;

  return {
    ndvi: [ndvi],
    ndmi: [ndmi],
    ndre: [ndre],
    savi: [savi],
    gndvi: [gndvi],
    dataMask: [1]
  };
}
`;

const responseToBase64 = async (response: Response) => {
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 8192;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }

  return btoa(binary);
};

const fetchImage = async (
  token: string,
  geometry: ParcelGeometry,
  timeRange: TimeRange,
  maxCloudCoverage: number,
  evalscript: string,
) => {
  const response = await fetch(PROCESS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'image/png',
    },
    body: JSON.stringify({
      input: {
        bounds: makeBounds(geometry),
        data: [
          {
            type: 'sentinel-2-l2a',
            dataFilter: {
              timeRange,
              mosaickingOrder: 'mostRecent',
              maxCloudCoverage,
            },
          },
        ],
      },
      output: {
        // 768 px, 10 m'lik uyduda ek ayrıntı getirmeden 4 kat kota harcıyordu.
        width: 384,
        height: 384,
        responses: [
          {
            identifier: 'default',
            format: { type: 'image/png' },
          },
        ],
      },
      evalscript,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error('Process API error:', response.status, detail);
    throw new Error('Sentinel-2 görüntüsü üretilemedi.');
  }

  return responseToBase64(response);
};

// Tüm arama aralığı için günlük (P1D) istatistik: hem en son "parselde gerçekten
// görünen" günü seçmek hem de o günün indekslerini almak için tek çağrı.
const fetchStatistics = async (
  token: string,
  geometry: ParcelGeometry,
  bbox: number[],
  timeRange: TimeRange,
  maxCloudCoverage: number,
) => {
  const { resx, resy } = resolutionDegrees(bbox);
  const response = await fetch(STATISTICS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      input: {
        bounds: makeBounds(geometry),
        data: [
          {
            type: 'sentinel-2-l2a',
            dataFilter: {
              mosaickingOrder: 'mostRecent',
              maxCloudCoverage,
            },
          },
        ],
      },
      aggregation: {
        timeRange,
        aggregationInterval: { of: 'P1D', lastIntervalBehavior: 'EXTEND' },
        resx,
        resy,
        evalscript: INDEX_STATS_SCRIPT,
      },
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error('Statistics API error:', response.status, detail);
    return null;
  }

  return response.json();
};

const extractOutputStats = (item: any, outputId: string) => {
  const stats = item?.outputs?.[outputId]?.bands?.B0?.stats;
  if (!stats) return null;

  const sampleCount = safeNumber(stats.sampleCount) ?? 0;
  const noDataCount = safeNumber(stats.noDataCount) ?? 0;
  const mean = safeNumber(stats.mean);

  if (sampleCount <= noDataCount || mean === null) return null;

  return {
    mean,
    min: safeNumber(stats.min),
    max: safeNumber(stats.max),
  };
};

const validFraction = (item: any) => {
  const stats = item?.outputs?.ndvi?.bands?.B0?.stats;
  const sampleCount = safeNumber(stats?.sampleCount) ?? 0;
  const noDataCount = safeNumber(stats?.noDataCount) ?? 0;
  const mean = safeNumber(stats?.mean);
  if (sampleCount <= 0 || mean === null) return 0;
  return Math.max(0, (sampleCount - noDataCount) / sampleCount);
};

const intervalDate = (item: any) =>
  item?.interval?.from ? String(item.interval.from).slice(0, 10) : '';

// Parsel dışı pikseller de "noData" sayıldığı için eşik, dönemdeki en açık güne
// göre görecelidir: en açık günün en az %80'i kadar görünen en yeni gün seçilir.
// Böylece kar / bulut gölgesi parseli kapattığı günler boş (şeffaf) harita üretmez.
const pickClearDate = (data: any, allowedDates: Set<string> | null) => {
  const intervals = (Array.isArray(data?.data) ? data.data : [])
    .map((item: any) => ({ item, date: intervalDate(item), frac: validFraction(item) }))
    .filter((x: any) => x.date && x.frac > 0 && (!allowedDates || allowedDates.has(x.date)));
  if (!intervals.length) return null;
  const best = Math.max(...intervals.map((x: any) => x.frac));
  const good = intervals
    .filter((x: any) => x.frac >= best * 0.8)
    .sort((a: any, b: any) => b.date.localeCompare(a.date));
  return good[0]?.date ?? null;
};

const rounded = (value: number | null, digits = 3) =>
  value === null ? null : Number(value.toFixed(digits));

const emptyStatistics = () => ({
  latestImageDate: null as string | null,
  ndviAverage: null as number | null,
  ndviMin: null as number | null,
  ndviMax: null as number | null,
  ndmiAverage: null as number | null,
  ndreAverage: null as number | null,
  saviAverage: null as number | null,
  gndviAverage: null as number | null,
});

const extractStatisticsForDate = (data: any, date: string | null) => {
  if (!date) return emptyStatistics();
  const intervals = Array.isArray(data?.data) ? data.data : [];
  const item = intervals.find((x: any) => intervalDate(x) === date);
  if (!item || extractOutputStats(item, 'ndvi') === null) return emptyStatistics();

  const ndvi = extractOutputStats(item, 'ndvi');
  const ndmi = extractOutputStats(item, 'ndmi');
  const ndre = extractOutputStats(item, 'ndre');
  const savi = extractOutputStats(item, 'savi');
  const gndvi = extractOutputStats(item, 'gndvi');

  return {
    latestImageDate: date,
    ndviAverage: rounded(ndvi?.mean ?? null),
    ndviMin: rounded(ndvi?.min ?? null),
    ndviMax: rounded(ndvi?.max ?? null),
    ndmiAverage: rounded(ndmi?.mean ?? null),
    ndreAverage: rounded(ndre?.mean ?? null),
    saviAverage: rounded(savi?.mean ?? null),
    gndviAverage: rounded(gndvi?.mean ?? null),
  };
};

const healthFromNdvi = (
  average: number | null,
  min: number | null,
) => {
  if (average === null) {
    return { status: 'unknown', statusLabel: 'Analiz yapılamadı' };
  }

  if (average >= 0.55 && (min === null || min >= 0.25)) {
    return { status: 'good', statusLabel: 'İyi' };
  }

  if (average >= 0.35) {
    return { status: 'check', statusLabel: 'Kontrol Öneriliyor' };
  }

  return { status: 'alert', statusLabel: 'Dikkat Gerekiyor' };
};

const makeSummary = (
  average: number | null,
  min: number | null,
) => {
  if (average === null) {
    return 'Uygun bulutsuz Sentinel-2 görüntüsü bulunamadı.';
  }

  if (average >= 0.55 && (min === null || min >= 0.25)) {
    return 'Parsel genelinde bitki gelişimi dengeli görünüyor.';
  }

  if (average >= 0.55 && min !== null && min < 0.25) {
    return 'Parselin genel durumu iyi ancak bazı bölgelerde belirgin gelişim farkı görülüyor.';
  }

  if (average >= 0.35) {
    return 'Parselde bitki gelişim farklılıkları görülüyor. Sarı ve turuncu bölgelerin sahada kontrol edilmesi önerilir.';
  }

  return 'Parselde belirgin gelişim zayıflığı görülüyor. Kırmızı bölgelerin öncelikli saha kontrolüne alınması önerilir.';
};

const __handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      {
        success: false,
        error: 'method_not_allowed',
        message: 'Sadece POST destekleniyor.',
      },
      405,
    );
  }

  try {
    const body = (await req.json()) as SatelliteRequest;
    const geometry = body.geometry;

    if (
      !geometry ||
      geometry.type !== 'Feature' ||
      !geometry.geometry ||
      !['Polygon', 'MultiPolygon'].includes(geometry.geometry.type)
    ) {
      return jsonResponse(
        {
          success: false,
          error: 'invalid_geometry',
          message: 'Geçerli parsel GeoJSON geometrisi gerekli.',
        },
        400,
      );
    }

    const bbox = calculateBBox(geometry);
    if (!bbox) {
      return jsonResponse(
        {
          success: false,
          error: 'invalid_geometry',
          message: 'Parsel koordinatları okunamadı.',
        },
        400,
      );
    }

    const daysBack = clamp(Number(body.daysBack ?? 45), 7, 90);
    const maxCloudCoverage = clamp(
      Number(body.maxCloudCoverage ?? 30),
      0,
      100,
    );

    const requestedDate = String(body.imageDate ?? '').trim();
    if (requestedDate) {
      const parsed = new Date(requestedDate + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) || !Number.isFinite(parsed.getTime())
        || dateOnly(parsed) !== requestedDate || requestedDate > dateOnly(new Date())) {
        return jsonResponse({ success: false, message: 'Geçerli bir geçmiş ölçüm tarihi seç.' }, 400);
      }
    }
    const searchTimeRange = requestedDate ? buildDayTimeRange(requestedDate)
      : buildTimeRange(body.listScenes ? clamp(Number(body.daysBack ?? 180), 7, 180) : daysBack);
    const token = await getToken();
    if (body.listScenes) {
      const scenes = await fetchSceneList(token, geometry, searchTimeRange, maxCloudCoverage);
      const dates = [...new Set(scenes.map(scene => scene.date))];
      return jsonResponse({ success: true, dates, source: 'Sentinel-2 L2A', period: searchTimeRange });
    }

    const [scenes, statisticsRaw] = await Promise.all([
      fetchSceneList(token, geometry, searchTimeRange, maxCloudCoverage).catch(() => [] as CatalogScene[]),
      fetchStatistics(token, geometry, bbox, searchTimeRange, maxCloudCoverage),
    ]);

    if (requestedDate && !scenes.some((scene) => scene.date === requestedDate)) {
      return jsonResponse({ success: false, message: 'Bu tarihte uygun uydu ölçümü bulunamadı.' });
    }

    const catalogDates = scenes.length ? new Set(scenes.map((scene) => scene.date)) : null;
    const clearDate = requestedDate || pickClearDate(statisticsRaw, catalogDates);
    // İstatistik servisi yanıt vermezse eski davranış: kataloğun en yeni sahnesi.
    const selectedDate = clearDate ?? scenes[0]?.date ?? null;
    const selectedScene = selectedDate
      ? scenes.find((scene) => scene.date === selectedDate) ?? null
      : null;

    const imageTimeRange = selectedDate
      ? buildDayTimeRange(selectedDate)
      : searchTimeRange;

    // PusulaPDF can retrieve per-scene numerical indices without generating large
    // image payloads on every historical date (the image-only preview is separate).
    const statisticsOnly = body.statisticsOnly === true;
    const [ndviBase64, trueColorBase64] = await Promise.all([
      statisticsOnly ? Promise.resolve(null) : fetchImage(
        token, geometry, imageTimeRange, maxCloudCoverage, NDVI_IMAGE_SCRIPT,
      ),
      statisticsOnly ? Promise.resolve(null) : fetchImage(
        token, geometry, imageTimeRange, maxCloudCoverage, TRUE_COLOR_SCRIPT,
      ),
    ]);

    const statistics = extractStatisticsForDate(statisticsRaw, selectedDate);
    const latestImageDate = selectedDate ?? statistics.latestImageDate;

    const health = healthFromNdvi(
      statistics.ndviAverage,
      statistics.ndviMin,
    );

    const summary = makeSummary(
      statistics.ndviAverage,
      statistics.ndviMin,
    );

    const recommendations =
      health.status === 'good'
        ? [
            'Planlı saha kontrollerini sürdür.',
            'Uydu değişimini periyodik takip et.',
          ]
        : health.status === 'check'
          ? [
              'Sarı ve turuncu bölgeleri sahada kontrol et.',
              'Toprak nemi ve sulama durumunu değerlendir.',
              'Besleme planını gözden geçir.',
            ]
          : [
              'Kırmızı bölgeleri öncelikli saha kontrolüne al.',
              'Sulama, besin ve hastalık belirtilerini kontrol et.',
              'Gerekirse fotoğraf analizi ile ikinci kontrol yap.',
            ];

    return jsonResponse({
      success: true,
      source: 'Copernicus Data Space · Sentinel-2 L2A',
      status: health.status,
      statusLabel: health.statusLabel,
      summary,
      recommendations,
      bbox,
      timeRange: imageTimeRange,
      searchTimeRange,
      latestImageDate,
      ndviAverage: statistics.ndviAverage,
      ndviMin: statistics.ndviMin,
      ndviMax: statistics.ndviMax,
      ndmiAverage: statistics.ndmiAverage,
      ndreAverage: statistics.ndreAverage,
      saviAverage: statistics.saviAverage,
      gndviAverage: statistics.gndviAverage,
      ndviImage: ndviBase64 ? `data:image/png;base64,${ndviBase64}` : null,
      trueColorImage: trueColorBase64 ? `data:image/png;base64,${trueColorBase64}` : null,
      statisticsStatus: statistics.ndviAverage === null
        ? (statisticsRaw === null ? 'statistics-service-unavailable' : 'no-clear-pixels')
        : 'measured',
      statisticsOnly,
      healthyPercent: null,
      warningPercent: null,
      stressedPercent: null,
      selectedSceneId: selectedScene?.id ?? null,
      selectedSceneCloudCoverage: selectedScene?.cloudCoverage ?? null,
      selectedSceneDatetime: selectedScene?.datetime ?? null,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('satellite-field-analysis:', error);

    return jsonResponse(
      {
        success: false,
        error: 'satellite_analysis_error',
        message:
          error instanceof Error
            ? error.message
            : 'Uydu analizi sırasında teknik hata oluştu.',
      },
      200,
    );
  }
};

// Geçmiş tarihli görüntü değişmez: 30 gün. Tarih listesi: 6 saat. Güncel analiz: 12 saat.
Deno.serve(withSatelliteCache(
  'satellite-field-analysis',
  (body) => (body?.imageDate ? 30 * DAY : body?.listScenes ? 6 * HOUR : 12 * HOUR),
  __handler,
));
