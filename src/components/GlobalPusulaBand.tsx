import sprayPhoto from '../assets/ozet/ilaclama.webp';
import './SprayAsk.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, CloudSun, MapPin, Menu, Star, X } from 'lucide-react';
import PusulaGuide, { type PusulaInsight } from '../assets/pusula/PusulaGuide';
import { personalizedGuideMessages, type PersonalGuideContext } from '../features/pusula/services/personalizedGuideMessages';
import {usePusulaFieldMemory} from '../features/pusula/hooks/usePusulaFieldMemory';
import {memoryEventAsInsight} from '../features/pusula/services/pusulaEventMemory';
import {
  latestCropPublication,
  publicationSignalSeenKey,
  type PusulaContentSignal,
  type PusulaPublication,
} from '../features/pusula/services/pusulaContentSignals';
import { PUSULAPDF_ALERT_KEY } from '../features/pusula-pdf/PusulaPdfReadyBridge';
import { supabase } from '../supabaseClient';
import { usePendingSprayCheckin } from '../features/pest-calendar/hooks/usePendingSprayCheckin';
import type { SprayResponse } from '../features/pest-calendar/services/pestReminder';
import { useGamificationStore } from '../gamification/useGamificationStore';
import { loadTodayBrief, readCachedTodayBrief } from '../features/pusula/services/pusulaTodayBriefLoader';

const PUSULA_BODY_SRC =
  'https://xwyfidtktauxivsosmex.supabase.co/storage/v1/object/public/pusula/compass-body.webp';

const PUSULA_NEEDLE_SRC =
  'https://xwyfidtktauxivsosmex.supabase.co/storage/v1/object/public/pusula/compass-needle-centered.webp';

type GlobalPusulaBandProps = {
  screen: string;
  title?: string | null;
  fieldName?: string | null;
  fieldId?: string | null;
  /** Legacy uyumluluk: global ana menü bandında geri oku artık çizilmez. */
  onBack?: () => void;
  onMenu?: () => void;
  onOpenAi?: () => void;
  /** İsteğe bağlı: App.tsx verir ise Pusula doğrudan ekran değiştirebilir. */
  onNavigate?: (screen: string) => void;
  /** İsteğe bağlı: dışarıdan puan verilirse onu kullanır; yoksa merkezi gamification store kullanılır. */
  points?: number | null;
};

type UserGuideContext = {
  loading: boolean;
  userId: string | null;
  onboardingCompleted: boolean;
  fieldCount: number;
  hasCrop: boolean;
  crop: string;
  hasFieldLocation: boolean;
  city: string;
  district: string;
  latitude: number | null;
  longitude: number | null;
  points: number | null;
  plantingYear?: number | null;
  bearing?: boolean | null;
  irrigation?: 'irrigated' | 'rainfed' | 'partial' | null;
  selectedFieldId?: string | null;
  selectedFieldName?: string | null;
};

type HeaderWeatherState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  temperature: number | null;
  weatherCode: number | null;
  condition: string;
  locationLabel: string;
  latitude: number | null;
  longitude: number | null;
  updatedAt: number | null;
};

type LocationPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

type InteractiveGuideKind =
  | 'field-required'
  | 'weather-location'
  | 'support-location'
  | 'soil-lab'
  | 'spray-checkin';

type InteractiveGuideNeed = {
  id: string;
  kind: InteractiveGuideKind;
  title: string;
  text: string;
};

type InteractiveGuideStep =
  | 'main'
  | 'locating'
  | 'location-success'
  | 'location-denied'
  | 'soil-yes'
  | 'soil-no'
  | 'spray-saved';

const INTERACTIVE_SNOOZE_KEY = 'tp_pusula_interactive_snooze_v1';
const INTERACTIVE_SESSION_PREFIX = 'tp_pusula_interactive_seen_v1:';
const INSIGHT_SESSION_PREFIX = 'tp_pusula_insight_seen_v1:';
const SOIL_LAB_PREF_KEY = 'tp_pusula_soil_lab_known_v1';
const HEADER_WEATHER_CACHE_KEY = 'tp_pusula_header_weather_v1';
const HEADER_WEATHER_CACHE_MS = 15 * 60 * 1000;
const INTERACTIVE_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

function weatherConditionFromCode(code: number | null) {
  if (code === null || !Number.isFinite(code)) return 'Hava';
  if (code === 0) return 'Açık';
  if (code === 1 || code === 2) return 'Parçalı bulutlu';
  if (code === 3) return 'Bulutlu';
  if (code === 45 || code === 48) return 'Sisli';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Çisenti';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Yağmurlu';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Karlı';
  if ([95, 96, 99].includes(code)) return 'Fırtınalı';
  return 'Hava';
}

