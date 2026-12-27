import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { Field, FieldWeatherState, Screen } from '../../types';
import ClassicBottomNav from '../../components/ClassicBottomNav';
import FieldWeatherBoard, { type SoilTile } from '../../features/weather/components/FieldWeatherBoard';
import SprayWeatherGuide from '../../features/weather/components/SprayWeatherGuide';
import { fromToday } from '../../features/weather/services/fieldWeatherView';
import { localForecastDay, type HourlySprayState } from '../../features/weather/services/hourlySprayForecast';
import {
  fetchWaterClimatePoint,
  type WaterClimatePointResult,
} from '../../services/waterClimateService';

type Setter<T> = (value: T) => void;

type DesktopMenuItem = {
  screen: Screen;
  icon?: string;
  label: string;
  badge?: string;
};

type FieldConditionCardsState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  rain30d: WaterClimatePointResult | null;
  et0SevenDay: WaterClimatePointResult | null;
  surfaceTemperature: WaterClimatePointResult | null;
  message: string;
};

type WeatherDetailKey = 'rain-history' | 'soil-temperature' | 'soil-moisture' | 'et0';
type WeatherDetail = { title: string; value: string; lead: string; rows: Array<[string, string]>; note: string };

type WeatherHubScreenProps = {
  cmsRuntimeCss?: string;
  cmsPageFor?: (pageKey: string) => any;
  cmsBlockFor?: (pageKey: string, blockKey: string) => any;
  cmsText?: (block: any, fallback: string) => string;

  realFields?: Field[];
  fieldWeather?: Record<string, FieldWeatherState>;
  fieldHourlyWeather?: Record<string, HourlySprayState>;
  loadFieldHourlyWeather?: (field: Field, force?: boolean) => void | Promise<void>;
  onPlanSprayWindow?: (field: Field, date: string, time: string, until: string) => void;
  weatherHubFieldId?: string;
  nasaPowerState?: {
    status: 'idle' | 'loading' | 'ready' | 'error';
    fieldId?: string;
    fieldName?: string;
    data?: {
      summary?: {
        averageTemperature?: number | null;
        totalPrecipitation?: number | null;
        averageHumidity?: number | null;
        averageWindSpeed?: number | null;
        averageSolarRadiation?: number | null;
      };
      startDate?: string;
      endDate?: string;
      fetchedAt?: string;
    };
    message?: string;
  };

  era5ClimateState?: {
    status: 'idle' | 'loading' | 'ready' | 'error';
    fieldId?: string;
    fieldName?: string;
    data?: {
      source?: string;
      provider?: string;
      period?: { start?: string; end?: string };
      era5LandGrid?: { resolutionDegrees?: number | null };
      era5PrecipGrid?: { resolutionDegrees?: number | null };
      summary?: {
        averageTemperatureC?: number | null;
        totalPrecipitationMm?: number | null;
        averageSoilTemperature0To7CmC?: number | null;
        averageSoilTemperature7To28CmC?: number | null;
        averageSoilMoisture0To7Cm?: number | null;
        averageSoilMoisture7To28Cm?: number | null;
        averageSoilMoisture28To100Cm?: number | null;
        averageSoilMoisture100To255Cm?: number | null;
      };
      fetchedAt?: string;
    };
    message?: string;
  };

  unifiedClimateContext?: {
    fieldId?: string;
    fieldName?: string;
    confidence?: 'high' | 'medium' | 'limited';
    normalized?: {
      averageTemperatureC?: number | null;
      totalPrecipitationMm?: number | null;
      averageHumidityPercent?: number | null;
      averageWindSpeed?: number | null;
      averageSolarRadiation?: number | null;
      soilTemperature0To7CmC?: number | null;
      soilTemperature7To28CmC?: number | null;
      soilMoisture0To7Cm?: number | null;
      soilMoisture7To28Cm?: number | null;
      soilMoisture28To100Cm?: number | null;
      soilMoisture100To255Cm?: number | null;
    };
    notes?: string[];
  } | null;

  sideMenuOpen?: boolean;
  screen?: Screen;
  desktopMenuItems?: DesktopMenuItem[];

  setScreen?: Setter<Screen>;
  setSideMenuOpen?: Setter<boolean>;
  setWeatherHubFieldId?: Setter<string>;

  loadFieldWeather?: (field: Field) => void | Promise<void>;
  weatherDayLabel?: (index: number) => string;
  weatherIcon?: (condition?: string) => string;
  openEra5Map?: () => void;
};

type WeatherPusulaInsight = {
  id: string;
  gozlem: string;
  tone?: 'danger' | 'warning' | 'ok' | 'info';
  yonlendirme?: string;
  guven_skoru?: 'Yüksek' | 'Orta' | 'Düşük';
  fieldName?: string;
  observationDate?: string;
  sources?: string[];
  calendarAction?: {
    fieldId: string;
    title: string;
    reminderType: string;
    notes: string;
  };
};

const WEATHER_AUTO_REFRESH_MS = 8 * 60 * 60 * 1000;
const WEATHER_AUTO_CHECK_MS = 15 * 60 * 1000;

// Aynı uygulama çalışma süresinde aynı tarla için gereksiz tekrar çağrıyı engeller.
// Sayfa tamamen yenilenirse Set sıfırlanır; böylece ekranda veri yoksa bir kez tekrar alınabilir.
const WEATHER_FETCHED_THIS_RUNTIME = new Set<string>();

function weatherFetchStorageKey(fieldId: string) {
  return `tp_weather_last_fetch_v1:${fieldId}`;
}

