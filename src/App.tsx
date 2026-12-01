import SoilAnalysisPage from './pages/SoilAnalysis/SoilAnalysisPage';
import PestStoreScreen from './components/PestStoreScreen';
import MarketPricesScreen from './components/MarketPricesScreen';
import AgriculturalSupportScreen from './components/AgriculturalSupportScreen';
import AgriNewsScreen from './components/AgriNewsScreen';
import PlantNutritionScreen from './components/PlantNutritionScreen';
import ProducerMarketScreen from './components/ProducerMarketScreen';
import PestGuideScreen from './components/PestGuideScreen';
import AdminPageBuilder from './pages/Admin/AdminPageBuilder';
import AuthScreens from './pages/Auth/AuthScreens';
import OnboardingScreen from './pages/Onboarding/OnboardingScreen';
import ReadyScreen from './pages/Onboarding/ReadyScreen';
import HomeScreen from './pages/Home/HomeScreen';
import NativeLocalReminderOffer from './mobile/NativeLocalReminderOffer';
import WebPushOffer from './mobile/WebPushOffer';
import CalendarScreen from './pages/Calendar/CalendarScreen';
import AiAnalysisScreen from './pages/AiAnalysis/AiAnalysisScreen';
import { Capacitor } from '@capacitor/core';
import { supabase } from './supabaseClient';
import { openArchivedPusulaPdf } from './features/pusula-pdf/services/pusulaPdfArchive.service';
import type { WeeklyPusulaReport } from './features/pusula-pdf/types';
import AddFieldScreen from './pages/AddFieldScreen';
import WeatherHubScreen from './pages/Weather/WeatherHubScreen';
import DemMapScreen from './pages/DemMap/DemMapScreen';
import UnifiedMapScreen from './pages/UnifiedMap/UnifiedMapScreen';
import type { MapSection } from './components/MapTopNav';
import PlaceholderScreen from './pages/Placeholder/PlaceholderScreen';
import NotificationsHubScreen from './pages/Notifications/NotificationsHubScreen';
import FieldDetailScreen from './pages/FieldDetailScreen';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FALLBACK_DESKTOP_MENU_ITEMS, BASE_PLACEHOLDER_META, weatherIcon } from './data/navigation';
import PusulaIntroTrailer from './components/PusulaIntroTrailer';
import AppDrawer from './components/AppDrawer';
import GlobalPusulaBand from './components/GlobalPusulaBand';
import { cmsBlockStyle, cmsText, cmsSub } from './utils/cmsUtils';
import { useEntitlementStore } from './entitlements/useEntitlementStore';
import { useMenuHistory } from './features/app-shell/hooks/useMenuHistory';
import { useAdminRole } from './features/app-shell/hooks/useAdminRole';
import { useAppCms } from './features/cms/hooks/useAppCms';
import { useAppWeatherData } from './features/weather/hooks/useAppWeatherData';
import { useFieldSatellite } from './features/satellite/hooks/useFieldSatellite';
import { useCalendarController } from './features/calendar/hooks/useCalendarController';
import { useAuthOnboardingController } from './features/auth/hooks/useAuthOnboardingController';
import { useFieldRegistryController } from './features/fields/hooks/useFieldRegistryController';
import { useFieldActivities } from './features/field-detail/hooks/useFieldActivities';
import { useFieldProductionHistory } from './features/field-detail/hooks/useFieldProductionHistory';
import { useFieldSections } from './features/field-detail/hooks/useFieldSections';
import AppShell, { type AppMenuItem } from './app/AppShell';
import { ensureAgStackGeoId } from './services/agstackGeoId.service';
import {
  startGamificationSession,
} from './gamification/useGamificationStore';
import type {
  Screen,
  Field,
} from './types';














