function readSnoozes(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(INTERACTIVE_SNOOZE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function isNeedSnoozed(id: string) {
  if (typeof window === 'undefined') return false;
  const until = Number(readSnoozes()[id] ?? 0);
  return Number.isFinite(until) && until > Date.now();
}

function snoozeNeed(id: string) {
  try {
    const current = readSnoozes();
    current[id] = Date.now() + INTERACTIVE_SNOOZE_MS;
    window.localStorage.setItem(INTERACTIVE_SNOOZE_KEY, JSON.stringify(current));
  } catch {
    // localStorage kapalıysa yalnızca bu oturumda kapanır.
  }
}

function insightSessionKey(screen: string, insightId: string) {
  return `${INSIGHT_SESSION_PREFIX}${screen}:${insightId}`;
}

function isInsightSeen(screen: string, insightId: string) {
  if (typeof window === 'undefined' || !insightId) return false;
  try {
    return window.sessionStorage.getItem(insightSessionKey(screen, insightId)) === '1';
  } catch {
    return false;
  }
}

function markInsightSeen(screen: string, insightId: string) {
  if (typeof window === 'undefined' || !insightId) return;
  try {
    window.sessionStorage.setItem(insightSessionKey(screen, insightId), '1');
  } catch {
    // sessionStorage kapalıysa yalnızca görsel durum sıfırlanır.
  }
}

function readHeaderWeatherCache(
  latitude: number,
  longitude: number,
): HeaderWeatherState | null {
  try {
    const raw = window.localStorage.getItem(HEADER_WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HeaderWeatherState;
    if (parsed?.status !== 'ready' || !parsed.updatedAt) return null;
    if (Date.now() - parsed.updatedAt > HEADER_WEATHER_CACHE_MS) return null;
    if (
      parsed.latitude === null ||
      parsed.longitude === null ||
      Math.abs(parsed.latitude - latitude) > 0.08 ||
      Math.abs(parsed.longitude - longitude) > 0.08
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveHeaderWeatherCache(value: HeaderWeatherState) {
  try {
    window.localStorage.setItem(HEADER_WEATHER_CACHE_KEY, JSON.stringify(value));
  } catch {
    // Header hava özeti cache olmadan da çalışır.
  }
}

function NatureMenuIcon() {
  return <Menu className="tp-3d-menu-icon" aria-hidden="true" />;
}

function LeafPinIcon() {
  return <MapPin className="tp-3d-location-icon" aria-hidden="true" />;
}

function Sunny3DIcon() {
  return <CloudSun className="tp-3d-sun" aria-hidden="true" />;
}

function StarPointIcon() {
  return <Star className="tp-3d-star" aria-hidden="true" />;
}


type CachedWeatherPusula = {
  fieldName?: string;
  fieldId?: string;
  crop?: string;
  savedAt?: number;
  insight?: PusulaInsight;
};

type DepotProductBrief = {
  id: string;
  productName: string;
  category: 'ilac' | 'gubre';
  activeIngredients?: string;
  registrationNumber?: string;
  remainingAmount: number;
  totalAmount: number;
  unit: string;
  fieldIds: string[];
};

type DepotFieldBrief = {
  id: string;
  name: string;
  crop?: string;
};

type DepotAssistantState = {
  loading: boolean;
  productCount: number;
  products: DepotProductBrief[];
  fields: DepotFieldBrief[];
};

const DEPOT_STATE_CACHE_KEY = 'tp_pusula_depot_state_v1';

const WEATHER_PUSULA_CACHE_KEY = 'tp_pusula_weather_latest_v3';


type GuideMessage = {
  title: string;
  text: string;
};

const PUSULA_GUIDE_MESSAGES: Record<string, GuideMessage[]> = {
  inventoryHub: [
    {
      title: 'Depo kayıtlarını yorumlarken kısa bir ipucu',
      text:
        'Stok miktarı, bağlı tarla ve doğrulanmış etiket bilgisi birlikte değerlendirildiğinde depo takibi daha anlamlı olur.',
    },
    {
      title: 'Azalan stokları tek başına değerlendirme',
      text:
        'Kalan miktarın yanında ürünün hangi tarlaya bağlı olduğunu ve kullanım kaydını da kontrol et.',
    },
  ],
  marketHub: [
    {
      title: 'Piyasa verilerini yorumlarken kısa bir ipucu',
      text:
        'Ürün fiyatlarında yalnızca rakama değil, kayıt tarihine ve kaynağa da bak. En son kayıtlı fiyat her zaman bugünün fiyatı olmayabilir.',
    },
    {
      title: 'Piyasa Merkezi’nde karşılaştırma yapabilirsin',
      text:
        'Ürün, mazot ve gübre sekmelerini ayrı ayrı inceleyebilirsin. Pusula gerçek değerlendirmede bunları tarlanın diğer verileriyle birlikte ele alır.',
    },
    {
      title: 'Fiyat Alarmı takip işini kolaylaştırır',
      text:
        'İlgilendiğin ürün için hedef fiyat kaydedebilirsin; böylece fiyat ekranını sürekli elle kontrol etmek zorunda kalmazsın.',
    },
  ],
  weatherHub: [
    {
      title: 'Hava verilerini yorumlarken kısa bir ipucu',
      text:
        '5 günlük tahminde yalnızca yağış ihtimaline değil, rüzgâr ve sıcaklığa da birlikte bak. Saha zamanlaması tek bir değere göre yapılmamalı.',
    },
    {
      title: 'Tahmin kaynakları farklı sonuç verebilir',
      text:
        'Kaynaklar arasındaki fark normaldir. Pusula güncel tahminleri tarla kayıtlarınla birlikte değerlendirerek en anlamlı noktaları öne çıkarır.',
    },
    {
      title: 'İşlem zamanlamasında rüzgâr önemli olabilir',
      text:
        'Özellikle saha uygulamalarında rüzgârın yönü ve hızı önemli bir destek bilgisidir; karar verirken güncel tahmini kontrol et.',
    },
  ],
  fieldControlHub: [
    {
      title: 'Uydu verilerini yorumlarken kısa bir ipucu',
      text:
        'Katmanı incelerken görüntü tarihini mutlaka kontrol et. Tek bir uydu görüntüsüyle kesin sonuç çıkarmak yerine değişimi zaman içinde izle.',
    },
    {
      title: 'Katmanlar birbirini tamamlar',
      text:
        'Bitki sağlığı, radar, su ve iklim katmanları farklı şeyler anlatır. Pusula bunları tek başına değil, birlikte yorumlamaya çalışır.',
    },
    {
      title: 'Haritadaki değişim saha kontrolünü destekler',
      text:
        'Uydu üzerinde öne çıkan bir alan varsa bunu kesin teşhis olarak değil, arazide kontrol edilmesi gereken bir işaret olarak değerlendir.',
    },
  ],
  soilAnalysisHub: [
    {
      title: 'Toprak verilerini yorumlarken kısa bir ipucu',
      text:
        'Tahmini toprak profili ön bilgi sağlar. Elinde laboratuvar analizi varsa gerçek analiz sonucu her zaman önceliklidir.',
    },
    {
      title: 'pH tek başına yeterli değildir',
      text:
        'pH, organik karbon ve tekstür gibi değerleri birlikte okumak daha anlamlıdır. Pusula gerçek öneride bunları tarla ve ürün bilgisiyle eşleştirir.',
    },
    {
      title: 'Toprak sonucu zamanla değişebilir',
      text:
        'Numune tarihi ve örnekleme koşulları önemlidir. Eski bir sonucu bugünkü durumla aynı kabul etmemek gerekir.',
    },
  ],
  supportHub: [
    {
      title: 'Destekleri incelerken kısa bir ipucu',
      text:
        'Başvuru şartı, son tarih, il ve ürün kapsamını birlikte kontrol et. Her destek her üretici veya her tarla için geçerli olmayabilir.',
    },
    {
      title: 'Son başvuru tarihini kaçırma',
      text:
        'Uygun görünen bir destekte önce resmi başvuru takvimini ve gerekli belgeleri kontrol etmek en güvenli adımdır.',
    },
  ],
  agendaHub: [
    {
      title: 'Tarım gündemini yorumlarken kısa bir ipucu',
      text:
        'Genel bir gelişmenin tarlana etkisi her zaman aynı olmaz. Pusula gerçek değerlendirmede gündemi senin ürün ve tarla verilerinle ilişkilendirir.',
    },
    {
      title: 'Haberde tarih ve kaynak önemli',
      text:
        'Yeni gibi görünen bir gelişmenin yayın tarihini ve kaynağını kontrol et; eski bilgiyi güncel kararın temeli yapma.',
    },
  ],
  nutritionHub: [
    {
      title: 'Bitki besleme bilgisini yorumlarken kısa bir ipucu',
      text:
        'Tek bir görsel belirti besin eksikliğini kesin kanıtlamaz. Toprak, bitki dönemi ve diğer saha belirtileriyle birlikte değerlendirmek gerekir.',
    },
    {
      title: 'Besin maddeleri birbirini etkileyebilir',
      text:
        'Bir elementin yüksek veya düşük olması diğerlerinin alımını etkileyebilir. Bu nedenle tek değere bakarak uygulama kararı verilmemeli.',
    },
  ],
  pestGuideHub: [
    {
      title: 'Hastalık ve zararlı rehberinde kısa bir ipucu',
      text:
        'Benzer yaprak belirtileri farklı nedenlerden oluşabilir. Rehber olasılıkları daraltır; kesin teşhis için saha kontrolü önemlidir.',
    },
    {
      title: 'Fotoğraf kalitesi değerlendirmeyi etkiler',
      text:
        'Belirtiyi yakın, net ve mümkünse farklı açılardan görüntülemek karşılaştırmayı daha güvenilir hale getirir.',
    },
  ],
  producerMarketHub: [
    {
      title: 'Üretici Pazarı için kısa bir ipucu',
      text:
        'İlanda ürün, miktar, konum ve teslim koşullarını açık yazmak daha doğru eşleşme sağlar.',
    },
    {
      title: 'Teklifleri aynı ölçüyle karşılaştır',
      text:
        'Fiyat karşılaştırırken birim, kalite, teslim ve nakliye koşullarının aynı olup olmadığını kontrol et.',
    },
  ],
  fieldNotebookHub: [
    {
      title: 'Tarla Defteri Pusula’yı güçlendirir',
      text:
        'İşlemleri doğru tarih ve tarla ile kaydetmek sonraki Pusula değerlendirmelerinde daha güçlü bir geçmiş oluşturur.',
    },
    {
      title: 'Kısa notlar bile değerlidir',
      text:
        'Sulama, gübreleme, gözlem ve saha işlemlerini düzenli kaydetmek zaman içindeki değişimleri anlamayı kolaylaştırır.',
    },
  ],
  notificationsHub: [
    {
      title: 'Bildirimleri kullanırken kısa bir ipucu',
      text:
        'Kritik hava, yaklaşan görev ve önemli tarla uyarılarını açık tutmak yapılacak işleri kaçırma riskini azaltır.',
    },
    {
      title: 'Her bildirimin önceliği aynı değildir',
      text:
        'Pusula gerçek değerlendirmede acil riskleri sıradan bilgilendirmelerden ayırmaya çalışır.',
    },
  ],
  settingsHub: [
    {
      title: 'Ayarlar önerilerin doğruluğunu etkileyebilir',
      text:
        'Aktif tarla, konum ve ürün bilgilerinin doğru olması Pusula’nın kullandığı bağlamı güçlendirir.',
    },
    {
      title: 'Tarla bilgilerini güncel tut',
      text:
        'Ürün veya sezon değiştiğinde kaydı güncellemek eski bağlama göre öneri oluşmasını önler.',
    },
  ],
  calendar: [
    {
      title: 'Takvimi yorumlarken kısa bir ipucu',
      text:
        'Görev tarihini hava tahminiyle birlikte değerlendirmek saha işlerinin zamanlamasını daha anlamlı hale getirir.',
    },
    {
      title: 'Tamamlanan işleri işaretle',
      text:
        'Gerçekleşen görevları tamamlandı olarak kaydetmek Pusula’nın sıradaki işi daha doğru anlamasına yardımcı olur.',
    },
  ],
  aiAnalysis: [
    {
      title: 'AI Analiz için kısa bir ipucu',
      text:
        'Fotoğrafı net, yakın ve iyi ışıkta çekmek değerlendirmeyi güçlendirir. Mümkünse belirtinin farklı açılarını da kaydet.',
    },
    {
      title: 'Fotoğraf analizi kesin teşhis değildir',
      text:
        'AI sonucu bir ön değerlendirmedir; önemli hastalık ve uygulama kararlarında saha kontrolü ve gerektiğinde uzman doğrulaması gerekir.',
    },
  ],
};

function isGuideInsight(insight?: PusulaInsight | null) {
  const id = String(insight?.id ?? '');
  return (
    id.startsWith('pusula-guide-') ||
    id.startsWith('pusula-loading-') ||
    id.startsWith('market-guide-')
  );
}


function isFallbackOrTechnicalInsight(
  insight?: PusulaInsight | null,
) {
  if (!insight) return false;

  const text = [
    insight.gozlem,
    insight.yonlendirme,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('tr-TR');

  const blockedPhrases = [
    'ai yorumu şu anda üretilemedi',
    'ai yorumu su anda üretilemedi',
    'zaman aşımına uğradı',
    'zaman asimina ugradi',
    'sağlayıcı geçici olarak yanıt vermedi',
    'saglayici gecici olarak yanit vermedi',
    'edge function returned',
    'non-2xx',
    'aborterror',
    'nvidia 30 saniye',
    'nvidia 60 saniye',
    'pusula önerisi şu anda oluşturulamadı',
    'pusula onerisi su anda olusturulamadi',
    'ham veriler uygulamada kullanılmaya devam ediyor',
    'ham veriler uygulamada kullanilmaya devam ediyor',
    'hava verileri henüz hazır değil',
    'gerçek hava verisi henüz hazır değil',
    'hava verisi hazır değil',
  ];

  return blockedPhrases.some((phrase) =>
    text.includes(phrase),
  );
}

function isRealUsableInsight(
  insight?: PusulaInsight | null,
) {
  return Boolean(
    insight?.id &&
      !isGuideInsight(insight) &&
      !isFallbackOrTechnicalInsight(insight),
  );
}


function buildGuideInsight(
  screen: string,
  index: number,
  context: PersonalGuideContext,
): PusulaInsight {
  // Kişiselleştirilmiş ipuçları önce; mevcut 34 güvenli rehber mesajı yedek.
  const messages = [
    ...personalizedGuideMessages(screen, context),
    ...(PUSULA_GUIDE_MESSAGES[screen] ?? [
      {
        title: 'Verilerini yorumlarken kısa bir ipucu',
        text:
          'Bu bölümdeki kayıtları hazırlıyorum. Gerçek Pusula değerlendirmesi hazır olduğunda rehber mesajının yerini otomatik olarak alacak.',
      },
    ]),
  ];

  const message =
    messages[index % messages.length];

  return {
    id: `pusula-guide-${screen}-${index}-${Date.now()}`,
    gozlem: message.title,
    yonlendirme: message.text,
  };
}

// Sayfadan çıkıp dönüldüğünde aynı ipucunu yeniden başlatmayalım.
function nextGuideTurn(screen: string, userId: string | null, fieldName: string | null, fallback: number) {
  const key = `tp_pusula_guide_rotation_v2:${userId ?? 'guest'}:${screen}:${String(fieldName ?? '').trim()}`;
  try {
    const stored = Number(window.sessionStorage.getItem(key));
    const index = Number.isFinite(stored) && stored >= 0 ? stored : fallback;
    window.sessionStorage.setItem(key, String(index + 1));
    return index;
  } catch {
    return fallback;
  }
}

function readCachedWeatherPusula(expectedFieldName?: string | null, expectedFieldId?: string | null) {
  try {
    const raw = window.localStorage.getItem(WEATHER_PUSULA_CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as CachedWeatherPusula;
    if (!parsed?.insight?.id) return null;
    // Weather recommendations are time-sensitive and must belong to the
    // currently selected field, not the favourite field or a previous page.
    if (!Number.isFinite(parsed.savedAt) ||
        Date.now() - Number(parsed.savedAt) > 8 * 60 * 60 * 1000 ||
        Number(parsed.savedAt) > Date.now() + 60_000) return null;
    if (isFallbackOrTechnicalInsight(parsed.insight)) {
      try {
        window.localStorage.removeItem(WEATHER_PUSULA_CACHE_KEY);
      } catch {
        // Cache temizlenemese de teknik/fallback mesajı okunmaz.
      }
      return null;
    }

    const expected = String(expectedFieldName ?? '').trim();
    const cachedField = String(parsed.fieldName ?? '').trim();
    const expectedId = String(expectedFieldId ?? '').trim();
    const cachedId = String(parsed.fieldId ?? '').trim();

    // Never use an insight from a different field (IDs take precedence).
    if (expectedId && expectedId !== cachedId) return null;
    if (expected && expected !== cachedField) return null;

    return parsed.insight;
  } catch {
    return null;
  }
}

/**
 * Sol menü ekranlarının ortak üst başlığı.
 * Masaüstü/mobil ortak düzen:
 *   ☰  BÖLÜM ADI           [Pusula tam merkezde]   [hava] [puan]
 *
 * Ana menü ekranlarında geri oku kullanılmaz. Hamburger sola geçer,
 * yanında küçük altın bölüm etiketi görünür.
 * Pusula tek logodur ve mevcut PusulaGuide animasyonunu kullanır.
 */
export default function GlobalPusulaBand({
  screen,
  title,
  fieldName,
  fieldId,
  onBack: _onBack,
  onMenu,
  onOpenAi,
  onNavigate,
  points: pointsProp,
}: GlobalPusulaBandProps) {
  const gamification = useGamificationStore();
  const [insight, setInsight] = useState<PusulaInsight | null>(null);
  const [hasUnreadInsight, setHasUnreadInsight] = useState(false);
  const [relevantPublication, setRelevantPublication] = useState<PusulaContentSignal | null>(null);
  const [hasInteractiveSignal, setHasInteractiveSignal] = useState(false);
  const [hasDepotSignal, setHasDepotSignal] = useState(false);
  const [readyPdf, setReadyPdf] = useState<{ reportId: string; fieldName: string } | null>(null);
  useEffect(() => {
    const update = (event?: Event) => {
      try {
        const raw = event
          ? (event as CustomEvent<{ reportId?: string; fieldName?: string }>).detail
          : JSON.parse(sessionStorage.getItem(PUSULAPDF_ALERT_KEY) || 'null');
        if (!raw?.reportId) return;
        setReadyPdf({ reportId: String(raw.reportId), fieldName: String(raw.fieldName || 'Tarlan') });
      } catch { /* no pending report */ }
    };
    update();
    window.addEventListener('tp:pusulapdf-ready', update as EventListener);
    return () => window.removeEventListener('tp:pusulapdf-ready', update as EventListener);
  }, []);

  const latestPageInsightRef = useRef<PusulaInsight | null>(null);
  const latestWeatherInsightRef = useRef<PusulaInsight | null>(null);
  const guideDelayRef = useRef<number | null>(null);
  const guideTimerRef = useRef<number | null>(null);
  const guideIndexRef = useRef(0);
  const realInsightReadyRef = useRef(false);

  const [depotState, setDepotState] = useState<DepotAssistantState>({
    loading: true,
    productCount: 0,
    products: [],
    fields: [],
  });
  const depotPreviousCountRef = useRef<number | null>(null);

  const [userGuideContext, setUserGuideContext] = useState<UserGuideContext>({
    loading: true,
    userId: null,
    onboardingCompleted: false,
    fieldCount: 0,
    hasCrop: false,
    crop: '',
    hasFieldLocation: false,
    city: '',
    district: '',
    latitude: null,
    longitude: null,
    points: null,
  });
  const todayFieldRef = useMemo(() => ({
    fieldId: String(fieldId ?? '').trim() || userGuideContext.selectedFieldId || null,
    fieldName: String(fieldName ?? '').trim() || userGuideContext.selectedFieldName || null,
    crop: userGuideContext.crop || null,
    latitude: userGuideContext.latitude,
    longitude: userGuideContext.longitude,
    plantingYear: userGuideContext.plantingYear ?? null,
    bearing: userGuideContext.bearing ?? null,
    city: userGuideContext.city || null,
    irrigation: userGuideContext.irrigation ?? null,
  }), [fieldId, fieldName, userGuideContext.selectedFieldId, userGuideContext.selectedFieldName,
    userGuideContext.crop, userGuideContext.latitude, userGuideContext.longitude,
    userGuideContext.plantingYear, userGuideContext.bearing, userGuideContext.city, userGuideContext.irrigation]);
  const todayBriefAvailable = !userGuideContext.loading && Boolean(userGuideContext.userId) &&
    Boolean(todayFieldRef.fieldId || todayFieldRef.fieldName) &&
    (userGuideContext.latitude !== null || Boolean(userGuideContext.crop));

  // Bugün özetini arka planda hazırla; logoya basıldığında beklemeden açılsın.
  useEffect(() => {
    if (!todayBriefAvailable) return;
    const timer = window.setTimeout(() => { void loadTodayBrief(todayFieldRef).catch(() => null); }, 1500);
    return () => window.clearTimeout(timer);
  }, [todayBriefAvailable, todayFieldRef]);

  /** Genel ipucu yerine tarlanın Bugün özetini gösterir. Gösterebildiyse true. */
  const showTodayBrief = (): boolean => {
    if (!todayBriefAvailable) return false;
    const cached = readCachedTodayBrief(todayFieldRef);
    setHasUnreadInsight(false);
    if (cached) {
      setInsight({ ...cached.insight, id: `${cached.insight.id}-manual-${Date.now()}` });
      return true;
    }
    setInsight({
      id: `pusula-loading-today-${Date.now()}`,
      fieldName: todayFieldRef.fieldName ?? undefined,
      gozlem: 'Tarlanın bugünkü durumunu topluyorum…',
      yonlendirme: 'Hava tahmini, son yağışlar, zararlı takvimi ve uydu uyarılarını birlikte değerlendiriyorum.',
    });
    void loadTodayBrief(todayFieldRef).then((result) => {
      if (result) {
        setInsight({ ...result.insight, id: `${result.insight.id}-manual-${Date.now()}` });
      } else {
        setInsight(buildGuideInsight(screen, guideIndexRef.current++, {
          fieldName, crop: userGuideContext.crop, city: userGuideContext.city,
          district: userGuideContext.district, fieldCount: userGuideContext.fieldCount,
        }));
      }
    }).catch(() => null);
    return true;
  };
  const fieldMemory=usePusulaFieldMemory({
    userId:userGuideContext.userId,fieldId,fieldName,crop:userGuideContext.crop,
  });
  const openMemoryEvent = () => {
    if(!fieldMemory.pending)return false;
    const current=fieldMemory.pending;
    if(current.module !== 'followup') fieldMemory.markSeen(current.id);
    setHasUnreadInsight(false);
    const memoryInsight = memoryEventAsInsight(current,String(fieldName??''));
    // Zaten açık olan ekranı "aç" düğmesiyle önerme.
    setInsight(memoryInsight.openAction?.screen === screen ? { ...memoryInsight, openAction: undefined } : memoryInsight);
    return true;
  };
  const [locationPermission, setLocationPermission] =
    useState<LocationPermissionState>('unknown');
  const [headerWeather, setHeaderWeather] = useState<HeaderWeatherState>({
    status: 'idle',
    temperature: null,
    weatherCode: null,
    condition: 'Hava',
    locationLabel: '',
    latitude: null,
    longitude: null,
    updatedAt: null,
  });
  const [interactiveNeed, setInteractiveNeed] =
    useState<InteractiveGuideNeed | null>(null);
  const sprayCheckin = usePendingSprayCheckin();
  const [sprayAnswer, setSprayAnswer] = useState<SprayResponse | null>(null);
  const [sprayError, setSprayError] = useState('');
  const [interactiveOpen, setInteractiveOpen] = useState(false);
  const [interactiveStep, setInteractiveStep] =
    useState<InteractiveGuideStep>('main');

  const pageTitle = String(title ?? 'TarlaPusula').trim() || 'TarlaPusula';
  const hasPusulaSignal =
    hasUnreadInsight || hasInteractiveSignal || hasDepotSignal || Boolean(readyPdf) ||
    Boolean(relevantPublication) || Boolean(fieldMemory.pending);

  const resolvedPoints =
    pointsProp !== undefined && pointsProp !== null
      ? pointsProp
      : gamification.status === 'ready'
        ? gamification.points
        : userGuideContext.points;

  const pointsAreLoading =
    pointsProp === undefined &&
    gamification.status !== 'ready' &&
    (resolvedPoints === null || resolvedPoints === undefined);

  const headerLocationLabel =
    headerWeather.locationLabel ||
    userGuideContext.city ||
    userGuideContext.district ||
    'Konum';

  const fetchHeaderWeather = async (
    latitude: number,
    longitude: number,
    locationLabel: string,
  ) => {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

    const cached = readHeaderWeatherCache(latitude, longitude);
    if (cached) {
      setHeaderWeather({
        ...cached,
        locationLabel: locationLabel || cached.locationLabel || 'Konum',
      });
      return;
    }

    setHeaderWeather((current) => ({
      ...current,
      status: 'loading',
      latitude,
      longitude,
      locationLabel: locationLabel || current.locationLabel || 'Konum',
    }));

    try {
      const params = new URLSearchParams({
        latitude: latitude.toFixed(5),
        longitude: longitude.toFixed(5),
        current: 'temperature_2m,weather_code',
        timezone: 'auto',
      });

      const response = await fetch(
        `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      );

      if (!response.ok) {
        throw new Error(`Open-Meteo ${response.status}`);
      }

      const payload = await response.json();
      const temperature = Number(payload?.current?.temperature_2m);
      const weatherCode = Number(payload?.current?.weather_code);

      const next: HeaderWeatherState = {
        status: 'ready',
        temperature: Number.isFinite(temperature) ? temperature : null,
        weatherCode: Number.isFinite(weatherCode) ? weatherCode : null,
        condition: weatherConditionFromCode(
          Number.isFinite(weatherCode) ? weatherCode : null,
        ),
        locationLabel: locationLabel || 'Konum',
        latitude,
        longitude,
        updatedAt: Date.now(),
      };

      setHeaderWeather(next);
      saveHeaderWeatherCache(next);
    } catch (error) {
      console.warn('[Pusula] Header hava özeti alınamadı:', error);
      setHeaderWeather((current) => ({
        ...current,
        status: 'error',
        locationLabel: locationLabel || current.locationLabel || 'Konum',
      }));
    }
  };

  // Pusula rehberinin kullanıcıyı gerçekten tanıyabilmesi için minimum bağlamı
  // doğrudan mevcut Supabase tablolarından okuyoruz. Mevcut sayfa verisini değiştirmez.
  useEffect(() => {
    let alive = true;

    const loadContext = async () => {
      if (!supabase) {
        if (alive) {
          setUserGuideContext((current) => ({ ...current, loading: false }));
        }
        return;
      }

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) throw userError;
        if (!user || !alive) {
          if (alive) {
            setUserGuideContext((current) => ({ ...current, loading: false }));
          }
          return;
        }

        const [profileResult, fieldsResult] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
          supabase
            .from('fields')
            .select(
              'id, name, city, district, crop, latitude, longitude, parcel_centroid_lat, parcel_centroid_lng, planting_year, bearing, irrigation_status, created_at',
            )
            .eq('user_id', user.id)
            .order('created_at', { ascending: false }),
        ]);

        if (!alive) return;

        if (profileResult.error) {
          console.warn('[Pusula] Profil bağlamı okunamadı:', profileResult.error);
        }
        if (fieldsResult.error) {
          console.warn('[Pusula] Tarla bağlamı okunamadı:', fieldsResult.error);
        }

        const profile = profileResult.data as Record<string, unknown> | null;
        const fields = Array.isArray(fieldsResult.data) ? fieldsResult.data : [];
        const expectedName = String(fieldName ?? '').trim();
        const expectedId = String(fieldId ?? '').trim();
        const selectedField =
          fields.find((item: any) => expectedId && String(item?.id ?? '') === expectedId) ??
          fields.find((item: any) =>
            expectedName && String(item?.name ?? '').trim() === expectedName
          ) ?? fields[0] ?? null;

        const latitudeCandidate = Number(
          selectedField?.parcel_centroid_lat ?? selectedField?.latitude,
        );
        const longitudeCandidate = Number(
          selectedField?.parcel_centroid_lng ?? selectedField?.longitude,
        );
        const latitude = Number.isFinite(latitudeCandidate)
          ? latitudeCandidate
          : null;
        const longitude = Number.isFinite(longitudeCandidate)
          ? longitudeCandidate
          : null;
        const city = String(selectedField?.city ?? '').trim();
        const district = String(selectedField?.district ?? '').trim();
        const locationLabel = city || district || expectedName || 'Konum';

        const possiblePoints = [
          profile?.points,
          profile?.total_points,
          profile?.score,
          profile?.gamification_points,
        ].find((value) => Number.isFinite(Number(value)));

        setUserGuideContext({
          loading: false,
          userId: user.id,
          onboardingCompleted: Boolean(profile?.onboarding_completed),
          fieldCount: fields.length,
          hasCrop: fields.some((item: any) => {
            const crop = String(item?.crop ?? '').trim().toLocaleLowerCase('tr-TR');
            return Boolean(crop && crop !== 'ürün belirtilmedi' && crop !== 'urun belirtilmedi');
          }),
          crop: String(selectedField?.crop ?? '').trim(),
          hasFieldLocation: latitude !== null && longitude !== null,
          city,
          district,
          latitude,
          longitude,
          points:
            possiblePoints === undefined ? null : Number(possiblePoints),
          plantingYear: selectedField?.planting_year ?? null,
          bearing: selectedField?.bearing ?? null,
          irrigation: selectedField?.irrigation_status ?? null,
          selectedFieldId: selectedField?.id != null ? String(selectedField.id) : null,
          selectedFieldName: String(selectedField?.name ?? '').trim() || null,
        });

        if (latitude !== null && longitude !== null) {
          void fetchHeaderWeather(latitude, longitude, locationLabel);
        }
      } catch (error) {
        console.warn('[Pusula] Kullanıcı rehber bağlamı hazırlanamadı:', error);
        if (alive) {
          setUserGuideContext((current) => ({ ...current, loading: false }));
        }
      }
    };

    void loadContext();

    return () => {
      alive = false;
    };
  }, [fieldName, fieldId]);

  // Konum iznini sorgulamak izin penceresi açmaz; yalnızca mevcut durumu okur.
  useEffect(() => {
    let disposed = false;

    const checkPermission = async () => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        if (!disposed) setLocationPermission('unsupported');
        return;
      }

      if (!navigator.permissions?.query) {
        if (!disposed) setLocationPermission('unknown');
        return;
      }

      try {
        const status = await navigator.permissions.query({
          name: 'geolocation' as PermissionName,
        });
        if (!disposed) {
          setLocationPermission(status.state as LocationPermissionState);
        }
        status.onchange = () => {
          if (!disposed) {
            setLocationPermission(status.state as LocationPermissionState);
          }
        };
      } catch {
        if (!disposed) setLocationPermission('unknown');
      }
    };

    void checkPermission();
    return () => {
      disposed = true;
    };
  }, []);

  // Kullanıcı daha önce konum izni verdiyse yeniden izin penceresi açmadan
  // üst bant hava bilgisini otomatik tamamla.
  useEffect(() => {
    if (locationPermission !== 'granted') return;
    if (userGuideContext.latitude !== null && userGuideContext.longitude !== null) return;
    if (headerWeather.latitude !== null && headerWeather.longitude !== null) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        void fetchHeaderWeather(
          position.coords.latitude,
          position.coords.longitude,
          'Konumun',
        );
      },
      () => {
        // Cihaz konumu geçici olarak alınamazsa mevcut tarla/konum verisi kullanılmaya devam eder.
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 10 * 60 * 1000,
      },
    );
  }, [
    locationPermission,
    userGuideContext.latitude,
    userGuideContext.longitude,
    headerWeather.latitude,
    headerWeather.longitude,
  ]);

  const getInteractiveNeed = (): InteractiveGuideNeed | null => {
    if (userGuideContext.loading) return null;
    if (screen === 'inventoryHub') return null;

    if (sprayCheckin.pending) {
      const c = sprayCheckin.pending;
      const pests = c.pests.length ? ` Bu ayki takvimde: ${c.pests.slice(0, 3).join(', ')}.` : '';
      return {
        id: `spray-checkin:${c.id}`,
        kind: 'spray-checkin',
        title: `${c.fieldName}: bu ay ilaçlama yaptın mı?`,
        text: `${c.crop ? `${c.crop} · ` : ''}Cevabını kaydediyorum; bir sonraki hatırlatmayı buna göre ayarlarım.${pests}`,
      };
    }

    if (
      ['fieldControlHub', 'calendar', 'aiAnalysis'].includes(screen) &&
      userGuideContext.fieldCount === 0
    ) {
      return {
        id: `field-required:${screen}`,
        kind: 'field-required',
        title: 'Önce ilk tarlanı ekleyelim.',
        text:
          'Bu bölümün sana özel çalışabilmesi için en az bir tarla kaydına ihtiyacım var. Birlikte ekleyebiliriz.',
      };
    }

    if (
      screen === 'weatherHub' &&
      !userGuideContext.hasFieldLocation &&
      locationPermission !== 'granted'
    ) {
      return {
        id: 'weather-location',
        kind: 'weather-location',
        title: 'Hava durumunu bulunduğun yere göre hazırlayayım mı?',
        text:
          'Kayıtlı tarlada kullanılabilir koordinat görünmüyor. Konumu açarsan bulunduğun yere göre güncel hava bilgisini gösterebilirim.',
      };
    }

    if (
      screen === 'supportHub' &&
      !userGuideContext.city &&
      !userGuideContext.district &&
      locationPermission !== 'granted'
    ) {
      return {
        id: 'support-location',
        kind: 'support-location',
        title: 'Destekleri konumuna göre daraltalım mı?',
        text:
          'İl ve ilçe bilgisi uygun destekleri ayırmamı kolaylaştırır. Konumunu açabilir veya daha sonra tarla bilginden tamamlayabilirsin.',
      };
    }

    if (screen === 'soilAnalysisHub' && userGuideContext.fieldCount === 0) {
      return {
        id: 'field-required:soilAnalysisHub',
        kind: 'field-required',
        title: 'Toprak profilini bir tarlaya bağlamam gerekiyor.',
        text:
          'Önce tarlanı ekleyelim; ardından tahmini toprak profili ve varsa laboratuvar sonucunu aynı tarla üzerinde karşılaştırabiliriz.',
      };
    }

    if (screen === 'soilAnalysisHub') {
      try {
        if (!window.localStorage.getItem(SOIL_LAB_PREF_KEY)) {
          return {
            id: 'soil-lab-question',
            kind: 'soil-lab',
            title: 'Elinde laboratuvar toprak analizi var mı?',
            text:
              'Varsa gerçek laboratuvar sonucunu öncelikli kullanırım. Yoksa tahmini toprak profilini ön bilgi olarak gösterebiliriz.',
          };
        }
      } catch {
        return {
          id: 'soil-lab-question',
          kind: 'soil-lab',
          title: 'Elinde laboratuvar toprak analizi var mı?',
          text:
            'Varsa gerçek laboratuvar sonucunu öncelikli kullanırım. Yoksa tahmini toprak profilini ön bilgi olarak gösterebiliriz.',
        };
      }
    }

    return null;
  };

  // Yeni kullanıcı / eksik veri senaryosu:
  // Ekran değişince Pusula artık kendi kendine açılmaz. Yalnızca logoda hafif
  // bir sinyal bırakır; kullanıcı logoya dokunursa ilgili yardım açılır.
  useEffect(() => {
    setInteractiveOpen(false);
    setInteractiveStep('main');

    const need = getInteractiveNeed();
    setInteractiveNeed(need);

    if (!need || isNeedSnoozed(need.id)) {
      setHasInteractiveSignal(false);
      return;
    }

    let seenThisSession = false;
    try {
      const sessionKey = `${INTERACTIVE_SESSION_PREFIX}${need.id}`;
      seenThisSession = window.sessionStorage.getItem(sessionKey) === '1';
    } catch {
      // sessionStorage kapalıysa bu ihtiyaç yeni kabul edilir.
    }

    setHasInteractiveSignal(!seenThisSession);
  }, [
    screen,
    userGuideContext.loading,
    userGuideContext.fieldCount,
    userGuideContext.hasFieldLocation,
    userGuideContext.city,
    userGuideContext.district,
    locationPermission,
    sprayCheckin.pending?.id,
  ]);

  const requestBrowserLocation = () => {
    if (!navigator.geolocation) {
      setLocationPermission('unsupported');
      setInteractiveStep('location-denied');
      return;
    }

    setInteractiveStep('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        setLocationPermission('granted');
        setInteractiveStep('location-success');
        void fetchHeaderWeather(latitude, longitude, 'Konumun');

        window.dispatchEvent(
          new CustomEvent('tp-pusula-interactive-action', {
            detail: {
              screen,
              action: 'location-granted',
              latitude,
              longitude,
            },
          }),
        );
      },
      (error) => {
        console.warn('[Pusula] Konum izni alınamadı:', error);
        setLocationPermission(error.code === 1 ? 'denied' : 'unknown');
        setInteractiveStep('location-denied');
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 10 * 60 * 1000,
      },
    );
  };

  const requestNavigation = (target: string, action?: string) => {
    setInteractiveOpen(false);

    if (target === 'aiAnalysis' && onOpenAi) {
      onOpenAi();
      return;
    }

    if (onNavigate) {
      onNavigate(target);
      return;
    }

    window.dispatchEvent(
      new CustomEvent('tp-pusula-interactive-action', {
        detail: {
          screen,
          action: action ?? 'navigate',
          target,
        },
      }),
    );
  };

  const dismissInteractive = (snooze = true) => {
    if (snooze && interactiveNeed?.id) {
      snoozeNeed(interactiveNeed.id);
    }
    setInteractiveOpen(false);
    setInteractiveStep('main');
    setHasInteractiveSignal(false);
  };

  // İnteraktif Pusula aşağıdayken kullanıcı kartın veya logonun dışına
  // dokunursa kartı kapat ve logoyu eski header konumuna geri getir.
  useEffect(() => {
    if (!interactiveOpen) return;

    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.tp-interactive-pusula-card')) return;
      if (target.closest('.tp-global-pusula-anchor')) return;

      setInteractiveOpen(false);
      setInteractiveStep('main');
    };

    document.addEventListener('pointerdown', handleOutsidePointer, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer, true);
    };
  }, [interactiveOpen]);

  const stopGuideRotation = () => {
    if (guideDelayRef.current != null) {
      window.clearTimeout(guideDelayRef.current);
      guideDelayRef.current = null;
    }

    if (guideTimerRef.current != null) {
      window.clearInterval(guideTimerRef.current);
      guideTimerRef.current = null;
    }
  };

  // Depo ekranı, ürün/stok bilgisini bu global banda event ile yollar.
  // Böylece Pusula'nın görseli yalnızca burada, üst bantta tek olarak kalır.
  useEffect(() => {
    if (screen !== 'inventoryHub') {
      depotPreviousCountRef.current = null;
      setHasDepotSignal(false);
      return;
    }

    const applyDepotState = (next: DepotAssistantState) => {
      setDepotState(next);

      if (next.loading) return;

      const previousCount = depotPreviousCountRef.current;
      depotPreviousCountRef.current = next.productCount;

      // Kullanıcı sihirbazdayken ilk ürün eklendiyse Pusula bunu fark etsin.
      if (
        previousCount !== null &&
        previousCount === 0 &&
        next.productCount > 0
      ) {
        setHasDepotSignal(true);
        return;
      }

      // Var olan dolu depoda kullanıcıyı her girişte rahatsız etme.
      if (next.productCount > 0) return;

      // Tüm menüler aynı otomatik davranışı kullanır:
      // Depo da kendi kendine ayrı bir dialog açmaz.
      // Depo yardımcısı yalnızca kullanıcı Pusula'ya bastığında açılır.
      return;
    };

    // PestStore event'i bu component'ten hemen önce çalıştıysa son durumu kaçırma.
    try {
      const cached = window.sessionStorage.getItem(DEPOT_STATE_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as DepotAssistantState;
        if (typeof parsed?.productCount === 'number') {
          applyDepotState(parsed);
        }
      }
    } catch {
      // Canlı event gelirse aşağıdaki listener çalışır.
    }

    const handleDepotState = (event: Event) => {
      const customEvent = event as CustomEvent<DepotAssistantState & {
        screen?: string;
      }>;

      if (customEvent.detail?.screen !== 'inventoryHub') return;

      applyDepotState({
        loading: Boolean(customEvent.detail.loading),
        productCount: Number(customEvent.detail.productCount ?? 0),
        products: Array.isArray(customEvent.detail.products)
          ? customEvent.detail.products
          : [],
        fields: Array.isArray(customEvent.detail.fields)
          ? customEvent.detail.fields
          : [],
      });
    };

    window.addEventListener(
      'tp-pusula-depot-state',
      handleDepotState as EventListener,
    );

    return () => {
      window.removeEventListener(
        'tp-pusula-depot-state',
        handleDepotState as EventListener,
      );
    };
  }, [screen]);

  // Birleşik Pusula: yayınlanan makale/haber ile seçili tarlanın ürününü
  // eşleştir. Sadece yayınlanmış, son 14 gündeki, açık ürün etiketi olan
  // içerikler gösterilir. Kullanıcı onayı olmadan push gönderilmez.
  useEffect(() => {
    let alive = true;
    setRelevantPublication(null);
    const userId = userGuideContext.userId;
    const crop = userGuideContext.crop;
    const activeFieldId = String(fieldId ?? fieldName ?? '').trim();
    if (!userId || !crop || !activeFieldId || userGuideContext.loading) return;
    const scan = async () => {
      try {
        const fieldsToRead = 'id,content_type,content_subtype,title,crop_tags,published_at,source_refs';
        const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
        const [news, articles] = await Promise.all([
          supabase.from('content_items').select(fieldsToRead)
            .eq('status', 'published').eq('content_type', 'news')
            .gte('published_at', cutoff).order('published_at', { ascending: false }).limit(24),
          supabase.from('content_items').select(fieldsToRead)
            .eq('status', 'published').eq('content_subtype', 'article')
            .gte('published_at', cutoff).order('published_at', { ascending: false }).limit(24),
        ]);
        if (news.error || articles.error) {
          throw news.error || articles.error;
        }
        if (!alive) return;
        const all = [...(news.data || []), ...(articles.data || [])] as PusulaPublication[];
        const matching = latestCropPublication(all, crop);
        if (!matching) return;
        const seenKey = publicationSignalSeenKey(userId, activeFieldId, matching.id);
        if (window.localStorage.getItem(seenKey)) return;
        setRelevantPublication(matching);
      } catch (error) {
        // Haber servisi geçici olarak kapalıysa Pusula uydurma gelişme sunmaz.
        console.warn('[Pusula] Ürünle ilgili yayın taraması yapılamadı:', error);
      }
    };
    void scan();
    // New publications arriving during a long-lived app session are noticed
    // without requiring the farmer to close and reopen the application.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void scan();
    }, 60 * 60 * 1000); // kota tasarrufu: 15 dk yerine 60 dk
    const onFocus = () => { if (document.visibilityState === 'visible') void scan(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [userGuideContext.userId, userGuideContext.crop, userGuideContext.loading, fieldId, fieldName]);

  // Sayfalar kendi gerçek verilerinden bir Pusula önerisi ürettiğinde
  // mevcut global Pusula animasyonuna aktar. Header yerleşimi değişmez.
  // Hava Durumu dahil tüm ekranlarda gerçek mesaj yalnızca sinyal üretir; otomatik konuşma yoktur.
  useEffect(() => {
    if (screen === 'weatherHub') {
      // Weather ekranı event'i bu header'dan hemen önce üretmiş olsa bile
      // son gerçek tarla yorumunu kaybetmeyelim. Burada sadece cache okunur;
      // yeni hava / AI API çağrısı yapılmaz.
      const cached = readCachedWeatherPusula(fieldName, fieldId);
      if (cached) latestWeatherInsightRef.current = cached;
    }

    const handlePageInsight = (event: Event) => {
      const customEvent = event as CustomEvent<{
        screen?: string;
        fieldName?: string;
        fieldId?: string;
        crop?: string;
        insight?: PusulaInsight;
        autoEligible?: boolean;
      }>;

      if (customEvent.detail?.screen !== screen) return;
      if (!customEvent.detail?.insight?.id) return;

      // Validate the target before touching any ref or cache. The weather
      // page may send an event while the user switches fields; storing the
      // other field's insight used to poison the active Pusula state.
      const expectedField = String(fieldName ?? '').trim();
      const incomingField = String(customEvent.detail.fieldName ?? '').trim();
      const expectedId = String(fieldId ?? '').trim();
      const incomingId = String(customEvent.detail.fieldId ?? '').trim();
      if (screen === 'weatherHub') {
        // Weather events always carry the selected field id and name.
        if ((expectedId && incomingId !== expectedId) ||
            (expectedField && incomingField !== expectedField)) return;
      } else {
        // Other screens can emit generic insights without a field binding.
        if ((expectedId && incomingId && incomingId !== expectedId) ||
            (expectedField && incomingField && incomingField !== expectedField)) return;
      }

      const pageInsight = customEvent.detail.insight;
      const guideOnly = isGuideInsight(pageInsight);
      const fallbackOrTechnical =
        isFallbackOrTechnicalInsight(pageInsight);

      // Eski fallback/timeout mesajlarını gerçek Pusula önerisi sayma.
      // Kullanıcıya teknik hata göstermek yerine rehber akışını sürdür.
      if (fallbackOrTechnical) {
        try {
          window.sessionStorage.removeItem(
            `tp_pusula_screen_insight_${screen}`,
          );
        } catch {
          // Cache temizlenemese de teknik/fallback mesajını göstermiyoruz.
        }

        // İlk rehber zaten bir kez gösterildi.
        // AI geçici olarak yanıt vermezse kullanıcıyı tekrar tekrar rahatsız etme.
        return;
      }

      if (!guideOnly) {
        realInsightReadyRef.current = true;
        stopGuideRotation();
        latestPageInsightRef.current = pageInsight;
      }

      // Rehber veya gerçek kullanılabilir öneri cache'e yazılabilir.
      try {
        window.sessionStorage.setItem(
          `tp_pusula_screen_insight_${screen}`,
          JSON.stringify(customEvent.detail),
        );
      } catch {
        // Canlı state yeterli.
      }

      if (screen === 'weatherHub' && !guideOnly) {
        latestWeatherInsightRef.current = pageInsight;
      }

      // Gerçek yeni sonuç geldiğinde Pusula yerinden oynamaz.
      // Yalnızca hafif ışıltı verir; mesaj kullanıcı logoya dokununca açılır.
      if (
        !guideOnly &&
        isRealUsableInsight(pageInsight) &&
        !isInsightSeen(screen, pageInsight.id)
      ) {
        setHasUnreadInsight(true);
      }
    };

    window.addEventListener('tp-pusula-insight', handlePageInsight as EventListener);

    return () => {
      window.removeEventListener(
        'tp-pusula-insight',
        handlePageInsight as EventListener,
      );
    };
  }, [screen, fieldName, fieldId]);

  // Ekran değiştiğinde logo aynı yerde ve aynı görünümde kalır.
  // Cache/gerçek mesaj varsa yalnızca ışıltı ile haber verir; otomatik olarak
  // aşağı inip konuşmaz. Mesajı açma kararı her zaman kullanıcıdadır.
  useEffect(() => {
    stopGuideRotation();

    setInsight(null);
    setHasUnreadInsight(false);
    latestPageInsightRef.current = null;
    latestWeatherInsightRef.current = null;
    realInsightReadyRef.current = false;
    guideIndexRef.current = 0;

    try {
      const raw = window.sessionStorage.getItem(
        `tp_pusula_screen_insight_${screen}`,
      );

      if (raw) {
        const cached = JSON.parse(raw) as {
          screen?: string;
          insight?: PusulaInsight;
        };

        if (screen !== 'weatherHub' && cached?.screen === screen && isRealUsableInsight(cached?.insight)) {
          latestPageInsightRef.current = cached.insight!;
          realInsightReadyRef.current = true;
          setHasUnreadInsight(!isInsightSeen(screen, cached.insight!.id));
        } else if (
          cached?.insight &&
          isFallbackOrTechnicalInsight(cached.insight)
        ) {
          window.sessionStorage.removeItem(
            `tp_pusula_screen_insight_${screen}`,
          );
        }
      }
    } catch {
      // Cache yoksa logo sessizce yerinde kalır.
    }

    if (screen === 'weatherHub') {
      const cachedWeather = readCachedWeatherPusula(fieldName, fieldId);
      if (cachedWeather) {
        latestWeatherInsightRef.current = cachedWeather;
        latestPageInsightRef.current = cachedWeather;
        realInsightReadyRef.current = true;
        setHasUnreadInsight(
          (current) => current || !isInsightSeen(screen, cachedWeather.id),
        );
      }
    }

    return () => stopGuideRotation();
  }, [screen, fieldName, fieldId]);

  // AI/Edge Function hatası kullanıcıya teknik metin olarak gösterilmez.
  // İlk rehber mesajı zaten bir kez gösterildiği için hata durumunda yeni balon açılmaz.
  useEffect(() => {
    const handlePusulaError = (event: Event) => {
      const customEvent = event as CustomEvent<{
        screen?: string;
        message?: string;
      }>;

      if (customEvent.detail?.screen !== screen) return;

      console.warn(
        '[Pusula] Günlük değerlendirme henüz hazır değil:',
        customEvent.detail?.message ?? 'Bilinmeyen hata',
      );
    };

    window.addEventListener(
      'tp-pusula-error',
      handlePusulaError as EventListener,
    );

    return () => {
      window.removeEventListener(
        'tp-pusula-error',
        handlePusulaError as EventListener,
      );
    };
  }, [screen]);

  const handlePusulaClick = () => {
    if (readyPdf) {
      const reportId = readyPdf.reportId;
      setReadyPdf(null);
      try { sessionStorage.removeItem(PUSULAPDF_ALERT_KEY); } catch { /* noop */ }
      window.dispatchEvent(new CustomEvent('tp:open-pusulapdf', { detail: { reportId } }));
      return;
    }
    // Cross-module weather alerts and due work are more important than the
    // current page's ordinary guide; never turn them into automatic actions.
    if(fieldMemory.pending && fieldMemory.pending.priority>=75){
      if(openMemoryEvent())return;
    }
    // İlaçlama yoklaması bekliyorsa haber/yayın sinyalinden önce sorulur.
    if (sprayCheckin.pending && screen !== 'inventoryHub') {
      const need = getInteractiveNeed();
      if (need?.kind === 'spray-checkin') {
        setInteractiveNeed(need);
        setInteractiveStep('main');
        setInsight(null);
        setHasInteractiveSignal(false);
        setInteractiveOpen(true);
        return;
      }
    }
    if (relevantPublication && userGuideContext.userId) {
      const activeFieldId = String(fieldId ?? fieldName ?? '').trim();
      const selected = relevantPublication;
      try {
        window.localStorage.setItem(
          publicationSignalSeenKey(userGuideContext.userId, activeFieldId, selected.id),
          new Date().toISOString(),
        );
      } catch { /* Storage may be disabled; still show the message once. */ }
      setRelevantPublication(null);
      setHasUnreadInsight(false);
      setInsight({
        id: `published-crop-${selected.kind}-${selected.id}`,
        fieldName: String(fieldName ?? '').trim() || undefined,
        observationDate: selected.publishedAt,
        gozlem: `Kayıtlı ${selected.crop} ürününle ilgili yeni bir ${selected.kind === 'article' ? 'makale' : 'haber'} yayımlandı: ${selected.title}.`,
        yonlendirme: 'Kaynağını ve yayımlanma tarihini inceleyebilirsin. Bu içerik tek başına tarlana uygulanacak bir işlem önerisi değildir.',
        sources: [selected.source || 'TarlaPusula içerik arşivi'],
        openAction: {
          label: selected.kind === 'article' ? 'Makaleyi incele' : 'Haberi incele',
          screen: 'agendaHub',
          contentId: selected.id,
        },
      });
      return;
    }
    if(fieldMemory.pending && openMemoryEvent())return;
    if (screen === 'inventoryHub') {
      setHasDepotSignal(false);

      const lowStockCount = depotState.products.filter((product) => {
        const total = Number(product.totalAmount);
        const remaining = Number(product.remainingAmount);
        if (!Number.isFinite(total) || total <= 0) return false;
        if (!Number.isFinite(remaining)) return false;
        return remaining / total <= 0.25;
      }).length;

      const depotInsight: PusulaInsight = depotState.loading
        ? {
            id: `pusula-depot-loading-${Date.now()}`,
            gozlem: 'Depo kayıtlarını hazırlıyorum.',
            yonlendirme:
              'Stok bilgileri hazır olduğunda ürün, tarla eşleşmesi ve depo riskini birlikte değerlendirebilirim.',
          }
        : depotState.productCount > 0
          ? {
              id: `pusula-depot-stock-${depotState.productCount}-${Date.now()}`,
              gozlem: `Deponda ${depotState.productCount} kayıtlı ürün var.`,
              yonlendirme:
                lowStockCount > 0
                  ? `${lowStockCount} ürünün stoğu azalıyor. Ürün kayıtlarını tarla ve doğrulanmış etiket bilgileriyle birlikte değerlendirebilirim.`
                  : 'Stokların şu an kritik seviyede görünmüyor. Ürün kayıtlarını tarla ve doğrulanmış etiket bilgileriyle birlikte değerlendirebilirim.',
            }
          : {
              id: `pusula-depot-empty-${Date.now()}`,
              gozlem: 'Depon henüz boş görünüyor.',
              yonlendirme:
                'İlk ürününü eklediğinde stok, tarla eşleşmesi ve depolama riskini birlikte takip edebilirim.',
            };

      setInsight(depotInsight);
      return;
    }

    const currentNeed = getInteractiveNeed();
    if (currentNeed) {
      setInteractiveNeed(currentNeed);
      setInteractiveStep('main');
      setInsight(null);
      setHasInteractiveSignal(false);
      try {
        window.sessionStorage.setItem(
          `${INTERACTIVE_SESSION_PREFIX}${currentNeed.id}`,
          '1',
        );
      } catch {
        // sessionStorage kapalıysa yalnızca mevcut sinyal temizlenir.
      }
      setInteractiveOpen((current) => !current);
      return;
    }

    if (screen === 'weatherHub') {
      const cached = readCachedWeatherPusula(fieldName, fieldId);
      if (cached) latestWeatherInsightRef.current = cached;

      const latest = latestWeatherInsightRef.current;
      if (latest && isRealUsableInsight(latest)) {
        markInsightSeen(screen, latest.id);
        setHasUnreadInsight(false);
        setInsight({
          ...latest,
          id: `${latest.id}-manual-${Date.now()}`,
        });
      } else if (showTodayBrief()) {
        // Hava yorumu henüz yoksa tarlanın Bugün özeti gösterilir.
      } else {
        // Forecast may still be loading while current weather/ET0 is already
        // visible. Never tell users there is NO real weather data.
        const guideTurn = nextGuideTurn(
          screen,
          userGuideContext.userId,
          fieldName ?? null,
          guideIndexRef.current,
        );
        guideIndexRef.current = guideTurn + 1;
        setHasUnreadInsight(false);
        setInsight(buildGuideInsight(screen, guideTurn, {
          fieldName,
          crop: userGuideContext.crop,
          city: userGuideContext.city,
          district: userGuideContext.district,
          fieldCount: userGuideContext.fieldCount,
        }));
      }
      return;
    }

    let latest = latestPageInsightRef.current;

    if (latest && !isRealUsableInsight(latest)) {
      latest = null;
      latestPageInsightRef.current = null;
    }

    if (!latest) {
      try {
        const raw = window.sessionStorage.getItem(
          `tp_pusula_screen_insight_${screen}`,
        );
        const cached = raw
          ? (JSON.parse(raw) as { insight?: PusulaInsight })
          : null;

        if (isRealUsableInsight(cached?.insight)) {
          latest = cached!.insight!;
          latestPageInsightRef.current = cached!.insight!;
        } else if (
          cached?.insight &&
          isFallbackOrTechnicalInsight(cached.insight)
        ) {
          window.sessionStorage.removeItem(
            `tp_pusula_screen_insight_${screen}`,
          );
        }
      } catch {
        // Cache okunamazsa mevcut state kullanılır.
      }
    }

    if (!latest && showTodayBrief()) return;

    if (!latest) {
      const guideTurn = nextGuideTurn(
        screen,
        userGuideContext.userId,
        fieldName ?? null,
        guideIndexRef.current,
      );
      guideIndexRef.current = guideTurn + 1;
      setHasUnreadInsight(false);
      setInsight({
        ...buildGuideInsight(screen, guideTurn, {
          fieldName,
          crop: userGuideContext.crop,
          city: userGuideContext.city,
          district: userGuideContext.district,
          fieldCount: userGuideContext.fieldCount,
        }),
        id: `pusula-guide-manual-${screen}-${Date.now()}`,
      });
      return;
    }

    // Her ekranda global logoya dokununca o ekranın son gerçek önerisini tekrar oynat.
    markInsightSeen(screen, latest.id);
    setHasUnreadInsight(false);
    setInsight({
      ...latest,
      id: `${latest.id}-manual-${Date.now()}`,
    });
  };

  const renderInteractiveAssistant = () => {
    if (!interactiveNeed) return null;

    if (interactiveStep === 'locating') {
      return (
        <>
          <div className="tp-depot-pusula-kicker">PUSULA · KONUM</div>
          <h2>Konumunu alıyorum…</h2>
          <p>Yalnızca bulunduğun yere göre gerekli hava ve yerel bağlamı hazırlamak için kullanacağım.</p>
        </>
      );
    }

    if (interactiveStep === 'location-success') {
      return (
        <>
          <div className="tp-depot-pusula-kicker">PUSULA · KONUM HAZIR</div>
          <h2>Konum hazır.</h2>
          <p>Sağ üstteki hava kartını bu konuma göre güncelliyorum. İstersen daha sonra tarlanı ekleyerek tahmini doğrudan tarla koordinatına bağlayabilirsin.</p>
          <div className="tp-depot-pusula-actions">
            <button type="button" onClick={() => setInteractiveOpen(false)}>Tamam</button>
          </div>
        </>
      );
    }

    if (interactiveStep === 'location-denied') {
      return (
        <>
          <div className="tp-depot-pusula-kicker">PUSULA · KONUM</div>
          <h2>Konum izni açılmadı.</h2>
          <p>Sorun değil. Tarlanın il/ilçe ve parsel konumunu kaydedersen hava ve destek verilerini o konuma göre kullanabilirim.</p>
          <div className="tp-depot-pusula-actions">
            <button type="button" onClick={() => requestNavigation('addField', 'add-field')}>Tarla / Konum Ekle</button>
            <button type="button" className="secondary" onClick={() => dismissInteractive(true)}>Şimdi değil</button>
          </div>
        </>
      );
    }

    if (interactiveNeed.kind === 'spray-checkin') {
      if (interactiveStep === 'spray-saved') {
        const msg = sprayAnswer === 'yaptim'
          ? 'Kaydettim. İlacı ve etiketteki hasat öncesi bekleme süresini Tarla İşlemleri’ne eklersen en erken hasat tarihini hesaplarım.'
          : sprayAnswer === 'yapacagim'
            ? 'Not aldım. 5 gün sonra tekrar soracağım. Uygulamadan önce Risk sekmesindeki eşiklere ve yağışsız günlere bak.'
            : 'Tamam, kaydettim. Eşik aşılmadıysa uygulama yapmamak entegre mücadelenin de önerisi.';
        return (
          <>
            <div className="tp-depot-pusula-kicker">PUSULA · İLAÇLAMA KAYDI</div>
            <h2>Cevabın kaydedildi.</h2>
            <p>{msg}</p>
            <div className="tp-depot-pusula-actions">
              <button type="button" onClick={() => setInteractiveOpen(false)}>Tamam</button>
            </div>
          </>
        );
      }
      const checkinId = sprayCheckin.pending?.id;
      const send = async (response: SprayResponse) => {
        if (!checkinId) return;
        setSprayError('');
        try {
          await sprayCheckin.answer(checkinId, response);
          setSprayAnswer(response);
          setHasInteractiveSignal(false);
          setInteractiveStep('spray-saved');
        } catch (error) {
          setSprayError(error instanceof Error ? error.message : 'Cevap kaydedilemedi.');
        }
      };
      return (
        <>
          <img className="tp-spray-ask-photo" src={sprayPhoto} alt="" />
          <div className="tp-depot-pusula-kicker">PUSULA · İLAÇLAMA YOKLAMASI</div>
          <h2>{interactiveNeed.title}</h2>
          <p>{interactiveNeed.text}</p>
          {sprayError ? <p role="alert">{sprayError}</p> : null}
          <div className="tp-depot-pusula-actions tp-spray-ask-actions">
            <button type="button" className="is-done" onClick={() => void send('yaptim')}><Check aria-hidden="true" />Yaptım</button>
            <button type="button" className="is-later" onClick={() => void send('yapacagim')}><Clock aria-hidden="true" />Yapacağım</button>
            <button type="button" className="is-no" onClick={() => void send('yapmayacagim')}><X aria-hidden="true" />Yapmayacağım</button>
          </div>
        </>
      );
    }

    if (interactiveNeed.kind === 'soil-lab') {
      if (interactiveStep === 'soil-yes') {
        return (
          <>
            <div className="tp-depot-pusula-kicker">PUSULA · TOPRAK ANALİZİ</div>
            <h2>Harika, gerçek sonucu öncelikli kullanalım.</h2>
            <p>Laboratuvar raporunu eklediğinde tahmini SoilGrids profilinin önüne gerçek analiz sonucunu koyacağım.</p>
            <div className="tp-depot-pusula-actions">
              <button
                type="button"
                onClick={() => {
                  try { window.localStorage.setItem(SOIL_LAB_PREF_KEY, 'yes'); } catch {}
                  requestNavigation('soilAnalysisHub', 'open-lab-upload');
                }}
              >
                Analizi Ekle
              </button>
              <button type="button" className="secondary" onClick={() => dismissInteractive(false)}>Sonra</button>
            </div>
          </>
        );
      }

      if (interactiveStep === 'soil-no') {
        return (
          <>
            <div className="tp-depot-pusula-kicker">PUSULA · TAHMİNİ TOPRAK PROFİLİ</div>
            <h2>Tamam, tahmini profil ile başlayabiliriz.</h2>
            <p>pH, organik karbon ve tekstür gibi tahmini değerleri ön bilgi olarak göstereceğim. İleride laboratuvar sonucu eklersen otomatik olarak onu önceliklendiririz.</p>
            <div className="tp-depot-pusula-actions">
              <button
                type="button"
                onClick={() => {
                  try { window.localStorage.setItem(SOIL_LAB_PREF_KEY, 'no'); } catch {}
                  setInteractiveOpen(false);
                }}
              >
                Tahmini Profili Göster
              </button>
            </div>
          </>
        );
      }

      return (
        <>
          <div className="tp-depot-pusula-kicker">PUSULA · TOPRAK ANALİZİ</div>
          <h2>{interactiveNeed.title}</h2>
          <p>{interactiveNeed.text}</p>
          <div className="tp-depot-pusula-actions">
            <button type="button" onClick={() => setInteractiveStep('soil-yes')}>Evet</button>
            <button type="button" className="secondary" onClick={() => setInteractiveStep('soil-no')}>Hayır</button>
          </div>
        </>
      );
    }

    if (
      interactiveNeed.kind === 'weather-location' ||
      interactiveNeed.kind === 'support-location'
    ) {
      return (
        <>
          <div className="tp-depot-pusula-kicker">PUSULA · KONUM REHBERİ</div>
          <h2>{interactiveNeed.title}</h2>
          <p>{interactiveNeed.text}</p>
          <div className="tp-depot-pusula-actions">
            <button type="button" onClick={requestBrowserLocation}>Konumu Aç</button>
            <button type="button" className="secondary" onClick={() => requestNavigation('addField', 'manual-location')}>Elle Seç</button>
            <button type="button" className="secondary tp-pusula-later" onClick={() => dismissInteractive(true)}>Şimdi değil</button>
          </div>
        </>
      );
    }

    return (
      <>
        <div className="tp-depot-pusula-kicker">PUSULA · VERİ TAMAMLAMA</div>
        <h2>{interactiveNeed.title}</h2>
        <p>{interactiveNeed.text}</p>
        <div className="tp-depot-pusula-actions">
          <button type="button" onClick={() => requestNavigation('addField', 'add-field')}>Tarla Ekle</button>
          <button type="button" className="secondary" onClick={() => dismissInteractive(true)}>Şimdi değil</button>
        </div>
      </>
    );
  };



  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <style>{`
        .tp-global-page-header{
          position:fixed!important;
          /* Layer contract:
             bottom nav < global header < Pusula animation < drawer.
             Do not use the CSS maximum here; PusulaGuide must be able to
             animate above the header without the logo disappearing. */
          z-index:2147482000!important;
          top:0!important;
          left:50%!important;
          transform:translateX(-50%)!important;
          width:min(100%,760px)!important;
          height:66px!important;
          padding:0 12px!important;
          box-sizing:border-box!important;
          display:flex!important;
          align-items:center!important;
          background:rgba(2,7,4,.985)!important;
          border-bottom:1px solid rgba(210,177,111,.16)!important;
          box-shadow:0 10px 28px rgba(0,0,0,.20)!important;
          backdrop-filter:blur(18px)!important;
          -webkit-backdrop-filter:blur(18px)!important;
          overflow:visible!important;
          isolation:isolate!important;
          pointer-events:auto!important;
        }

        .tp-global-page-left{
          position:relative!important;
          z-index:3!important;
          display:flex!important;
          align-items:center!important;
          gap:8px!important;
          min-width:0!important;
          max-width:calc(50% - 42px)!important;
        }

        .tp-global-page-back,
        .tp-global-page-menu{
          flex:0 0 auto!important;
          width:38px!important;
          height:38px!important;
          min-width:38px!important;
          min-height:38px!important;
          padding:0!important;
          margin:0!important;
          border-radius:11px!important;
          border:1px solid rgba(210,177,111,.18)!important;
          background:rgba(10,20,14,.78)!important;
          color:#eee4d0!important;
          display:grid!important;
          place-items:center!important;
          font-family:Inter,sans-serif!important;
          line-height:1!important;
          cursor:pointer!important;
          box-shadow:none!important;
        }

        .tp-global-page-back{
          font-size:22px!important;
        }

        .tp-global-page-menu{
          position:relative!important;
          z-index:3!important;
          top:auto!important;
          right:auto!important;
          transform:none!important;
          font-size:20px!important;
          letter-spacing:-.08em!important;
        }

        .tp-global-page-title{
          min-width:0!important;
          max-width:132px!important;
          margin:0!important;
          padding:0!important;
          color:#b08a43!important;
          -webkit-text-fill-color:#b08a43!important;
          font-family:Inter,system-ui,sans-serif!important;
          font-size:13px!important;
          font-weight:850!important;
          line-height:1.05!important;
          letter-spacing:.085em!important;
          text-transform:uppercase!important;
          white-space:nowrap!important;
          overflow:hidden!important;
          text-overflow:ellipsis!important;
          text-align:left!important;
        }

        .tp-global-page-right{
          position:absolute!important;
          z-index:3!important;
          top:50%!important;
          right:10px!important;
          transform:translateY(-50%)!important;
          display:flex!important;
          align-items:center!important;
          gap:7px!important;
          pointer-events:auto!important;
        }

        .tp-global-glass{
          height:44px!important;
          box-sizing:border-box!important;
          border-radius:15px!important;
          border:1px solid rgba(147,198,164,.22)!important;
          background:
            linear-gradient(180deg,rgba(25,47,35,.46),rgba(7,20,13,.32))!important;
          box-shadow:
            inset 0 1px 0 rgba(255,255,255,.055),
            0 9px 26px rgba(0,0,0,.20)!important;
          backdrop-filter:blur(18px) saturate(125%)!important;
          -webkit-backdrop-filter:blur(18px) saturate(125%)!important;
          color:#e8eee8!important;
        }

        .tp-global-weather-glass{
          min-width:148px!important;
          width:148px!important;
          padding:0 8px!important;
          display:grid!important;
          grid-template-columns:24px minmax(0,1fr) 24px!important;
          align-items:center!important;
          gap:5px!important;
          cursor:pointer!important;
          text-align:left!important;
        }

        .tp-global-weather-copy{
          min-width:0!important;
          display:flex!important;
          flex-direction:column!important;
          justify-content:center!important;
          line-height:1.05!important;
        }

        .tp-global-weather-copy small{
          display:block!important;
          max-width:67px!important;
          overflow:hidden!important;
          text-overflow:ellipsis!important;
          white-space:nowrap!important;
          color:#a9b8ad!important;
          font:600 12.5px/1.1 Inter,sans-serif!important;
        }

        .tp-global-weather-value{
          min-width:0!important;
          margin-top:3px!important;
          display:flex!important;
          align-items:baseline!important;
          gap:5px!important;
          overflow:hidden!important;
        }

        .tp-global-weather-copy strong{
          flex:0 0 auto!important;
          color:#f2f4ef!important;
          font:800 14px/1 Inter,sans-serif!important;
        }

        .tp-global-weather-copy em{
          min-width:0!important;
          overflow:hidden!important;
          text-overflow:ellipsis!important;
          white-space:nowrap!important;
          color:#a9b8ad!important;
          font:650 12px/1 Inter,sans-serif!important;
          font-style:normal!important;
        }

        .tp-global-points-glass{
          min-width:76px!important;
          padding:0 10px!important;
          display:flex!important;
          align-items:center!important;
          justify-content:center!important;
          gap:7px!important;
          border:1px solid rgba(147,198,164,.22)!important;
          cursor:pointer!important;
        }

        .tp-global-points-copy{
          display:flex!important;
          min-width:0!important;
          flex-direction:column!important;
          line-height:1!important;
        }

        .tp-global-points-copy small{
          color:#9ead9f!important;
          font:600 12px/1 Inter,sans-serif!important;
        }

        .tp-global-points-copy strong{
          margin-top:4px!important;
          color:#f1f4ee!important;
          font:800 13px/1 Inter,sans-serif!important;
        }

        .tp-3d-location-icon,
        .tp-3d-menu-icon,
        .tp-3d-sun,
        .tp-3d-star,
        .tp-3d-bell{
          display:block!important;
          object-fit:contain!important;
          flex:0 0 auto!important;
          user-select:none!important;
          pointer-events:none!important;
          background:transparent!important;
          border:0!important;
          filter:drop-shadow(0 5px 8px rgba(0,0,0,.34))!important;
        }

        .tp-3d-location-icon{
          width:27px!important;
          height:27px!important;
        }

        .tp-3d-menu-icon{
          width:27px!important;
          height:27px!important;
        }

        .tp-3d-sun{
          width:28px!important;
          height:28px!important;
        }

        .tp-3d-star{
          width:27px!important;
          height:27px!important;
        }

        .tp-3d-bell{
          width:27px!important;
          height:27px!important;
        }

        /* Logo ekranın geometrik merkezinde. Sağ/sol öğeler logoyu oynatmaz. */
        .tp-global-pusula-anchor{
          position:absolute!important;
          z-index:4!important;
          top:50%!important;
          left:50%!important;
          transform:translate(-50%,-50%)!important;
          width:50px!important;
          height:50px!important;
          min-width:50px!important;
          min-height:50px!important;
          margin:0!important;
          padding:0!important;
          border:0!important;
          border-radius:50%!important;
          background:transparent!important;
          display:grid!important;
          place-items:center!important;
          overflow:visible!important;
          cursor:pointer!important;
          box-shadow:none!important;
          transition:
            top .58s cubic-bezier(.2,.8,.2,1),
            transform .58s cubic-bezier(.2,.8,.2,1),
            filter .35s ease!important;
        }

        .tp-global-pusula-anchor.tp-pusula-has-message::before{
          content:"";
          position:absolute;
          inset:-13px;
          border-radius:50%;
          pointer-events:none;
          z-index:0;
          background:
            radial-gradient(
              circle,
              rgba(255,255,255,.44) 0%,
              rgba(255,255,255,.24) 30%,
              rgba(255,255,255,.10) 52%,
              transparent 74%
            );
          filter:blur(7px);
          animation:tp-pusula-message-glow 2.35s ease-in-out infinite;
        }

        .tp-global-pusula-anchor.tp-pusula-has-message::after{
          content:"";
          position:absolute;
          inset:-5px;
          border-radius:50%;
          pointer-events:none;
          z-index:0;
          border:1px solid rgba(255,255,255,.30);
          box-shadow:
            0 0 9px rgba(255,255,255,.62),
            0 0 18px rgba(255,255,255,.30),
            0 0 30px rgba(255,255,255,.15);
          animation:tp-pusula-message-ring 2.35s ease-in-out infinite;
        }

        .tp-global-pusula-anchor.tp-pusula-has-message .tp-global-pusula-stage{
          filter:
            drop-shadow(0 0 7px rgba(255,255,255,.46))
            drop-shadow(0 0 13px rgba(255,255,255,.18));
        }

        @keyframes tp-pusula-message-glow{
          0%,100%{opacity:.40;transform:scale(.98)}
          50%{opacity:.82;transform:scale(1.10)}
        }

        @keyframes tp-pusula-message-ring{
          0%,100%{opacity:.34;transform:scale(.98)}
          50%{opacity:.72;transform:scale(1.07)}
        }

        .tp-global-pusula-anchor.tp-depot-pusula-active{
          top:50%!important;
          left:50%!important;
          transform:translate(-50%,-50%)!important;
          filter:drop-shadow(0 0 9px rgba(110,225,149,.14))!important;
        }

        .tp-global-pusula-stage{
          position:relative!important;
          z-index:1!important;
          width:50px!important;
          height:50px!important;
          display:block!important;
        }

        .tp-global-pusula-stage img{
          position:absolute!important;
          inset:0!important;
          width:50px!important;
          height:50px!important;
          object-fit:contain!important;
          pointer-events:none!important;
          user-select:none!important;
        }

        .tp-global-pusula-body{
          z-index:1!important;
        }

        .tp-global-pusula-needle{
          z-index:2!important;
          transform-origin:50% 50%!important;
          animation:tp-depot-needle-idle 8.5s ease-in-out infinite!important;
          filter:drop-shadow(0 0 6px rgba(92,230,134,.28))!important;
        }

        .tp-global-pusula-anchor.tp-depot-pusula-active .tp-global-pusula-needle{
          animation:tp-depot-needle-talk 1.45s ease-in-out infinite!important;
        }

        /* 2026-10-07 — imleç artık küçük sağ/sol salınım yapmaz.
           Her döngüde iki tam tur (2 x 360° = 720°) atar, sonra dinlenir. */
        @keyframes tp-depot-needle-idle{
          0%{transform:rotate(0deg)}
          12%{transform:rotate(360deg)}
          24%{transform:rotate(720deg)}
          100%{transform:rotate(720deg)}
        }

        @keyframes tp-depot-needle-talk{
          0%{transform:rotate(0deg)}
          50%{transform:rotate(360deg)}
          100%{transform:rotate(720deg)}
        }

        .tp-depot-pusula-card,
        .tp-interactive-pusula-card{
          position:fixed!important;
          z-index:2147481900!important;
          top:164px!important;
          left:50%!important;
          transform:translateX(-50%) translateY(-8px)!important;
          width:min(calc(100vw - 24px),440px)!important;
          box-sizing:border-box!important;
          padding:17px 17px 15px!important;
          border:1px solid #e2e6ea!important;
          border-radius:20px!important;
          background:#ffffff!important;
          color:#171a1f!important;
          font-family:Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif!important;
          box-shadow:
            0 22px 52px rgba(0,0,0,.46),
            inset 0 1px 0 rgba(255,255,255,.025)!important;
          animation:tp-depot-card-in .34s ease forwards!important;
        }

        .tp-depot-pusula-card::before,
        .tp-interactive-pusula-card::before{
          content:''!important;
          position:absolute!important;
          top:-12px!important;
          left:50%!important;
          width:22px!important;
          height:22px!important;
          transform:translateX(-50%) rotate(45deg)!important;
          border-left:1px solid #e2e6ea!important;
          border-top:1px solid #e2e6ea!important;
          background:#ffffff!important;
        }

        @keyframes tp-depot-card-in{
          from{opacity:0;transform:translateX(-50%) translateY(-10px) scale(.985)}
          to{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}
        }

        .tp-depot-pusula-close{
          position:absolute!important;
          top:10px!important;
          right:10px!important;
          width:31px!important;
          height:31px!important;
          border-radius:50%!important;
          border:1px solid #dce1e6!important;
          background:#ffffff!important;
          color:#171a1f!important;
          font-size:20px!important;
          line-height:1!important;
          display:grid!important;
          place-items:center!important;
          cursor:pointer!important;
        }

        .tp-depot-pusula-kicker{
          padding-right:38px!important;
          color:#68727d!important;
          font-family:Inter,sans-serif!important;
          font-size:12.5px!important;
          font-weight:800!important;
          letter-spacing:.12em!important;
          text-transform:uppercase!important;
        }

        .tp-depot-pusula-card h2,
        .tp-interactive-pusula-card h2{
          margin:7px 38px 7px 0!important;
          color:#171a1f!important;
          -webkit-text-fill-color:#171a1f!important;
          font-family:Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif!important;
          font-size:18px!important;
          line-height:1.28!important;
          font-weight:800!important;
          text-transform:none!important;
          letter-spacing:0!important;
        }

        .tp-depot-pusula-card p,
        .tp-interactive-pusula-card p{
          margin:0!important;
          color:#3b4550!important;
          -webkit-text-fill-color:#3b4550!important;
          font-family:Inter,sans-serif!important;
          font-size:13px!important;
          line-height:1.55!important;
        }

        .tp-depot-pusula-actions{
          display:flex!important;
          flex-wrap:wrap!important;
          gap:8px!important;
          margin-top:14px!important;
        }

        .tp-depot-pusula-actions button{
          min-height:40px!important;
          padding:0 13px!important;
          border-radius:12px!important;
          border:1px solid #171a1f!important;
          background:#171a1f!important;
          color:#ffffff!important;
          -webkit-text-fill-color:#ffffff!important;
          font-family:Inter,sans-serif!important;
          font-size:13px!important;
          font-weight:700!important;
          cursor:pointer!important;
          box-shadow:inset 0 1px 0 rgba(255,255,255,.025)!important;
        }

        .tp-depot-pusula-actions button.secondary{
          border-color:#cfd5db!important;
          background:#ffffff!important;
          color:#171a1f!important;
          -webkit-text-fill-color:#171a1f!important;
        }

        .tp-global-pusula-anchor img{
          display:block!important;
          width:50px!important;
          height:50px!important;
          object-fit:contain!important;
          border:0!important;
          border-radius:50%!important;
          background:transparent!important;
          filter:drop-shadow(0 0 9px rgba(110,225,149,.14))!important;
        }

        .pusula-guide{
          z-index:2147483000!important;
        }

        @media(max-width:560px){
          .tp-global-page-header{
            height:64px!important;
            padding:0 10px!important;
          }

          .tp-global-page-left{
            gap:5px!important;
            max-width:calc(50% - 30px)!important;
          }

          .tp-global-page-back,
          .tp-global-page-menu{
            width:36px!important;
            height:36px!important;
            min-width:36px!important;
            min-height:36px!important;
            border-radius:10px!important;
          }

          .tp-global-page-back{font-size:21px!important;}
          .tp-global-page-menu{font-size:19px!important;}
          .tp-global-page-title{font-size:15px!important;}

          .tp-global-pusula-anchor,
          .tp-global-pusula-anchor img{
            width:46px!important;
            height:46px!important;
            min-width:46px!important;
            min-height:46px!important;
          }

          .tp-global-pusula-stage,
          .tp-global-pusula-stage img{
            width:46px!important;
            height:46px!important;
          }

          .tp-global-pusula-anchor.tp-depot-pusula-active{
            top:auto!important;
            bottom:9px!important;
            left:50%!important;
            transform:translateX(-50%)!important;
          }

          .tp-depot-pusula-card,
          .tp-interactive-pusula-card{
            top:150px!important;
            width:min(calc(100vw - 18px),420px)!important;
            padding:15px 14px 13px!important;
            border-radius:18px!important;
          }

          .tp-depot-pusula-card h2,
          .tp-interactive-pusula-card h2{
            font-size:16px!important;
          }

          .tp-depot-pusula-card p,
          .tp-interactive-pusula-card p{
            font-size:13px!important;
          }

          .tp-depot-pusula-actions{
            display:grid!important;
            grid-template-columns:1fr 1fr!important;
          }

          .tp-global-page-left{
            max-width:142px!important;
            gap:6px!important;
          }
          .tp-global-page-title{
            display:block!important;
            max-width:92px!important;
            color:#b08a43!important;
            -webkit-text-fill-color:#b08a43!important;
            font-size:12.5px!important;
            font-weight:850!important;
            line-height:1!important;
            letter-spacing:.075em!important;
            text-transform:uppercase!important;
          }
          .tp-global-page-right{
            right:6px!important;
            gap:4px!important;
          }
          .tp-global-weather-glass{
            min-width:84px!important;
            width:84px!important;
            padding:0 5px!important;
            grid-template-columns:18px minmax(0,1fr)!important;
            gap:4px!important;
          }
          .tp-global-weather-glass>.tp-3d-sun{display:none!important;}
          .tp-global-weather-copy small{display:none!important;}
          .tp-global-weather-value{
            margin-top:0!important;
            flex-direction:column!important;
            align-items:flex-start!important;
            gap:2px!important;
          }
          .tp-global-weather-copy strong{font-size:13px!important;}
          .tp-global-weather-copy em{
            max-width:48px!important;
            font-size:12px!important;
          }
          .tp-3d-location-icon{width:19px!important;height:19px!important;}
          .tp-global-points-glass{
            min-width:56px!important;
            width:auto!important;
            padding:0 7px 0 5px!important;
            gap:2px!important;
          }
          .tp-global-points-copy small{display:none!important;}
          .tp-global-points-copy strong{font-size:12.5px!important;}
          .tp-global-points-copy strong{white-space:nowrap!important;}
          .tp-global-points-unit{display:none!important;}
          .tp-3d-star{width:21px!important;height:21px!important;}
          .tp-pusula-later{grid-column:1/-1!important;}
        }

        @media(max-width:380px){
          .tp-global-page-left{max-width:126px!important;}
          .tp-global-page-title{max-width:76px!important;font-size:12px!important;}
          .tp-global-weather-glass{min-width:78px!important;width:78px!important;}
          .tp-global-points-glass{min-width:49px!important;}
        }

      `}</style>

      {!interactiveOpen && (
        <PusulaGuide
          key={`global-pusula-${screen}`}
          insight={insight}
          anchorSelector=".tp-global-pusula-anchor"
          hasUnread={hasPusulaSignal}
          onLogoClick={handlePusulaClick}
          onOpenAction={(target, contentId) => {
            if (target === 'home') {
              try { window.sessionStorage.setItem('tp_pusula_open_tasks_v1', '1'); }
              catch { /* Navigation remains available. */ }
            }
            if (target === 'agendaHub' && contentId) {
              try {
                window.sessionStorage.setItem('tp_pusula_content_open_v1', contentId);
              } catch { /* Best-effort deep link. */ }
            }
            setInsight(null);
            requestNavigation(target, 'pusula-content');
          }}
        />
      )}

      <header className="tp-global-page-header">
        <div className="tp-global-page-left">
          <button
            type="button"
            className="tp-global-page-menu"
            onClick={onMenu}
            aria-label="Menüyü aç"
            title="Menü"
          >
            <NatureMenuIcon />
          </button>

          <h1 className="tp-global-page-title">{pageTitle}</h1>
        </div>

        <button
          type="button"
          className={`tp-global-pusula-anchor${
            interactiveOpen && interactiveStep === 'main'
              ? ' tp-depot-pusula-active'
              : ''
          }${hasPusulaSignal ? ' tp-pusula-has-message' : ''}`}
          onClick={handlePusulaClick}
          aria-label={readyPdf ? `${readyPdf.fieldName} için PDF raporun hazır. Açmak için dokun.` : 'Pusula'}
          title={readyPdf ? 'PusulaPDF raporun hazır · Aç' : 'Pusula'}
        >
          <span className="tp-global-pusula-stage" aria-hidden="true">
            <img
              className="tp-global-pusula-body"
              src={PUSULA_BODY_SRC}
              crossOrigin="anonymous"
              alt=""
              draggable={false}
            />
            <img
              className="tp-global-pusula-needle"
              src={PUSULA_NEEDLE_SRC}
              crossOrigin="anonymous"
              alt=""
              draggable={false}
            />
          </span>
        </button>

        <div className="tp-global-page-right">
          <button
            type="button"
            className="tp-global-glass tp-global-weather-glass"
            onClick={() => {
              const need = getInteractiveNeed();
              if (
                need?.kind === 'weather-location' ||
                need?.kind === 'support-location'
              ) {
                setInteractiveNeed(need);
                setInteractiveStep('main');
                setInteractiveOpen(true);
                return;
              }

              if (
                headerWeather.latitude !== null &&
                headerWeather.longitude !== null
              ) {
                void fetchHeaderWeather(
                  headerWeather.latitude,
                  headerWeather.longitude,
                  headerLocationLabel,
                );
              } else if (
                userGuideContext.latitude !== null &&
                userGuideContext.longitude !== null
              ) {
                void fetchHeaderWeather(
                  userGuideContext.latitude,
                  userGuideContext.longitude,
                  headerLocationLabel,
                );
              } else {
                setInteractiveNeed({
                  id: 'weather-location',
                  kind: 'weather-location',
                  title: 'Konumunu kullanarak hava bilgisini hazırlayayım mı?',
                  text: 'Konumu açabilir veya tarlanın konumunu elle ekleyebilirsin.',
                });
                setInteractiveStep('main');
                setInteractiveOpen(true);
              }
            }}
            aria-label="Konum ve hava durumu"
            title="Konum ve hava durumu"
          >
            <LeafPinIcon />
            <span className="tp-global-weather-copy">
              <small>{headerLocationLabel}</small>
              <span className="tp-global-weather-value">
                <strong>
                  {headerWeather.status === 'loading'
                    ? '…'
                    : headerWeather.temperature === null
                      ? '—°'
                      : `${Math.round(headerWeather.temperature)}°C`}
                </strong>
                <em>
                  {headerWeather.status === 'loading'
                    ? 'Hazırlanıyor'
                    : headerWeather.condition || 'Hava'}
                </em>
              </span>
            </span>
            <Sunny3DIcon />
          </button>

          <button
            type="button"
            className="tp-global-glass tp-global-points-glass"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('tp-pusula-interactive-action', {
                  detail: { screen, action: 'open-points' },
                }),
              )
            }
            aria-label="Pusula puanı"
            title="Pusula puanı"
          >
            <StarPointIcon />
            <span className="tp-global-points-copy">
              <small>Puan</small>
              <strong>
                {pointsAreLoading
                  ? '…'
                  : resolvedPoints === null || resolvedPoints === undefined
                    ? '0'
                    : <>{resolvedPoints.toLocaleString('tr-TR')}<span className="tp-global-points-unit"> P</span></>}
              </strong>
            </span>
          </button>
        </div>

      </header>

      {interactiveOpen && interactiveNeed && (
        <section
          className="tp-interactive-pusula-card"
          role="dialog"
          aria-label="Pusula interaktif rehberi"
        >
          <button
            type="button"
            className="tp-depot-pusula-close"
            onClick={() => dismissInteractive(false)}
            aria-label="Pusula rehberini kapat"
          >
            ×
          </button>

          {renderInteractiveAssistant()}
        </section>
      )}

    </>,
    document.body,
  );
}