function readWeatherFetchTimestamp(fieldId: string) {
  try {
    const value = Number(window.localStorage.getItem(weatherFetchStorageKey(fieldId)));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function markWeatherFetchTimestamp(fieldId: string) {
  try {
    window.localStorage.setItem(weatherFetchStorageKey(fieldId), String(Date.now()));
  } catch {
    // localStorage kapalıysa uygulama normal şekilde çalışmaya devam eder.
  }
}

function isRainSignal(day: any) {
  if (!day) return false;

  const probability = Number(day?.precipitationProbability ?? 0);
  const precipitation = Number(day?.precipitation ?? 0);
  const condition = String(day?.condition ?? day?.description ?? '')
    .toLocaleLowerCase('tr-TR');

  return (
    (Number.isFinite(probability) && probability >= 50) ||
    (Number.isFinite(precipitation) && precipitation > 0) ||
    condition.includes('yağ') ||
    condition.includes('sağanak') ||
    condition.includes('rain') ||
    condition.includes('shower') ||
    condition.includes('fırt') ||
    condition.includes('storm') ||
    condition.includes('thunder')
  );
}

function safeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function weatherConditionCenter(field: any) {
  const directLat = safeNumber(field?.parcelCentroidLat ?? field?.parcel_centroid_lat ?? field?.latitude);
  const directLng = safeNumber(field?.parcelCentroidLng ?? field?.parcel_centroid_lng ?? field?.longitude);

  if (directLat !== null && directLng !== null) {
    return { latitude: directLat, longitude: directLng };
  }

  const geometry = field?.parcelGeometry?.geometry ?? field?.parcelGeometry ?? field?.parcel_geometry?.geometry ?? field?.parcel_geometry;
  const points: Array<[number, number]> = [];

  const collect = (value: any) => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))) {
      points.push([Number(value[0]), Number(value[1])]);
      return;
    }
    value.forEach(collect);
  };

  collect(geometry?.coordinates);
  if (!points.length) return null;

  const longitude = points.reduce((sum, point) => sum + point[0], 0) / points.length;
  const latitude = points.reduce((sum, point) => sum + point[1], 0) / points.length;
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? { latitude, longitude }
    : null;
}

function providerDisplayName(name: string | undefined, index: number) {
  const expected = ['ECMWF', 'GFS', 'DWD ICON'];
  const clean = String(name ?? '').trim();

  if (!clean || /^kaynak\s*\d+$/i.test(clean)) {
    return expected[index] ?? `Kaynak ${index + 1}`;
  }

  return clean;
}