export default function App() {
  const { isNewUserPreview } = useEntitlementStore();
  const [screen, setScreen] = useState<Screen>('welcome');
  const [sideMenuOpen, setSideMenuOpen] = useState(false);
  const [pusulaIntroOpen, setPusulaIntroOpen] = useState(false);

  const { goBackInMenu } = useMenuHistory({
    screen,
    setScreen,
    closeMenu: () => setSideMenuOpen(false),
  });
  const {
    email,
    setEmail,
    username,
    setUsername,
    password,
    setPassword,
    authLoading,
    authMessage,
    setAuthMessage,
    verificationEmail,
    onboardingStep,
    setOnboardingStep,
    answers,
    setAnswers,
    otherProduct,
    setOtherProduct,
    selectAnswer,
    startOnboarding,
    surveyPending,
    saveOnboarding,
    nextOnboardingStep,
    skipOnboardingStep,
    handleEmailRegister,
    handleEmailLogin,
  } = useAuthOnboardingController({ isNewUserPreview, setScreen });
  const [era5MapOpen, setEra5MapOpen] = useState(false);
  const [demMapOpen, setDemMapOpen] = useState(false);
  useEffect(() => {
    const handleOpenDemMap = (event: Event) => {
      const fieldId = String((event as CustomEvent)?.detail?.fieldId ?? '').trim();
      if (fieldId) setMapFieldId(fieldId);
      setDemMapOpen(true);
    };
    window.addEventListener('tp:open-dem-map', handleOpenDemMap as EventListener);
    return () => window.removeEventListener('tp:open-dem-map', handleOpenDemMap as EventListener);
  }, []);
  const [sentinel1MapOpen, setSentinel1MapOpen] = useState(false);
  const [unifiedMapOpen, setUnifiedMapOpen] = useState(false);
  const [unifiedMapSection, setUnifiedMapSection] = useState<MapSection>('vegetation');
  const [mapFieldId, setMapFieldId] = useState('');
  const isAdmin = useAdminRole();
  const {
    cmsPages,
    cmsBlocks,
    cmsMenus,
    cmsRuntimeCss,
    cmsPageFor,
    cmsBlockFor,
    cmsMenuFor,
  } = useAppCms(screen);
  const [favoriteFieldId] = useState<string>(() => {
    try {
      return window.localStorage.getItem('tp_favorite_field_id') ?? '';
    } catch {
      return '';
    }
  });

  // Geliştirici test anahtarındaki YENİ KULLANICI modu yalnızca önizlemedir.
  // Gerçek profil/veri değişmeden mevcut yeni kullanıcı onboarding ekranı açılır.
  const newUserPreviewWasActiveRef = useRef(false);
  const newUserPreviewReturnScreenRef = useRef<Screen>('home');
  const agStackGeoIdSyncedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (isNewUserPreview) {
      if (newUserPreviewWasActiveRef.current) return;

      newUserPreviewWasActiveRef.current = true;

      const nonAppScreens = [
        'welcome',
        'login',
        'emailRegister',
        'emailLogin',
        'emailVerification',
        'onboarding',
        'ready',
      ];

      newUserPreviewReturnScreenRef.current = nonAppScreens.includes(String(screen))
        ? 'home'
        : screen;

      setPusulaIntroOpen(false);
      setOnboardingStep(0);
      setAnswers({});
      setOtherProduct('');
      setAuthMessage('');
      setScreen('onboarding');
      return;
    }

    if (!newUserPreviewWasActiveRef.current) return;

    newUserPreviewWasActiveRef.current = false;
    setPusulaIntroOpen(false);
    setScreen(newUserPreviewReturnScreenRef.current ?? 'home');
  }, [isNewUserPreview]);
  // Merkezi puan motorunu bir kez başlat.
  // Oturum varsa günlük giriş ödülünü de server-side limit kontrolüyle dener.
  useEffect(() => {
    return startGamificationSession();
  }, []);

  const {
    fieldGateNotice,
    realFields,
    setRealFields,
    selectedField,
    setSelectedField,
    fieldFormLoading,
    fieldFormMessage,
    setFieldFormMessage,
    fieldName,
    setFieldName,
    provinceOptions,
    districtOptions,
    villageOptions,
    selectedProvinceId,
    selectedDistrictId,
    locationOptionsLoading,
    locationOptionsMessage,
    fieldVillage,
    fieldAda,
    setFieldAda,
    fieldParcel,
    setFieldParcel,
    fieldLatitude,
    fieldLongitude,
    parcelLocationMessage,
    parcelLookupLoading,
    parcelLookupMessage,
    parcelGeometry,
    parcelLookupSource,
    mapBoundaryLoading,
    mapBoundaryMessage,
    mapBoundaryCandidates,
    mapBoundarySuggestedCandidateId,
    fieldArea,
    setFieldArea,
    fieldCrop,
    fieldVarietyId,
    fieldVarietyName,
    fieldVarietyOptions,
    fieldVarietyLoading,
    fieldVarietyMessage,
    fieldSeason,
    setFieldSeason,
    fieldCropCycle,
    fieldPlantingYear,
    setFieldPlantingYear,
    fieldBearing,
    setFieldBearing,
    loadProvinceOptions,
    handleProvinceSelection,
    handleDistrictSelection,
    handleVillageSelection,
    handleParcelLookup,
    handleMapBoundaryLookup,
    handleMapBoundaryAccept,
    clearMapBoundarySearch,
    openOfficialParcelQuery,
    openAddField,
    resetFieldForm,
    handleFieldCropSelection,
    handleFieldVarietySelection,
    handleAddField,
    handleDeleteField,
    districtDisplayName,
  } = useFieldRegistryController({
    screen,
    setScreen,
    isNewUserPreview,
    setPusulaIntroOpen,
    onFieldCreated: () => {
      if (isNewUserPreview || !surveyPending) return false;
      startOnboarding();
      return true;
    },
  });

  // Kayıtlı parsel sınırı olan gerçek tarlaların AgStack GeoID eşlemesini
  // ekran seçimine bağlı kalmadan arka planda tamamla. Edge Function aynı
  // geometri hash'i için kalıcı kaydı döndürdüğünden tekrar çağrılar ucuzdur.
  useEffect(() => {
    if (isNewUserPreview || !realFields.length) return;

    for (const field of realFields) {
      const fieldId = String(field?.id ?? '').trim();
      const hasBoundary = Boolean(field?.parcelGeometry);

      if (!fieldId || !hasBoundary || agStackGeoIdSyncedRef.current.has(fieldId)) {
        continue;
      }

      agStackGeoIdSyncedRef.current.add(fieldId);

      void ensureAgStackGeoId(fieldId).catch((error) => {
        // Başarısız çağrı session boyunca kilitlenmez; sonraki gerçek tarla
        // yenilemesinde veya sayfa açılışında tekrar denenebilir.
        agStackGeoIdSyncedRef.current.delete(fieldId);
        console.info(`AgStack GeoID arka plan eşlemesi tamamlanamadı (${fieldId}):`, error);
      });
    }
  }, [realFields, isNewUserPreview]);

  const {
    fieldWeather,
    fieldHourlyWeather,
    loadFieldHourlyWeather,
    weatherHubFieldId,
    setWeatherHubFieldId,
    loadHomeWeather,
    loadFieldWeather,
    nasaPowerState,
    era5ClimateState,
    unifiedClimateContext,
  } = useAppWeatherData({ realFields, favoriteFieldId });

  useEffect(() => {
    if (screen !== 'home') return;
    const preferredHomeField =
      realFields.find((field) => String(field.id) === favoriteFieldId) ??
      realFields[0] ??
      null;
    void loadHomeWeather(preferredHomeField);
  }, [screen, realFields, favoriteFieldId]);

  const { satelliteByField, loadFieldSatellite } = useFieldSatellite();
  const {
    calendarReminders,
    calendarLoading,
    reminderFormOpen,
    reminderFormLoading,
    reminderMessage,
    reminderFieldId,
    reminderType,
    reminderTitle,
    reminderDate,
    reminderTime,
    reminderNotes,
    setReminderFormOpen,
    setReminderMessage,
    setReminderFieldId,
    setReminderType,
    setReminderTitle,
    setReminderDate,
    setReminderTime,
    setReminderNotes,
    pushSupported,
    pushEnabled,
    pushLoading,
    pushMessage,
    openCalendarScreen,
    openReminderModal,
    handleAddReminder,
    handleToggleReminder,
    handleDeleteReminder,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPushNotification,
  } = useCalendarController({ realFields, selectedField, setScreen });

  useEffect(() => {
    const openCalendar = () => openCalendarScreen();
    window.addEventListener('tp:open-calendar', openCalendar);
    return () => window.removeEventListener('tp:open-calendar', openCalendar);
  }, [openCalendarScreen]);

  const [fieldControlFieldId, setFieldControlFieldId] = useState('');
  const [soilFieldId, setSoilFieldId] = useState('');

  const {
    fieldSections,
    sectionsLoading,
    sectionFormOpen,
    setSectionFormOpen,
    sectionFormLoading,
    sectionFormMessage,
    setSectionFormMessage,
    sectionName,
    setSectionName,
    sectionCrop,
    setSectionCrop,
    sectionArea,
    setSectionArea,
    resetSectionForm,
    loadFieldSections,
    handleAddFieldSection,
    handleDeleteFieldSection,
  } = useFieldSections({ selectedField });

  const {
    annualSeasons,
    perennialYields,
    historyLoading,
    historyMessage,
    annualFormOpen,
    setAnnualFormOpen,
    annualFormLoading,
    annualYear,
    setAnnualYear,
    annualCrop,
    setAnnualCrop,
    annualPlantingDate,
    setAnnualPlantingDate,
    annualHarvestDate,
    setAnnualHarvestDate,
    annualNotes,
    setAnnualNotes,
    yieldFormOpen,
    setYieldFormOpen,
    yieldFormLoading,
    yieldYear,
    setYieldYear,
    yieldKg,
    setYieldKg,
    yieldHarvestDate,
    setYieldHarvestDate,
    yieldNotes,
    setYieldNotes,
    productionProfileOpen,
    setProductionProfileOpen,
    productionProfileLoading,
    productionProfileMessage,
    setProductionProfileMessage,
    detailCropCycle,
    setDetailCropCycle,
    detailPlantingYear,
    setDetailPlantingYear,
    detailBearing,
    setDetailBearing,
    resetAnnualForm,
    resetYieldForm,
    loadProductionHistory,
    handleSaveProductionProfile,
    handleAddAnnualSeason,
    handleDeleteAnnualSeason,
    handleAddPerennialYield,
    handleDeletePerennialYield,
    syncProfileFromField,
  } = useFieldProductionHistory({ selectedField, setSelectedField, setRealFields });

  const {
    activities,
    activitiesLoading,
    activityFormOpen,
    setActivityFormOpen,
    activityFormLoading,
    activityMessage,
    setActivityMessage,
    activityType,
    setActivityType,
    activityDate,
    setActivityDate,
    activityProductName,
    activityPhiDays,
    setActivityPhiDays,
    setActivityProductName,
    activityQuantity,
    setActivityQuantity,
    activityUnit,
    setActivityUnit,
    activityDoseMode,
    setActivityDoseMode,
    activityWaterM3,
    setActivityWaterM3,
    activityDurationHours,
    setActivityDurationHours,
    activityCost,
    setActivityCost,
    activityNotes,
    setActivityNotes,
    activityPhoto,
    activityPhotoPreview,
    aiAnalysis,
    diagnosisSequenceNo,
    diagnosisNeedsMoreEvidence,
    diagnosisRequestedEvidence,
    aiAnalyzing,
    aiAnalysisError,
    aiAccessStatus,
    aiAccessLoading,
    aiHistorySaveStatus,
    aiHistorySaveMessage,
    aiHistorySavedPoints,
    clearActivityPhoto,
    handleActivityPhotoChange,
    openAiAnalysisScreen,
    handleAiAnalyzeActivityPhoto,
    handleDiagnosisFollowUpPhoto,
    loadFieldActivities,
    openActivityForm,
    handleAddActivity,
    handleSaveAiAnalysisToHistory,
    handleDeleteActivity,
  } = useFieldActivities({
    selectedField,
    setSelectedField,
    realFields,
    setScreen,
    unifiedClimateContext,
  });

  const [fieldFabOpen, setFieldFabOpen] = useState(false);
  const [fieldDetailEntry, setFieldDetailEntry] = useState<{
    fieldId: string;
    actionTarget: string | null;
    nonce: number;
  } | null>(null);
  const [fieldStatusRequest, setFieldStatusRequest] = useState<{
    fieldId: string;
    initialTab?: 'summary' | 'plant' | 'crop' | 'soil' | 'irrigation' | 'risk' | 'data' | 'input';
    actionTarget?: string | null;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    const handleNativeBack = (event: Event) => {
      const detail =
        (event as CustomEvent<{ handled?: boolean }>).detail ?? {};

      if (detail.handled) return;

      if (sideMenuOpen) {
        detail.handled = true;
        setSideMenuOpen(false);
        return;
      }

      if (unifiedMapOpen) {
        detail.handled = true;
        setUnifiedMapOpen(false);
        return;
      }

      if (sentinel1MapOpen) {
        detail.handled = true;
        setSentinel1MapOpen(false);
        return;
      }

      if (demMapOpen) {
        detail.handled = true;
        setDemMapOpen(false);
        return;
      }

      if (era5MapOpen) {
        detail.handled = true;
        setEra5MapOpen(false);
        return;
      }

      if (pusulaIntroOpen) {
        detail.handled = true;
        setPusulaIntroOpen(false);
        return;
      }

      if (fieldFabOpen) {
        detail.handled = true;
        setFieldFabOpen(false);
        return;
      }

      if (screen === 'emailRegister' || screen === 'emailVerification') {
        detail.handled = true;
        setScreen('emailLogin');
        return;
      }

      if (screen === 'onboarding' && onboardingStep > 0) {
        detail.handled = true;
        setOnboardingStep((step) => Math.max(0, step - 1));
        return;
      }

      const rootScreens = new Set<string>([
        'home',
        'welcome',
        'login',
        'emailLogin',
        'onboarding',
        'ready',
      ]);

      if (!rootScreens.has(String(screen))) {
        detail.handled = true;
        goBackInMenu();
      }
    };

    window.addEventListener(
      'tp:native-back',
      handleNativeBack as EventListener,
    );

    return () => {
      window.removeEventListener(
        'tp:native-back',
        handleNativeBack as EventListener,
      );
    };
  }, [
    sideMenuOpen,
    unifiedMapOpen,
    sentinel1MapOpen,
    demMapOpen,
    era5MapOpen,
    pusulaIntroOpen,
    fieldFabOpen,
    screen,
    onboardingStep,
  ]);

  const statusInfo = {
    good: {
      label: 'İyi',
      color: '#2f7d32',
      bg: '#edf7ed',
    },
    check: {
      label: 'Kontrol Et',
      color: '#d58b00',
      bg: '#fff7df',
    },
    urgent: {
      label: 'İlgilen',
      color: '#d8453a',
      bg: '#fff0ee',
    },
  };

  const openFieldDetail = (
    field: Field,
    entry: { actionTarget?: string | null } = {},
  ) => {
    setFieldFabOpen(false);
    setSelectedField(field);

    // Eski Tarla Detayı sayfası artık kullanıcı akışında yok. Tüm tarla durumu,
    // kayıt ve veri girişleri tek Tarla Durumu merkezinde açılır.
    const actionTarget = String(entry.actionTarget ?? '').trim() || null;
    const targetText = actionTarget ?? '';
    const initialTab = /soil-analysis|soil/i.test(targetText)
      ? 'soil'
      : /irrigation|last-irrigation|soil-water/i.test(targetText)
        ? 'irrigation'
        : /field-growth|phenology|observation/i.test(targetText)
          ? 'plant'
          : actionTarget
            ? 'input'
            : 'summary';

    setFieldDetailEntry(null);
    setFieldStatusRequest({
      fieldId: String(field.id),
      initialTab,
      actionTarget,
      nonce: Date.now(),
    });
    setScreen('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const openPusulaPdfReport = async (reportId: string) => {
      setScreen('notificationsHub');
      window.scrollTo({ top: 0, behavior: 'auto' });
      if (!reportId) return;
      try {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error('Raporu açmak için oturum açmalısın.');
        const { data: report, error } = await supabase
          .from('weekly_field_reports').select('*')
          .eq('id', reportId).eq('user_id', auth.user.id).eq('status', 'ready')
          .single();
        if (error || !report) throw error ?? new Error('Hazır rapor bulunamadı.');
        await openArchivedPusulaPdf(report as WeeklyPusulaReport);
      } catch (error) {
        console.error('[PUSULAPDF] Bildirimden rapor açılamadı:', error);
        window.alert(error instanceof Error ? error.message : 'Rapor açılmadı. Bildirimler bölümünden yeniden deneyebilirsin.');
      }
    };

    const handleOpenPusulaPdf = (event: Event) => {
      const detail = (event as CustomEvent<{ reportId?: string }>).detail;
      void openPusulaPdfReport(String(detail?.reportId ?? '').trim());
    };

    window.addEventListener('tp:open-pusulapdf', handleOpenPusulaPdf as EventListener);
    const handleNativeNotificationOpen = (event: Event) => {
      const detail =
        (event as CustomEvent<Record<string, unknown>>).detail ?? {};

      const fieldId = String(
        detail.fieldId ?? detail.field_id ?? '',
      ).trim();
      const target = String(
        detail.target ??
          detail.actionTarget ??
          detail.action_target ??
          '',
      ).trim();
      const source = String(detail.source ?? '').trim();
      const url = String(detail.url ?? '').trim();

      if (target === 'pusulapdf' || source === 'pusulapdf') {
        const reportId = String(detail.reportId ?? detail.report_id ?? '').trim();
        const notificationId = String(detail.notificationId ?? detail.notification_id ?? '').trim();
        void (async () => {
          if (reportId) {
            await openPusulaPdfReport(reportId);
            return;
          }
          if (notificationId) {
            const { data: auth } = await supabase.auth.getUser();
            if (auth.user) {
              const { data: notice } = await supabase.from('app_notifications')
                .select('data').eq('id', notificationId).eq('user_id', auth.user.id)
                .maybeSingle();
              const resolvedId = String((notice?.data as Record<string, unknown> | null)?.reportId ?? '').trim();
              if (resolvedId) {
                await openPusulaPdfReport(resolvedId);
                return;
              }
            }
          }
          setScreen('notificationsHub');
        })();
        return;
      }

      const actionTargetRaw = String(detail.actionTarget ?? detail.action_target ?? '').trim();
      const isContentNotice =
        actionTargetRaw === 'news' ||
        actionTargetRaw === 'article' ||
        source === 'published_content' ||
        String(detail.category ?? '') === 'news' ||
        Boolean(detail.contentId ?? detail.content_id);
      if (isContentNotice) {
        const openContent = (id: string) => {
          try { window.sessionStorage.setItem('tp_pusula_content_open_v1', id); } catch { /* best effort */ }
          setScreen('agendaHub');
          window.scrollTo({ top: 0, behavior: 'auto' });
        };
        const directId = String(detail.contentId ?? detail.content_id ?? '').trim();
        const noticeId = String(detail.notificationId ?? detail.notification_id ?? '').trim();
        if (directId) { openContent(directId); return; }
        void (async () => {
          if (noticeId) {
            const { data: auth } = await supabase.auth.getUser();
            if (auth.user) {
              const { data: notice } = await supabase.from('app_notifications')
                .select('data').eq('id', noticeId).eq('user_id', auth.user.id).maybeSingle();
              const resolved = String((notice?.data as Record<string, unknown> | null)?.contentId ?? '').trim();
              if (resolved) { openContent(resolved); return; }
            }
          }
          setScreen('agendaHub');
          window.scrollTo({ top: 0, behavior: 'auto' });
        })();
        return;
      }

      const shouldOpenSatellite =
        source === 'satellite' ||
        /(?:open=ndvi|satellite|vegetation|ndvi)/i.test(url) ||
        /(?:satellite|ndvi|vegetation)/i.test(target);

      if (shouldOpenSatellite && fieldId) {
        setMapFieldId(fieldId);
        setUnifiedMapSection('vegetation');
        setUnifiedMapOpen(true);
        setScreen('home');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      if (target === 'calendar') {
        setScreen('calendar');
        openCalendarScreen();
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      if (
        target === 'notificationsHub' ||
        target === 'notifications'
      ) {
        setScreen('notificationsHub');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      if (fieldId) {
        const field = realFields.find(
          (item) => String(item.id) === fieldId,
        );

        if (field) {
          openFieldDetail(field, {
            actionTarget: target || null,
          });
          return;
        }
      }

      const directScreens: Screen[] = [
        'home',
        'weatherHub',
        'marketHub',
        'supportHub',
        'agendaHub',
        'nutritionHub',
        'pestGuideHub',
        'producerMarketHub',
        'fieldNotebookHub',
        'settingsHub',
        'notificationsHub',
      ];

      if (directScreens.includes(target as Screen)) {
        setScreen(target as Screen);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      const openFieldStatus = (initialTab: string) => {
        setScreen('home');
        window.scrollTo({ top: 0, behavior: 'auto' });
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('tp:open-field-status', {
              detail: { fieldId: fieldId || null, initialTab },
            }),
          );
        }, 0);
      };

      if (target === 'weather' || target === 'spray_weather') {
        setScreen('weatherHub');
      } else if (target === 'ai') {
        setScreen('aiAnalysis');
      } else if (target === 'map_vegetation') {
        setScreen('fieldControlHub');
      } else if (target === 'soil') {
        openFieldStatus('soil');
      } else if (target === 'irrigation_detail') {
        openFieldStatus('irrigation');
      } else if (target === 'field_growth') {
        openFieldStatus('plant');
      } else {
        setScreen('notificationsHub');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    // Web push: service worker forwards the tapped notification's payload.
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'tp:notification-open') {
        handleNativeNotificationOpen(
          new CustomEvent('tp:native-notification-open', { detail: event.data.detail ?? {} }),
        );
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }
    // Cold start from a web-push tap: ?tp_open=<target>&tp_field=<id>
    try {
      const qp = new URLSearchParams(window.location.search);
      const tpOpen = qp.get('tp_open');
      if (tpOpen) {
        const tpField = qp.get('tp_field');
        window.history.replaceState({}, '', window.location.pathname);
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('tp:native-notification-open', {
              detail: { target: tpOpen, fieldId: tpField || undefined },
            }),
          );
        }, 1500);
      }
    } catch { /* ignore */ }

    window.addEventListener(
      'tp:native-notification-open',
      handleNativeNotificationOpen as EventListener,
    );

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
      window.removeEventListener('tp:open-pusulapdf', handleOpenPusulaPdf as EventListener);
      window.removeEventListener(
        'tp:native-notification-open',
        handleNativeNotificationOpen as EventListener,
      );
    };
  }, [realFields]);

  const openFieldStatusFromDetail = () => {
    if (!selectedField) return;
    setFieldStatusRequest({
      fieldId: String(selectedField.id),
      initialTab: 'summary',
      actionTarget: null,
      nonce: Date.now(),
    });
    setFieldDetailEntry(null);
    setScreen('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (screen !== 'fieldDetail' || !selectedField) return;
    void loadFieldSections(selectedField);
    void loadProductionHistory(selectedField);
    void loadFieldActivities(selectedField);
    syncProfileFromField(selectedField);
  }, [screen, selectedField?.id]);

  const openSoilAnalysisForField = (field?: Field | null) => {
    if (field) {
      setSoilFieldId(String(field.id));
    }
    setScreen('soilAnalysisHub');
  };


  if (pusulaIntroOpen) {
    const clearPreviewSeenFlag = () => {
      if (!isNewUserPreview || typeof window === 'undefined') return;

      // Önizleme gerçek kullanıcının "fragmanı gördü" kaydını kirletmesin.
      try {
        window.localStorage.removeItem('tp_pusula_intro_seen_v1');
      } catch {
        // localStorage kapalıysa önizleme yine çalışır.
      }
    };

    return (
      <PusulaIntroTrailer
        open
        hasFields={isNewUserPreview ? false : realFields.length > 0}
        onClose={() => {
          setPusulaIntroOpen(false);
          clearPreviewSeenFlag();
        }}
        onStartFirstField={() => {
          setPusulaIntroOpen(false);
          clearPreviewSeenFlag();

          if (isNewUserPreview) {
            // Test hesabındaki gerçek tarlalar alan limitini tetiklemesin.
            // Form açılır; aşağıdaki handleAddField koruması gerçek kayıt yapılmasını engeller.
            resetFieldForm();
            setFieldFormMessage('');
            setScreen('addField');
            if (provinceOptions.length === 0) void loadProvinceOptions();
            return;
          }

          openAddField();
        }}
      />
    );
  }

  if (screen === 'calendar' || screen === 'fieldNotebookHub') {
    return (
      <CalendarScreen
        cmsRuntimeCss={cmsRuntimeCss}
        cmsPageFor={cmsPageFor}
        cmsBlockFor={cmsBlockFor}
        cmsMenuFor={cmsMenuFor}
        cmsText={cmsText}
        cmsSub={cmsSub}
        cmsBlockStyle={cmsBlockStyle}
        calendarReminders={calendarReminders}
        calendarLoading={calendarLoading}
        pushEnabled={pushEnabled}
        pushSupported={pushSupported}
        pushMessage={pushMessage}
        pushLoading={pushLoading}
        reminderMessage={reminderMessage}
        reminderFormOpen={reminderFormOpen}
        reminderFieldId={reminderFieldId}
        reminderType={reminderType}
        reminderTitle={reminderTitle}
        reminderDate={reminderDate}
        reminderTime={reminderTime}
        reminderNotes={reminderNotes}
        reminderFormLoading={reminderFormLoading}
        realFields={realFields}
        setScreen={setScreen}
        setReminderFormOpen={setReminderFormOpen}
        setReminderMessage={setReminderMessage}
        setReminderFieldId={setReminderFieldId}
        setReminderType={setReminderType}
        setReminderTitle={setReminderTitle}
        setReminderDate={setReminderDate}
        setReminderTime={setReminderTime}
        setReminderNotes={setReminderNotes}
        openReminderModal={openReminderModal}
        handleAddReminder={handleAddReminder}
        handleToggleReminder={handleToggleReminder}
        handleDeleteReminder={handleDeleteReminder}
        enablePushNotifications={enablePushNotifications}
        disablePushNotifications={disablePushNotifications}
        sendTestPushNotification={sendTestPushNotification}
        openAiAnalysisScreen={openAiAnalysisScreen}
        initialView={screen === 'fieldNotebookHub' ? 'notebook' : 'calendar'}
      />
    );
  }

  if (screen === 'aiAnalysis') {
    return (
      <>
        <AppDrawer
          open={sideMenuOpen}
          activeScreen={screen}
          onClose={() => setSideMenuOpen(false)}
          onNavigate={(target, label) => {
            setSideMenuOpen(false);

            if (label === 'Tarlalarım') {
              setScreen('home');
              window.setTimeout(() => {
                document
                  .querySelector('.tp-home-field')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }, 80);
              return;
            }

            setScreen(target as Screen);
          }}
        />

        <GlobalPusulaBand
          screen="aiAnalysis"
          title="Pusula AI"
          fieldName={
            realFields.find((field) => String(field.id) === String(favoriteFieldId))?.name ??
            realFields[0]?.name ??
            null
          }
          onBack={goBackInMenu}
          onMenu={() => setSideMenuOpen(true)}
          onOpenAi={() => setScreen('aiAnalysis')}
        />

        <div className="tp-app-shell-content tp-app-shell-content--with-global-band">
          <AiAnalysisScreen
          cmsRuntimeCss={cmsRuntimeCss}
          cmsPageFor={cmsPageFor}
          cmsBlockFor={cmsBlockFor}
          cmsText={cmsText}
          cmsSub={cmsSub}
          aiAccessStatus={aiAccessStatus}
          aiAccessLoading={aiAccessLoading}
          realFields={realFields}
          fieldWeather={fieldWeather}
          loadFieldWeather={loadFieldWeather}
          unifiedClimateContext={unifiedClimateContext}
          selectedField={selectedField}
          setSelectedField={setSelectedField}
          activityPhotoPreview={activityPhotoPreview}
          activityPhoto={activityPhoto}
          activityNotes={activityNotes}
          activityMessage={activityMessage}
          setActivityNotes={setActivityNotes}
          aiAnalyzing={aiAnalyzing}
          aiAnalysisError={aiAnalysisError}
          aiAnalysis={aiAnalysis}
          diagnosisSequenceNo={diagnosisSequenceNo}
          diagnosisNeedsMoreEvidence={diagnosisNeedsMoreEvidence}
          diagnosisRequestedEvidence={diagnosisRequestedEvidence}
          aiHistorySaveStatus={aiHistorySaveStatus}
          aiHistorySaveMessage={aiHistorySaveMessage}
          aiHistorySavedPoints={aiHistorySavedPoints}
          setScreen={setScreen}
          clearActivityPhoto={clearActivityPhoto}
          handleActivityPhotoChange={handleActivityPhotoChange}
          handleAiAnalyzeActivityPhoto={handleAiAnalyzeActivityPhoto}
          handleDiagnosisFollowUpPhoto={handleDiagnosisFollowUpPhoto}
          handleSaveAiAnalysisToHistory={handleSaveAiAnalysisToHistory}
          openAddField={openAddField}
          openCalendarScreen={openCalendarScreen}
          />
        </div>
      </>
    );
  }

  if (
    screen === 'welcome' ||
    screen === 'login' ||
    screen === 'emailRegister' ||
    screen === 'emailLogin' ||
    screen === 'emailVerification'
  ) {
    return (
      <AuthScreens
        screen={screen}
        setScreen={setScreen}
        cmsRuntimeCss={cmsRuntimeCss}
        email={email}
        setEmail={setEmail}
        username={username}
        setUsername={setUsername}
        password={password}
        setPassword={setPassword}
        authLoading={authLoading}
        authMessage={authMessage}
        setAuthMessage={setAuthMessage}
        verificationEmail={verificationEmail}
        handleEmailRegister={handleEmailRegister}
        handleEmailLogin={handleEmailLogin}
      />
    );
  }

  if (screen === 'onboarding') {
    return (
      <OnboardingScreen
        cmsRuntimeCss={cmsRuntimeCss}
        onboardingStep={onboardingStep}
        answers={answers}
        otherProduct={otherProduct}
        authMessage={authMessage}
        authLoading={authLoading}
        onOtherProductChange={setOtherProduct}
        onBack={() => {
          if (onboardingStep === 0) {
            if (isNewUserPreview) return;
            // Tarla zaten eklendi; anketi geri tuşuyla geçen kullanıcıyı
            // giriş ekranına atmak yerine anketi boş kaydedip ana sayfaya al.
            void saveOnboarding();
          } else {
            setOnboardingStep(onboardingStep - 1);
          }
        }}
        onSelectAnswer={selectAnswer}
        onSkip={skipOnboardingStep}
        onNext={nextOnboardingStep}
      />
    );
  }

  if (screen === 'addField') {
    return (
      <AddFieldScreen
        cmsRuntimeCss={cmsRuntimeCss}
        setScreen={setScreen}
        fieldName={fieldName}
        setFieldName={setFieldName}
        selectedProvinceId={selectedProvinceId}
        selectedDistrictId={selectedDistrictId}
        provinceOptions={provinceOptions}
        districtOptions={districtOptions}
        villageOptions={villageOptions}
        fieldVillage={fieldVillage}
        locationOptionsLoading={locationOptionsLoading}
        locationOptionsMessage={locationOptionsMessage}
        fieldAda={fieldAda}
        setFieldAda={setFieldAda}
        fieldParcel={fieldParcel}
        setFieldParcel={setFieldParcel}
        parcelLookupLoading={parcelLookupLoading}
        parcelLookupMessage={parcelLookupMessage}
        parcelGeometry={parcelGeometry}
        parcelLookupSource={parcelLookupSource}
        mapBoundaryLoading={mapBoundaryLoading}
        mapBoundaryMessage={mapBoundaryMessage}
        mapBoundaryCandidates={mapBoundaryCandidates}
        mapBoundarySuggestedCandidateId={mapBoundarySuggestedCandidateId}
        parcelLocationMessage={parcelLocationMessage}
        fieldLatitude={fieldLatitude}
        fieldLongitude={fieldLongitude}
        fieldArea={fieldArea}
        setFieldArea={setFieldArea}
        fieldSeason={fieldSeason}
        setFieldSeason={setFieldSeason}
        fieldCrop={fieldCrop}
        fieldVarietyId={fieldVarietyId}
        fieldVarietyName={fieldVarietyName}
        fieldVarietyOptions={fieldVarietyOptions}
        fieldVarietyLoading={fieldVarietyLoading}
        fieldVarietyMessage={fieldVarietyMessage}
        fieldCropCycle={fieldCropCycle}
        fieldPlantingYear={fieldPlantingYear}
        setFieldPlantingYear={setFieldPlantingYear}
        fieldBearing={fieldBearing}
        setFieldBearing={setFieldBearing}
        fieldFormMessage={fieldFormMessage}
        fieldFormLoading={fieldFormLoading}
        getDistrictDisplayName={districtDisplayName}
        handleProvinceSelection={handleProvinceSelection}
        handleDistrictSelection={handleDistrictSelection}
        handleVillageSelection={handleVillageSelection}
        handleParcelLookup={handleParcelLookup}
        handleMapBoundaryLookup={handleMapBoundaryLookup}
        handleMapBoundaryAccept={handleMapBoundaryAccept}
        clearMapBoundarySearch={clearMapBoundarySearch}
        openOfficialParcelQuery={openOfficialParcelQuery}
        handleFieldCropSelection={handleFieldCropSelection}
        handleFieldVarietySelection={handleFieldVarietySelection}
        handleAddField={handleAddField}
      />
    );
  }

  if (screen === 'ready') {
    return (
      <ReadyScreen
        cmsRuntimeCss={cmsRuntimeCss}
        onContinue={() => {
          // Onboarding'in son adımı artık ana sayfaya uğramadan
          // doğrudan "Yeni Tarla Ekle" akışını açar.
          if (isNewUserPreview) {
            // Test önizlemesinde gerçek hesabın mevcut tarlaları / plan limiti
            // yeni kullanıcı deneyimini bozmasın; yalnız formu gösteririz.
            resetFieldForm();
            setFieldFormMessage('');
            setPusulaIntroOpen(false);
            setScreen('addField');

            if (provinceOptions.length === 0) {
              void loadProvinceOptions();
            }
            return;
          }

          setPusulaIntroOpen(false);
          openAddField();
        }}
      />
    );
  }

  if (screen === 'fieldDetail' && selectedField) {
    return (
      <FieldDetailScreen
        {...{
          activities,
          activitiesLoading,
          activityCost,
          activityDate,
          activityDoseMode,
          activityDurationHours,
          activityFormLoading,
          activityFormOpen,
          activityMessage,
          activityNotes,
          activityPhoto,
          activityPhotoPreview,
          activityProductName,
          activityPhiDays,
          setActivityPhiDays,
          activityQuantity,
          activityType,
          activityUnit,
          activityWaterM3,
          aiAnalysis,
          aiAnalysisError,
          aiAnalyzing,
          annualCrop,
          annualFormLoading,
          annualFormOpen,
          annualHarvestDate,
          annualNotes,
          annualPlantingDate,
          annualSeasons,
          annualYear,
          clearActivityPhoto,
          cmsRuntimeCss,
          detailBearing,
          detailCropCycle,
          detailPlantingYear,
          fieldDetailEntry,
          openFieldStatusFromDetail,
          fieldFabOpen,
          fieldSections,
          handleActivityPhotoChange,
          handleAddActivity,
          handleAddAnnualSeason,
          handleAddFieldSection,
          handleAddPerennialYield,
          handleAiAnalyzeActivityPhoto,
          handleDeleteActivity,
          handleDeleteField,
          handleDeleteAnnualSeason,
          handleDeleteFieldSection,
          handleDeletePerennialYield,
          handleSaveProductionProfile,
          historyLoading,
          historyMessage,
          openActivityForm,
          openAiAnalysisScreen,
          openReminderModal,
          openSoilAnalysisForField,
          perennialYields,
          productionProfileLoading,
          productionProfileMessage,
          productionProfileOpen,
          resetAnnualForm,
          resetSectionForm,
          resetYieldForm,
          sectionArea,
          sectionCrop,
          sectionFormLoading,
          sectionFormMessage,
          sectionFormOpen,
          sectionName,
          sectionsLoading,
          selectedField,
          setActivityCost,
          setActivityDate,
          setActivityDoseMode,
          setActivityDurationHours,
          setActivityFormOpen,
          setActivityMessage,
          setActivityNotes,
          setActivityProductName,
          setActivityQuantity,
          setActivityType,
          setActivityUnit,
          setActivityWaterM3,
          setAnnualCrop,
          setAnnualFormOpen,
          setAnnualHarvestDate,
          setAnnualNotes,
          setAnnualPlantingDate,
          setAnnualYear,
          setDetailBearing,
          setDetailCropCycle,
          setDetailPlantingYear,
          setFieldFabOpen,
          setProductionProfileMessage,
          setProductionProfileOpen,
          setScreen,
          setSectionArea,
          setSectionCrop,
          setSectionFormMessage,
          setSectionFormOpen,
          setSectionName,
          setYieldFormOpen,
          setYieldHarvestDate,
          setYieldKg,
          setYieldNotes,
          setYieldYear,
          statusInfo,
          yieldFormLoading,
          yieldFormOpen,
          yieldHarvestDate,
          yieldKg,
          yieldNotes,
          yieldYear
        }}
      />
    );
  }

  // Yönetim yalnızca web panelinde; mağaza derlemelerinde menüde görünmez.
  const webAdmin = isAdmin && !Capacitor.isNativePlatform() && import.meta.env.VITE_APP_STORE_RELEASE !== 'true';
  const cmsDesktopMenuItems = cmsMenus.filter(item=>item.is_visible && item.show_desktop && (!item.admin_only || webAdmin)).sort((a,b)=>a.position-b.position).map(item=>({screen:((item.page_key || 'home') as Screen),icon:item.icon || '•',label:item.label,badge:item.badge_text || undefined}));
  const desktopMenuItems: AppMenuItem[] = [
    ...(cmsDesktopMenuItems.length ? cmsDesktopMenuItems : FALLBACK_DESKTOP_MENU_ITEMS),
    ...(webAdmin && !(cmsDesktopMenuItems.length && cmsDesktopMenuItems.some(item=>item.screen==='adminHub')) ? [{screen:'adminHub' as Screen,icon:'◆',label:'Yönetim',badge:'ADMIN'}] : []),
  ].map((item) => {
    if (String(item.screen) === 'inventoryHub') {
      return { ...item, label: 'Depom' };
    }

    if (String(item.screen) === 'supportHub') {
      return { ...item, label: 'Tarımsal Destek' };
    }

    if (String(item.screen) === 'agendaHub') {
      return { ...item, label: 'Tarım Gündemi' };
    }

    if (String(item.screen) === 'pestGuideHub') {
      return { ...item, label: 'Bilgi Rehberi' };
    }

    return item;
  }).filter((item) => String(item.screen) !== 'soilAnalysisHub');

  const placeholderMeta = { ...BASE_PLACEHOLDER_META };
  (Object.keys(BASE_PLACEHOLDER_META) as Screen[]).forEach((pageScreen)=>{
    const page=cmsPages.find(item=>item.page_key===pageScreen && item.is_visible);
    const base=BASE_PLACEHOLDER_META[pageScreen]; if(!page || !base) return;
    const cmsCards=cmsBlocks.filter(item=>item.page_key===pageScreen && item.is_visible).sort((a,b)=>a.position-b.position).map(item=>item.title || item.block_key);
    placeholderMeta[pageScreen]={title:page.title || base.title,subtitle:page.subtitle || base.subtitle,icon:page.icon || base.icon,cards:cmsCards.length?cmsCards:base.cards};
  });
    if (unifiedMapOpen) {
    return (
      <UnifiedMapScreen
        fields={realFields}
        selectedFieldId={
          mapFieldId ||
          soilFieldId ||
          weatherHubFieldId ||
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        initialSection={unifiedMapSection}
        onFieldChange={(id) => {
          setMapFieldId(id);
          setSoilFieldId(id);
          setWeatherHubFieldId(id);
          setFieldControlFieldId(id);
        }}
        onBack={() => setUnifiedMapOpen(false)}
      />
    );
  }

    if (sentinel1MapOpen) {
    return (
      <UnifiedMapScreen
        fields={realFields}
        selectedFieldId={mapFieldId || soilFieldId || favoriteFieldId || String(realFields[0]?.id ?? '')}
        initialSection="radar"
        onFieldChange={(id) => { setMapFieldId(id); setSoilFieldId(id); }}
        onBack={() => setSentinel1MapOpen(false)}
      />
    );
  }

    if (demMapOpen) {
    return (
      <DemMapScreen
        fields={realFields}
        selectedFieldId={
          mapFieldId ||
          soilFieldId ||
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        onFieldChange={(id) => {
          setMapFieldId(id);
          setSoilFieldId(id);
        }}
        onBack={() => setDemMapOpen(false)}
      />
    );
  }

    if (era5MapOpen) {
    return (
      <UnifiedMapScreen
        fields={realFields}
        selectedFieldId={mapFieldId || weatherHubFieldId || favoriteFieldId || String(realFields[0]?.id ?? '')}
        initialSection="climate"
        onFieldChange={(id) => { setMapFieldId(id); setWeatherHubFieldId(id); }}
        onBack={() => setEra5MapOpen(false)}
      />
    );
  }


  const withGlobalDrawer = (
    content: ReactNode,
    showGlobalBand = true,
  ) => (
    <AppShell
      screen={screen}
      drawerOpen={sideMenuOpen}
      menuItems={desktopMenuItems}
      fields={realFields}
      favoriteFieldId={favoriteFieldId}
      weatherHubFieldId={weatherHubFieldId}
      showGlobalBand={showGlobalBand}
      onCloseDrawer={() => setSideMenuOpen(false)}
      onOpenDrawer={() => setSideMenuOpen(true)}
      onNavigate={(target, label) => {
        setSideMenuOpen(false);

        if (label === 'Tarlalarım') {
          setScreen('home');
          window.setTimeout(() => {
            document
              .querySelector('.tp-home-field')
              ?.scrollIntoView({ behavior: 'smooth' });
          }, 80);
          return;
        }

        setScreen(target);
      }}
      onBack={goBackInMenu}
      onOpenAi={() => setScreen('aiAnalysis')}
    >
      {content}
    </AppShell>
  );

  if (screen === 'notificationsHub') {
    return withGlobalDrawer(
      <NotificationsHubScreen
        fields={realFields}
        selectedFieldId={
          selectedField?.id ??
          favoriteFieldId ??
          realFields[0]?.id ??
          ''
        }
        setScreen={setScreen}
        onOpenFieldDetail={openFieldDetail}
      />,
    );
  }

  if (screen === 'soilAnalysisHub') {
    return withGlobalDrawer(
      <SoilAnalysisPage
        fields={realFields}
        selectedFieldId={
          soilFieldId ||
          String(
            realFields.find(
              (field) => String(field.id) === favoriteFieldId,
            )?.id ??
              realFields[0]?.id ??
              '',
          )
        }
        onFieldChange={(id) => setSoilFieldId(id)}
        onBack={() => setScreen('home')}
        onNavigate={(target) => setScreen(target as Screen)}
        onOpenDemMap={() => setDemMapOpen(true)}
        onOpenSentinel1Map={() => setSentinel1MapOpen(true)}
      />
    );
  }


  if (screen === 'inventoryHub') {
    return withGlobalDrawer(
      <PestStoreScreen
        fields={realFields}
        screen={screen}
        desktopMenuItems={desktopMenuItems}
        sideMenuOpen={false}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
        onNavigateToField={(fieldId) => {
          const field = realFields.find(
            (item) => String(item.id) === String(fieldId),
          );

          if (field) {
            openFieldDetail(field);
          }
        }}
      />
    );
  }

  if (screen === 'marketHub') {
    return withGlobalDrawer(
      <MarketPricesScreen
        fields={realFields}
        selectedFieldId={
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        screen={screen}
        setScreen={setScreen}
      />
    );
  }

  if (screen === 'supportHub') {
    return withGlobalDrawer(
      <AgriculturalSupportScreen
        fields={realFields}
        selectedFieldId={
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        screen={screen}
        desktopMenuItems={desktopMenuItems}
        sideMenuOpen={false}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
      />,
    );
  }

  if (screen === 'fieldControlHub') {
    return withGlobalDrawer(
      <UnifiedMapScreen
        fields={realFields}
        selectedFieldId={
          mapFieldId ||
          fieldControlFieldId ||
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        initialSection="vegetation"
        onFieldChange={(id) => {
          setMapFieldId(id);
          setFieldControlFieldId(id);
          setSoilFieldId(id);
          setWeatherHubFieldId(id);
        }}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'weatherHub') {
    return withGlobalDrawer(
      <WeatherHubScreen
        cmsRuntimeCss={cmsRuntimeCss}
        cmsPageFor={cmsPageFor}
        cmsBlockFor={cmsBlockFor}
        cmsText={cmsText}
        realFields={realFields}
        fieldWeather={fieldWeather}
        fieldHourlyWeather={fieldHourlyWeather}
        loadFieldHourlyWeather={loadFieldHourlyWeather}
        onPlanSprayWindow={(field, date, time, until) => {
          openCalendarScreen();
          openReminderModal(field);
          setReminderType('İlaçlama');
          setReminderTitle('İlaçlama hava kontrolü');
          setReminderDate(date);
          setReminderTime(time);
          setReminderNotes(`${time}–${until} aralığı saatlik hava tahmininde değerlendirilebilir görünüyor. İşlem öncesi tarladaki hava koşullarını ve kullanacağın ürünün etiketini kontrol et.`);
        }}
        weatherHubFieldId={weatherHubFieldId}
        nasaPowerState={nasaPowerState}
        era5ClimateState={era5ClimateState}
        unifiedClimateContext={unifiedClimateContext}
        sideMenuOpen={false}
        screen={screen}
        desktopMenuItems={desktopMenuItems}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
        setWeatherHubFieldId={setWeatherHubFieldId}
        loadFieldWeather={loadFieldWeather}
        weatherIcon={weatherIcon}
        openEra5Map={() => { setUnifiedMapSection('climate'); setUnifiedMapOpen(true); }}
      />
    );
  }

  if (screen === 'adminHub' && webAdmin) {
    return <AdminPageBuilder onBack={() => setScreen('home')} />;
  }

  if (screen === 'agendaHub') {
    return withGlobalDrawer(
      <AgriNewsScreen
        fields={realFields}
        selectedFieldId={
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        screen={screen}
        sideMenuOpen={false}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
      />
    );
  }

  if (screen === 'nutritionHub') {
    return withGlobalDrawer(
      <PlantNutritionScreen
        fields={realFields}
        selectedFieldId={
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        screen={screen}
        desktopMenuItems={desktopMenuItems}
        sideMenuOpen={false}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
      />
    );
  }

  if (screen === 'producerMarketHub') {
    return withGlobalDrawer(
      <ProducerMarketScreen
        fields={realFields}
        selectedFieldId={
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        screen={screen}
        desktopMenuItems={desktopMenuItems}
        sideMenuOpen={false}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
      />
    );
  }

  if (screen === 'pestGuideHub') {
    return withGlobalDrawer(
      <PestGuideScreen
        fields={realFields}
        selectedFieldId={
          favoriteFieldId ||
          String(realFields[0]?.id ?? '')
        }
        screen={screen}
        desktopMenuItems={desktopMenuItems}
        sideMenuOpen={false}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
      />
    );
  }

  const placeholder = placeholderMeta[screen];
  if (placeholder) {
    return withGlobalDrawer(
      <PlaceholderScreen
        cmsRuntimeCss={cmsRuntimeCss}
        placeholder={placeholder}
        sideMenuOpen={false}
        screen={screen}
        desktopMenuItems={desktopMenuItems}
        setScreen={setScreen}
        setSideMenuOpen={setSideMenuOpen}
      />
    );
  }

  return withGlobalDrawer(
    <>
    <HomeScreen
      cmsRuntimeCss={cmsRuntimeCss}
      fieldGateNotice={fieldGateNotice}
      realFields={realFields}
      setRealFields={setRealFields}
      favoriteFieldId={favoriteFieldId}
      satelliteByField={satelliteByField}
      loadFieldSatellite={loadFieldSatellite}
      fieldWeather={fieldWeather}
      fieldHourlyWeather={fieldHourlyWeather}
      loadFieldHourlyWeather={loadFieldHourlyWeather}
      loadFieldWeather={loadFieldWeather}
      setWeatherHubFieldId={setWeatherHubFieldId}
      openAddField={openAddField}
      openAiAnalysisScreen={openAiAnalysisScreen}
      openCalendarScreen={openCalendarScreen}
      openSoilAnalysisForField={openSoilAnalysisForField}
      openFieldDetail={openFieldDetail}
      handleDeleteField={handleDeleteField}
      setFieldControlFieldId={setFieldControlFieldId}
      setScreen={setScreen}
      setSideMenuOpen={setSideMenuOpen}
      sideMenuOpen={false}
      fieldStatusRequest={fieldStatusRequest}
    />
    <NativeLocalReminderOffer />
    <WebPushOffer />
    </>,
    false,
  );
}