export default function WeatherHubScreen(props: WeatherHubScreenProps) {
  const {
    cmsRuntimeCss = '',
    realFields = [],
    fieldWeather = {},
    fieldHourlyWeather = {},
    loadFieldHourlyWeather = () => undefined,
    weatherHubFieldId = '',
    nasaPowerState = { status: 'idle' },
    era5ClimateState = { status: 'idle' },
    unifiedClimateContext = null,
    setScreen = () => undefined,
    setWeatherHubFieldId = () => undefined,
    loadFieldWeather = () => undefined,
  } = props;

  const [sprayGuideOpen, setSprayGuideOpen] = useState(false);
  const [detailOpen, setDetailOpen] =
    useState<WeatherDetailKey | null>(null);
  const [fieldConditionCards, setFieldConditionCards] = useState<FieldConditionCardsState>({
    status: 'idle',
    rain30d: null,
    et0SevenDay: null,
    surfaceTemperature: null,
    message: '',
  });

  // Ana sayfadaki ilaçlama düğmesi pencereyi doğrudan açar.
  useEffect(() => {
    const open = () => setSprayGuideOpen(true);
    window.addEventListener('tp-open-spray-guide', open);
    return () => window.removeEventListener('tp-open-spray-guide', open);
  }, []);

  useEffect(() => {
    if ((!sprayGuideOpen && !detailOpen) || typeof document === 'undefined') return;

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setSprayGuideOpen(false);
      setDetailOpen(null);
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [sprayGuideOpen, detailOpen]);

  const safeFields = Array.isArray(realFields) ? realFields : [];
  const fallbackField = safeFields[0] ?? null;
  const weatherField =
    safeFields.find((field) => String(field.id) === String(weatherHubFieldId)) ??
    fallbackField;

  const weatherKey = weatherField ? String(weatherField.id) : '';
  const conditionCenter = weatherConditionCenter(weatherField);

  useEffect(() => {
    if (!weatherKey || !conditionCenter) {
      setFieldConditionCards({
        status: weatherKey ? 'error' : 'idle',
        rain30d: null,
        et0SevenDay: null,
        surfaceTemperature: null,
        message: weatherKey ? 'Tarla koşulları için tarla koordinatı bulunamadı.' : '',
      });
      return;
    }

    let active = true;
    setFieldConditionCards((current) => ({ ...current, status: 'loading', message: '' }));

    void Promise.allSettled([
      fetchWaterClimatePoint(
        conditionCenter.latitude,
        conditionCenter.longitude,
        'rain_history',
        30,
      ),
      fetchWaterClimatePoint(
        conditionCenter.latitude,
        conditionCenter.longitude,
        'et0_fao_evapotranspiration',
        7,
      ),
      fetchWaterClimatePoint(
        conditionCenter.latitude,
        conditionCenter.longitude,
        'surface_temperature',
        7,
      ),
    ]).then((results) => {
      if (!active) return;

      const value = (index: number) =>
        results[index]?.status === 'fulfilled'
          ? (results[index] as PromiseFulfilledResult<WaterClimatePointResult>).value
          : null;

      const rain30d = value(0);
      const et0SevenDay = value(1);
      const surfaceTemperature = value(2);
      const usable = Boolean(rain30d || et0SevenDay || surfaceTemperature);

      setFieldConditionCards({
        status: usable ? 'ready' : 'error',
        rain30d,
        et0SevenDay,
        surfaceTemperature,
        message: usable
          ? ''
          : 'Tarla koşulları şu anda alınamadı. Kayıtlı veri varsa sonraki açılışta kullanılacaktır.',
      });
    });

    return () => {
      active = false;
    };
  }, [
    weatherKey,
    conditionCenter?.latitude,
    conditionCenter?.longitude,
  ]);
  useEffect(() => {
    if (!weatherField) return;
    const update = () => { if (document.visibilityState === 'visible') void loadFieldHourlyWeather(weatherField); };
    update();
    const timer = window.setInterval(update, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, [weatherKey, weatherField, loadFieldHourlyWeather]);
  const weatherState =
    (weatherKey ? fieldWeather?.[weatherKey] : null) ??
    ({
      status: 'idle',
      forecast: [],
      providers: [],
    } as FieldWeatherState);

  const hourlyState = fieldHourlyWeather[weatherKey];
  const hourly = hourlyState?.data ?? null;
  const now = Date.now();
  const todayKey = localForecastDay(now, hourly?.timezone ?? 'Europe/Istanbul');
  const consensus = fromToday(Array.isArray(weatherState?.forecast) ? weatherState.forecast : [], todayKey).slice(0, 5);

  const providers = Array.isArray(weatherState?.providers)
    ? weatherState.providers.slice(0, 3)
    : [];

  const tableSources = [0, 1, 2].map((index) => {
    const provider = providers[index];

    return {
      name: providerDisplayName(provider?.name, index),
      forecast: fromToday(Array.isArray(provider?.forecast) ? provider.forecast : [], todayKey).slice(0, 5),
      available: Boolean(provider?.forecast?.length),
    };
  });

  const hasWeatherData =
    consensus.length > 0 || providers.some((provider) => Boolean(provider?.forecast?.length));

  // Kullanıcının bastığı Yenile / Tekrar Dene çağrıları 8 saatlik sayacı yeniden başlatır.
  // Manuel yenileme her zaman serbesttir; 8 saat sınırı otomatik çağrılar içindir.
  const refreshWeatherNow = (field: Field) => {
    const fieldId = String(field.id);
    WEATHER_FETCHED_THIS_RUNTIME.add(fieldId);
    markWeatherFetchTimestamp(fieldId);
    return loadFieldWeather(field);
  };

  const firstDay = consensus[0] ?? tableSources.find((source) => source.available)?.forecast[0];
  const windSpeed = safeNumber(firstDay?.windSpeed);
  const rainChance = safeNumber(firstDay?.precipitationProbability) ?? 0;
  const tempMax = safeNumber(firstDay?.tempMax);
  const tempMin = safeNumber(firstDay?.tempMin);

  const nasaMatchesField =
    !nasaPowerState.fieldId ||
    String(nasaPowerState.fieldId) === String(weatherField?.id ?? '');

  const climateTone =
    nasaPowerState.status === 'error'
      ? 'error'
      : nasaPowerState.status === 'ready' && nasaMatchesField
        ? 'ready'
        : nasaPowerState.status === 'loading'
          ? 'loading'
          : 'idle';

  const era5MatchesField =
    !era5ClimateState.fieldId ||
    String(era5ClimateState.fieldId) === String(weatherField?.id ?? '');

  const era5Summary = era5MatchesField ? era5ClimateState.data?.summary : undefined;
  const soilTempSurface = safeNumber(era5Summary?.averageSoilTemperature0To7CmC);
  const soilTempRoot = safeNumber(era5Summary?.averageSoilTemperature7To28CmC);
  const soilMoistureSurface = safeNumber(era5Summary?.averageSoilMoisture0To7Cm);
  const soilMoistureRoot = safeNumber(era5Summary?.averageSoilMoisture7To28Cm);

  const era5Tone =
    era5ClimateState.status === 'error'
      ? 'error'
      : era5ClimateState.status === 'ready' && era5MatchesField
        ? 'ready'
        : era5ClimateState.status === 'loading'
          ? 'loading'
          : 'idle';

  const combinedClimateReady = climateTone === 'ready' || era5Tone === 'ready';

  const rain30dValue = safeNumber(fieldConditionCards.rain30d?.stats?.average);
  const et0SevenDayValue = safeNumber(fieldConditionCards.et0SevenDay?.stats?.average);
  const surfaceTemperatureValue =
    soilTempSurface ?? safeNumber(fieldConditionCards.surfaceTemperature?.stats?.average);
  const surfaceMoisture =
    soilMoistureSurface ?? safeNumber(unifiedClimateContext?.normalized?.soilMoisture0To7Cm);
  const rootMoisture =
    soilMoistureRoot ?? safeNumber(unifiedClimateContext?.normalized?.soilMoisture7To28Cm);

  const tr1 = (value: number) => value.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const percent = (value: number | null) => (value === null ? '—' : `%${Math.round(value * 100)}`);
  const period = (value: { start: string; end: string } | undefined, fallback: string) => {
    if (!value) return fallback;
    const short = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
    return `${short(value.start)} – ${short(value.end)}`;
  };
  const et0DayCount = safeNumber(fieldConditionCards.et0SevenDay?.stats?.validCellCount) ?? 7;
  const et0DailyAverage = et0SevenDayValue === null || et0DayCount <= 0 ? null : et0SevenDayValue / et0DayCount;
  const et0Text = et0DailyAverage === null ? 'Veri bekleniyor'
    : et0DailyAverage >= 5 ? 'Hava topraktan çok su çekiyor'
      : et0DailyAverage >= 2 ? 'Hava orta düzeyde su çekiyor' : 'Hava topraktan az su çekiyor';
  const rainText = rain30dValue === null ? 'Kayıt bekleniyor'
    : rain30dValue < 20 ? 'Son 30 gün kurak geçmiş' : rain30dValue < 50 ? 'Son 30 günde orta yağış' : 'Son 30 gün yağışlı geçmiş';
  const soilText = surfaceTemperatureValue === null ? 'Veri bekleniyor'
    : surfaceTemperatureValue <= 8 ? 'Üst toprak soğuk' : surfaceTemperatureValue >= 30 ? 'Üst toprak sıcak' : 'Üst toprak ılıman';

  const details: Record<WeatherDetailKey, WeatherDetail> = {
    'rain-history': {
      title: 'Son 30 günün yağışı',
      value: rain30dValue === null ? '—' : `${tr1(rain30dValue)} mm`,
      lead: `${rainText}. 1 mm yağış, dekara 1 ton su demektir.`,
      rows: [
        ['Tarih', period(fieldConditionCards.rain30d?.period, 'Son 30 gün')],
        ['En yağışlı gün', fieldConditionCards.rain30d ? `${tr1(fieldConditionCards.rain30d.stats.max)} mm` : '—'],
        ['Kaynak', fieldConditionCards.rain30d?.source ?? 'ERA5 / Open-Meteo Arşiv'],
      ],
      note: 'Tarla çevresinin model kaydıdır. Yağış ölçerin varsa ona güven.',
    },
    'soil-temperature': {
      title: 'Toprak sıcaklığı',
      value: surfaceTemperatureValue === null ? '—' : `${tr1(surfaceTemperatureValue)}°C`,
      lead: `${soilText}. Son 7 günün ortalaması.`,
      rows: [
        ['0–7 cm', soilTempSurface === null ? '—' : `${tr1(soilTempSurface)}°C`],
        ['7–28 cm', soilTempRoot === null ? '—' : `${tr1(soilTempRoot)}°C`],
        ['Kaynak', fieldConditionCards.surfaceTemperature?.source ?? 'ERA5-Land'],
      ],
      note: 'Model değeridir; toprağa batırılan termometrenin yerini tutmaz.',
    },
    'soil-moisture': {
      title: 'Toprak nemi',
      value: percent(surfaceMoisture),
      lead: 'Toprağın hacminin ne kadarı su. Son 7 günün ortalaması.',
      rows: [
        ['0–7 cm', percent(surfaceMoisture)],
        ['7–28 cm', percent(rootMoisture)],
        ['Kaynak', 'ERA5-Land'],
      ],
      note: era5ClimateState.status === 'error'
        ? 'Toprak nemi şu anda alınamadı; sonraki açılışta yeniden denenir.'
        : 'Bölge modelidir, tarlandaki sulamayı görmez. Sulamadan önce toprağı elle kontrol et.',
    },
    et0: {
      title: 'Havanın çektiği su',
      value: et0DailyAverage === null ? '—' : `${tr1(et0DailyAverage)} mm / gün`,
      lead: `${et0Text}. Güneş, rüzgâr ve sıcaklığın topraktan ve bitkiden aldığı su (ET₀).`,
      rows: [
        ['7 günde toplam', et0SevenDayValue === null ? '—' : `${tr1(et0SevenDayValue)} mm`],
        ['Tarih', period(fieldConditionCards.et0SevenDay?.period, 'Son 7 gün')],
        ['Kaynak', fieldConditionCards.et0SevenDay?.source ?? 'ERA5-Land / Open-Meteo Arşiv'],
      ],
      note: 'Verilecek sulama miktarı değildir; ürün, gelişme dönemi ve yağışla birlikte hesaplanır.',
    },
  };
  const detail = detailOpen ? details[detailOpen] : null;
  const soil: SoilTile[] = [
    { key: 'rain', label: 'Son 30 gün yağış', value: rain30dValue === null ? '—' : `${tr1(rain30dValue)} mm`, sub: rainText, onOpen: () => setDetailOpen('rain-history') },
    { key: 'et0', label: 'Havanın çektiği su', value: et0DailyAverage === null ? '—' : `${tr1(et0DailyAverage)} mm/gün`, sub: et0Text, onOpen: () => setDetailOpen('et0') },
    { key: 'temp', label: 'Toprak sıcaklığı', value: surfaceTemperatureValue === null ? '—' : `${tr1(surfaceTemperatureValue)}°C`, sub: soilText, onOpen: () => setDetailOpen('soil-temperature') },
    ...(surfaceMoisture !== null ? [{ key: 'moist', label: 'Toprak nemi', value: percent(surfaceMoisture), sub: 'Üst toprak, hacimce su', onOpen: () => setDetailOpen('soil-moisture') }] : []),
  ];

  const todayModelDays = tableSources
    .map((source) => source.forecast?.[0])
    .filter(Boolean);
  const modelCount = todayModelDays.length;
  const rainVotes = todayModelDays.filter(isRainSignal).length;
  const dryVotes = Math.max(0, modelCount - rainVotes);
  const majorityRain = modelCount >= 2 && rainVotes > dryVotes;
  const modelsDisagree = modelCount >= 2 && rainVotes > 0 && dryVotes > 0;

  /* =========================================================
     PUSULA · ÜRÜN + TARİH + HAVA + TOPRAK KARAR MOTORU
     ---------------------------------------------------------
     Amaç hava durumunu tekrar etmek değil; seçili tarlada
     bugün ne yapılmasının daha mantıklı olduğunu söylemek.

     Not: ERA5-Land toprak nemi model tabanlıdır; parsel sensörü
     veya laboratuvar ölçümü değildir. Bu yüzden sulama kararı
     özellikle sınır değerlerde ihtiyatlı dille verilir.
     ========================================================= */

  const pusulaNow = new Date();
  const pusulaMonth = pusulaNow.getMonth() + 1;
  const pusulaMonthLabel = pusulaNow.toLocaleDateString('tr-TR', {
    month: 'long',
  });
  const pusulaDateLabel = pusulaNow.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
  });

  const fieldNameForPusula = String(
    (weatherField as any)?.name ?? 'Seçili tarla',
  ).trim();
  const cropNameForPusula = String(
    (weatherField as any)?.crop ?? (weatherField as any)?.product ?? '',
  ).trim();
  const cropLabelForPusula = cropNameForPusula || 'kayıtlı ürün';

  const normalizedCrop = cropNameForPusula
    .toLocaleLowerCase('tr-TR')
    .replaceAll('ı', 'i')
    .replaceAll('ş', 's')
    .replaceAll('ğ', 'g')
    .replaceAll('ü', 'u')
    .replaceAll('ö', 'o')
    .replaceAll('ç', 'c');

  const orchardCrop = /(kiraz|elma|armut|seftali|kayisi|erik|uzum|zeytin|findik|ceviz|nar|narenciye|portakal|mandalina|limon)/.test(
    normalizedCrop,
  );
  const warmSeasonCrop = /(misir|aycicegi|pamuk|seker pancari|patates|domates|biber|kavun|karpuz|salatalik|soya|fasulye)/.test(
    normalizedCrop,
  );
  const coolSeasonCereal = /(bugday|arpa|cavdar|yulaf|tritikale)/.test(
    normalizedCrop,
  );

  const warmSeason = pusulaMonth >= 5 && pusulaMonth <= 9;
  const coldSeason = pusulaMonth === 12 || pusulaMonth <= 2;

  const decisionForecast =
    consensus.length > 0
      ? consensus
      : tableSources.find((source) => source.forecast.length > 0)?.forecast ?? [];

  const next48Hours = decisionForecast.slice(0, 2);
  const next72Hours = decisionForecast.slice(0, 3);
  const rainLikelyNext48h = next48Hours.some(isRainSignal);
  const rainLikelyNext72h = next72Hours.some(isRainSignal);
  const dryWindowNext72h =
    next72Hours.length >= 2 && next72Hours.every((day: any) => !isRainSignal(day));

  const maxTempNext72h = next72Hours.reduce<number | null>((max, day: any) => {
    const value = safeNumber(day?.tempMax);
    if (value === null) return max;
    return max === null ? value : Math.max(max, value);
  }, null);

  const minTempNext72h = next72Hours.reduce<number | null>((min, day: any) => {
    const value = safeNumber(day?.tempMin);
    if (value === null) return min;
    return min === null ? value : Math.min(min, value);
  }, null);

  // ERA5 hazır değilse birleşik iklim bağlamındaki aynı değişkenleri kullan.
  const surfaceMoistureForPusula =
    soilMoistureSurface ??
    safeNumber(unifiedClimateContext?.normalized?.soilMoisture0To7Cm);
  const rootMoistureForPusula =
    soilMoistureRoot ??
    safeNumber(unifiedClimateContext?.normalized?.soilMoisture7To28Cm);

  const surfaceMoistureLow =
    surfaceMoistureForPusula !== null && surfaceMoistureForPusula < 0.18;
  const rootMoistureLow =
    rootMoistureForPusula !== null && rootMoistureForPusula < 0.20;
  const surfaceMoistureComfortable =
    surfaceMoistureForPusula !== null && surfaceMoistureForPusula >= 0.24;
  const rootMoistureComfortable =
    rootMoistureForPusula !== null && rootMoistureForPusula >= 0.24;
  const hasSoilMoisture =
    surfaceMoistureForPusula !== null || rootMoistureForPusula !== null;

  const currentConditionForPusula = String(
    (firstDay as any)?.condition ?? (firstDay as any)?.description ?? '',
  ).toLocaleLowerCase('tr-TR');

  const stormSignal =
    currentConditionForPusula.includes('fırt') ||
    currentConditionForPusula.includes('storm') ||
    currentConditionForPusula.includes('thunder') ||
    currentConditionForPusula.includes('şimş');

  const heatSignal =
    (maxTempNext72h ?? tempMax ?? -Infinity) >= 34;
  const severeHeatSignal =
    (maxTempNext72h ?? tempMax ?? -Infinity) >= 37;
  const frostSignal =
    (minTempNext72h ?? tempMin ?? Infinity) <= 2;
  const sprayWindRisk = windSpeed !== null && windSpeed >= 20;
  const strongWindRisk = windSpeed !== null && windSpeed >= 30;

  // Ürünün takvimsel bağlamını kaba ama güvenli şekilde kullan.
  // Ekim/çeşit/gelişim evresi bilinmediği için kesin fenoloji uydurulmaz.
  let cropSeasonContext = `${pusulaMonthLabel} dönemi`;
  if (orchardCrop && warmSeason) {
    cropSeasonContext = `${pusulaMonthLabel} ayında bahçe ürünü için aktif sezon`;
  } else if (warmSeasonCrop && warmSeason) {
    cropSeasonContext = `${pusulaMonthLabel} ayında sıcak dönem ürünü için aktif sezon`;
  } else if (coolSeasonCereal && pusulaMonth >= 10) {
    cropSeasonContext = `${pusulaMonthLabel} ayında serin dönem tahılı için sezon başlangıcı`;
  } else if (coolSeasonCereal && pusulaMonth >= 6 && pusulaMonth <= 8) {
    cropSeasonContext = `${pusulaMonthLabel} ayında serin dönem tahılı için hasat/hasat sonrası döneme denk gelebilen zaman`;
  } else if (coldSeason) {
    cropSeasonContext = `${pusulaMonthLabel} ayında soğuk dönem koşulları`;
  }

  const evidence: string[] = [];
  if (cropNameForPusula) evidence.push(`ürün: ${cropNameForPusula}`);
  evidence.push(`tarih: ${pusulaDateLabel}`);

  if (rainChance > 0) {
    evidence.push(`bugün yağış olasılığı %${Math.round(rainChance)}`);
  }
  if (modelCount >= 2) {
    evidence.push(`${modelCount} modelden ${rainVotes} tanesi yağış sinyali veriyor`);
  }
  if (windSpeed !== null) {
    evidence.push(`rüzgâr ${Math.round(windSpeed)} km/sa`);
  }
  if (maxTempNext72h !== null) {
    evidence.push(`önümüzdeki 3 gün en yüksek ${Math.round(maxTempNext72h)}°C`);
  } else if (tempMax !== null) {
    evidence.push(`bugün en yüksek ${Math.round(tempMax)}°C`);
  }
  if (surfaceMoistureForPusula !== null) {
    evidence.push(
      `yüzey toprak nemi ${surfaceMoistureForPusula.toFixed(3)} m³/m³`,
    );
  }
  if (rootMoistureForPusula !== null) {
    evidence.push(
      `kök bölgesi nemi ${rootMoistureForPusula.toFixed(3)} m³/m³`,
    );
  }

  let weatherPusulaObservation = '';
  let weatherPusulaGuidance = '';

  const cropPrefix = cropNameForPusula
    ? `${cropNameForPusula} için`
    : 'Bu tarla için';

  if (!weatherField || (!firstDay && modelCount === 0)) {
    weatherPusulaObservation = `${fieldNameForPusula} için hava verileri henüz hazır değil.`;
    weatherPusulaGuidance =
      'Tahmin verileri geldiğinde ürün, tarih, yağış, rüzgâr, sıcaklık ve toprak nemini birlikte değerlendirip saha kararını söyleyeceğim.';
  } else if (!cropNameForPusula) {
    weatherPusulaObservation =
      `${fieldNameForPusula} için hava verisi hazır, fakat ürün bilgisi kayıtlı değil.`;
    weatherPusulaGuidance =
      'Ürün bilgisi eklenirse sulama, ilaçlama ve mevsimsel saha önerisini ürün özelinde daraltabilirim.';
  } else if (frostSignal) {
    weatherPusulaObservation =
      `${cropPrefix} don riski öne çıkıyor. Hassas dokular ve yeni gelişen kısımlar için bugün koruma planını kontrol et.`;
    weatherPusulaGuidance =
      `Neden: ${[...evidence, cropSeasonContext].slice(0, 4).join('; ')}.`;
  } else if (stormSignal || rainChance >= 60 || majorityRain) {
    weatherPusulaObservation =
      `${cropPrefix} bugün ilaçlama veya yapraktan gübreleme uygun görünmüyor. Yağış uygulamanın etkisini azaltabilir.`;
    weatherPusulaGuidance =
      `Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (sprayWindRisk && (rainLikelyNext48h || strongWindRisk)) {
    weatherPusulaObservation =
      `${cropPrefix} ilaçlama ve yaprak uygulamasını daha sakin bir pencereye bırak.`;
    weatherPusulaGuidance =
      `Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (
    warmSeason &&
    !rainLikelyNext72h &&
    (surfaceMoistureLow || rootMoistureLow) &&
    (heatSignal || warmSeasonCrop || orchardCrop)
  ) {
    // Yaz/sıcak sezon + kuru tahmin + düşük model nemi: sulama kontrolü öncelikli.
    // Serin dönem tahıllarında yaz aylarında doğrudan "sula" demeyiz; ürün evresi bilinmeyebilir.
    if (coolSeasonCereal && pusulaMonth >= 6 && pusulaMonth <= 8) {
      weatherPusulaObservation =
        `${cropPrefix} toprak nemi düşük sinyal veriyor; ancak takvim hasat/hasat sonrası döneme denk gelebilir.`;
      weatherPusulaGuidance =
        `Sulamayı doğrudan başlatmak yerine ürünün hâlâ aktif gelişimde olup olmadığını kontrol et. Neden: ${evidence.slice(0, 4).join('; ')}.`;
    } else {
      weatherPusulaObservation =
        `${cropPrefix} sulama kontrolü bugün öncelikli görünüyor. Sıcak/kuru hava ile düşük toprak nemi aynı yönde sinyal veriyor.`;
      weatherPusulaGuidance =
        `Özellikle sabah erken veya akşam saatlerinde saha nemini doğrula; gerekiyorsa sulamayı planla. Neden: ${evidence.slice(0, 4).join('; ')}.`;
    }
  } else if (
    warmSeason &&
    !rainLikelyNext72h &&
    severeHeatSignal &&
    !hasSoilMoisture
  ) {
    weatherPusulaObservation =
      `${cropPrefix} sıcak ve kuru bir dönem var, fakat toprak nemi verisi yok.`;
    weatherPusulaGuidance =
      `Kesin sulama kararı vermeden önce kök bölgesi nemini kontrol et. Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (
    rainLikelyNext48h &&
    (surfaceMoistureComfortable || rootMoistureComfortable)
  ) {
    weatherPusulaObservation =
      `${cropPrefix} şu an ek sulama için güçlü bir gerekçe görünmüyor. Toprak nemi yeterli sinyal verirken yağış da yaklaşıyor.`;
    weatherPusulaGuidance =
      `Sulamayı erteleyip yağış sonrasında nemi yeniden kontrol et. Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (rainLikelyNext48h) {
    weatherPusulaObservation =
      `${cropPrefix} sulamayı kesinleştirmeden önce yaklaşan yağışı beklemek daha mantıklı görünüyor.`;
    weatherPusulaGuidance =
      `İlaçlama yapacaksan yağış penceresini de hesaba kat. Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (
    warmSeason &&
    heatSignal &&
    (surfaceMoistureComfortable || rootMoistureComfortable)
  ) {
    weatherPusulaObservation =
      `${cropPrefix} hava sıcak olsa da toprak nemi şu an yeterli sinyal veriyor; acil sulama öne çıkmıyor.`;
    weatherPusulaGuidance =
      `Nemi izlemeye devam et ve öğle sıcağında yaprak uygulamasından kaçın. Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (modelsDisagree) {
    weatherPusulaObservation =
      `${cropPrefix} yağış konusunda modeller ayrışıyor. Bugün kritik uygulamayı kesinleştirmek için tahmini yeniden kontrol etmek daha güvenli.`;
    weatherPusulaGuidance =
      `Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (dryWindowNext72h && !sprayWindRisk) {
    weatherPusulaObservation =
      `${cropPrefix} önümüzdeki birkaç gün yağış ve rüzgâr açısından uygun bir saha penceresi var.`;
    weatherPusulaGuidance =
      `İlaçlama veya yaprak uygulaması planlıysa ürün etiketi ve mevcut gelişim dönemini de kontrol ederek bu pencereyi değerlendirebilirsin. Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else if (surfaceMoistureLow || rootMoistureLow) {
    weatherPusulaObservation =
      `${cropPrefix} toprak nemi düşük sinyal veriyor, fakat hava koşulları tek başına hemen sulama kararı vermek için yeterli değil.`;
    weatherPusulaGuidance =
      `Kök bölgesi nemini sahada doğrula ve ${cropSeasonContext.toLocaleLowerCase('tr-TR')} olduğunu hesaba kat. Neden: ${evidence.slice(0, 4).join('; ')}.`;
  } else {
    weatherPusulaObservation =
      `${fieldNameForPusula} · ${cropLabelForPusula}: bugün belirgin bir hava riski öne çıkmıyor.`;
    weatherPusulaGuidance =
      `Saha işlerini sürdürebilirsin; sulama kararında toprak nemini, ilaçlamada yağış ve rüzgârı esas almaya devam et. ${cropSeasonContext}.`;
  }

  const weatherPusulaConfidence: 'Yüksek' | 'Orta' | 'Düşük' =
    modelCount >= 3 && !modelsDisagree && cropNameForPusula
      ? 'Yüksek'
      : (modelCount >= 2 || combinedClimateReady) && cropNameForPusula
        ? 'Orta'
        : 'Düşük';

  const weatherPusulaInsight: WeatherPusulaInsight = {
    id: [
      'weather-v2',
      weatherKey || 'no-field',
      normalizedCrop || 'no-crop',
      pusulaNow.toISOString().slice(0, 10),
      weatherState.status,
      Math.round(rainChance),
      windSpeed === null ? 'nw' : Math.round(windSpeed),
      tempMax === null ? 'ntx' : Math.round(tempMax),
      tempMin === null ? 'ntn' : Math.round(tempMin),
      `${rainVotes}of${modelCount}`,
      surfaceMoistureForPusula === null
        ? 'nsm'
        : surfaceMoistureForPusula.toFixed(3),
      rootMoistureForPusula === null ? 'nrm' : rootMoistureForPusula.toFixed(3),
    ].join('-'),
    gozlem: weatherPusulaObservation,
    tone: !hasWeatherData || !cropNameForPusula ? 'info' : frostSignal ? 'danger'
      : stormSignal || rainChance >= 60 || majorityRain || sprayWindRisk || rainLikelyNext48h || modelsDisagree || surfaceMoistureLow || rootMoistureLow ? 'warning' : 'ok',
    yonlendirme: weatherPusulaGuidance,
    guven_skoru: weatherPusulaConfidence,
    fieldName: fieldNameForPusula,
    observationDate: pusulaNow.toISOString().slice(0, 10),
    sources: [
      ...((modelCount >= 1) ? [`${modelCount} hava tahmin kaynağı`] : []),
      ...(windSpeed !== null ? [`Rüzgâr: ${Math.round(windSpeed)} km/sa`] : []),
      ...(minTempNext72h !== null ? [`3 günlük en düşük sıcaklık: ${Math.round(minTempNext72h)}°C`] : []),
      ...(surfaceMoistureForPusula !== null ? ['Model tabanlı toprak nemi'] : []),
    ],
    // Invite the farmer to schedule a *field check*, not a pesticide,
    // irrigation or frost-treatment decision without local confirmation.
    calendarAction: hasWeatherData && frostSignal ? {
      fieldId: weatherKey,
      title: `${fieldNameForPusula} · Don riski için saha kontrolü`,
      reminderType: 'Kontrol',
      notes: `Pusula hava değerlendirmesi: ${weatherPusulaObservation} ${weatherPusulaGuidance}`.slice(0, 850),
    } : undefined,
  };

  // Global üst başlıktaki Pusula'ya yalnızca gerçek hava verisinden üretilen
  // güncel öneriyi gönderir. Görsel yerleşime hiçbir şey eklemez/değiştirmez.
  useEffect(() => {
    if (typeof window === 'undefined' || !hasWeatherData || !weatherKey) return;

    // Publish only an actual field forecast. A fallback "weather is not ready"
    // must never overwrite a genuine insight or appear as real Pusula advice.
    // Global header yeniden mount olsa bile son gerçek tarla yorumunu koru.
    try {
      window.localStorage.setItem(
        'tp_pusula_weather_latest_v3',
        JSON.stringify({
          fieldName: fieldNameForPusula,
          fieldId: weatherKey,
          crop: cropNameForPusula,
          savedAt: Date.now(),
          insight: weatherPusulaInsight,
        }),
      );
    } catch {
      // localStorage kapalıysa custom event yine çalışır.
    }

    const timer = window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('tp-pusula-insight', {
          detail: {
            screen: 'weatherHub',
            fieldName: fieldNameForPusula,
            fieldId: weatherKey,
            crop: cropNameForPusula,
            insight: weatherPusulaInsight,
            // İlk otomatik konuşma yalnızca gerçek tahmin verisi geldikten sonra yapılır.
            autoEligible: hasWeatherData,
          },
        }),
      );
    }, 220);

    return () => window.clearTimeout(timer);
  }, [weatherPusulaInsight.id, hasWeatherData, fieldNameForPusula, weatherKey, cropNameForPusula]);

  // Hava API'lerini sayfaya her girişte çağırma.
  // Otomatik yenileme tarla bazında en fazla 8 saatte bir yapılır.
  // Ekran 8 saatten uzun açık kalırsa 15 dakikada bir yalnızca sürenin dolup dolmadığı kontrol edilir;
  // bu kontrol API çağrısı değildir.
  useEffect(() => {
    if (!weatherField || !weatherKey || typeof window === 'undefined') return;

    let disposed = false;

    const maybeRefreshWeather = () => {
      if (disposed || weatherState.status === 'loading') return;

      const now = Date.now();
      const lastFetchAt = readWeatherFetchTimestamp(weatherKey);
      const isFresh =
        lastFetchAt > 0 && now - lastFetchAt < WEATHER_AUTO_REFRESH_MS;
      const alreadyTriedThisRuntime = WEATHER_FETCHED_THIS_RUNTIME.has(weatherKey);

      // Ana ekran seçili tarlanın tahminini yeni aldıysa tekrar API çağırma.
      if (hasWeatherData && !alreadyTriedThisRuntime) {
        WEATHER_FETCHED_THIS_RUNTIME.add(weatherKey);
        markWeatherFetchTimestamp(weatherKey);
        return;
      }

      // Veri zaten bellekteyse ve 8 saat dolmadıysa hiçbir ağ çağrısı yapma.
      if (hasWeatherData && isFresh) return;

      // Bu çalışma süresinde veri istenmiş ama sonuç henüz yoksa / hata olduysa
      // sayfaya dönüldükçe tekrar tekrar çağrı yapma.
      if (!hasWeatherData && isFresh && alreadyTriedThisRuntime) return;

      // Tam sayfa yenilemesinde bellek boş olabilir. Bu durumda, 8 saat damgası taze olsa bile
      // ekranda veri gösterebilmek için bu çalışma süresinde yalnızca bir kez çağrıya izin ver.
      if (!hasWeatherData && isFresh && !alreadyTriedThisRuntime) {
        WEATHER_FETCHED_THIS_RUNTIME.add(weatherKey);
        void Promise.resolve(loadFieldWeather(weatherField));
        return;
      }

      // İlk yükleme veya 8 saat dolmuşsa otomatik yenile.
      WEATHER_FETCHED_THIS_RUNTIME.add(weatherKey);
      markWeatherFetchTimestamp(weatherKey);
      void Promise.resolve(loadFieldWeather(weatherField));
    };

    maybeRefreshWeather();
    const interval = window.setInterval(maybeRefreshWeather, WEATHER_AUTO_CHECK_MS);

    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, [
    weatherKey,
    weatherState.status,
    hasWeatherData,
    weatherField,
    loadFieldWeather,
  ]);

  const refreshAll = () => {
    if (!weatherField) return;
    void refreshWeatherNow(weatherField);
    void loadFieldHourlyWeather(weatherField, true);
  };
  const sheet = (title: string, onClose: () => void, children: ReactNode) => createPortal(
    <div className="tp-wb-layer" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="tp-wb-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header><strong>{title}</strong><button type="button" onClick={onClose} aria-label="Kapat"><X size={20} aria-hidden="true" /></button></header>
        <div>{children}</div>
      </section>
    </div>,
    document.body,
  );

  if (!weatherField) {
    return (
      <div className="tp-wxr-page tp-wb-page">
        <style>{cmsRuntimeCss}</style>
        <main className="tp-wxr-main tp-wb-main">
          <div className="tp-wb">
            <section className="tp-wb-card tp-wb-empty">
              <b>Hava tahmini için önce bir tarla ekle.</b>
              <button type="button" onClick={() => setScreen('home' as Screen)}>Ana sayfaya dön</button>
            </section>
          </div>
        </main>
        <ClassicBottomNav activeScreen="weatherHub" setScreen={setScreen} />
      </div>
    );
  }

  return (
    <div className="tp-wxr-page tp-wb-page">
      <style>{cmsRuntimeCss}</style>
      <main className="tp-wxr-main tp-wb-main">
        <FieldWeatherBoard
          fields={safeFields.map((field) => ({ id: String(field.id), name: field.name || 'Tarla' }))}
          fieldId={weatherKey}
          crop={cropNameForPusula}
          onField={setWeatherHubFieldId}
          days={decisionForecast}
          sources={tableSources.filter((source) => source.available)}
          hourly={hourly}
          now={now}
          loading={weatherState.status === 'loading' || hourlyState?.status === 'loading'}
          error={weatherState.status === 'error' ? weatherState.message ?? 'Hava tahmini alınamadı.' : null}
          onRefresh={refreshAll}
          onSpray={() => setSprayGuideOpen(true)}
          soil={soil}
          center={conditionCenter}
        />
      </main>

      <ClassicBottomNav activeScreen="weatherHub" setScreen={setScreen} />

      {sprayGuideOpen ? sheet('İlaçlama saati', () => setSprayGuideOpen(false), (
        <SprayWeatherGuide
          fieldName={weatherField.name || 'Seçili tarla'}
          forecast={decisionForecast}
          hourly={hourlyState}
          onRefreshHourly={() => void loadFieldHourlyWeather(weatherField, true)}
          onPlanWindow={props.onPlanSprayWindow
            ? (date, time, until) => props.onPlanSprayWindow?.(weatherField, date, time, until)
            : undefined}
        />
      )) : null}

      {detail ? sheet(detail.title, () => setDetailOpen(null), (
        <>
          <span className="tp-wb-big">{detail.value}</span>
          <p>{detail.lead}</p>
          <dl className="tp-wb-rows">{detail.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p className="is-note">{detail.note}</p>
        </>
      )) : null}
    </div>
  );
}
