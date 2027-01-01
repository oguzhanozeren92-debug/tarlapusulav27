import { parsePhiInput, phiNote } from '../../harvest-safety/services/preHarvestInterval';
import { useRef, useState } from 'react';
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { supabase } from '../../../supabaseClient';
import { addPoints } from '../../../gamification/useGamificationStore';
import { showRewardedAdAndClaim } from '../../../monetization/adRuntime';
import { normalizeAiAccessStatus } from '../../../utils/aiAccessUtils';
import {
  deletePrivateFile,
  getPrivateFileUrl,
  uploadPrivateFile,
} from '../../../services/r2Storage';
import type {
  AiAccessStatus,
  AiFieldAnalysis,
  Field,
  FieldActivity,
  Screen,
} from '../../../types';
import type { UnifiedClimateContext } from '../../weather/hooks/useAppWeatherData';
import { linkAiDiagnosisToObservationPoint } from '../../field-observations/services/fieldObservation.service';
import { notifyFieldOperationImpact } from '../../field-operations/services/fieldOperation.service';
import { publishWeedVisualObservation } from '../../weed/services/weedIntelligence.service';

type AiObservationContext = {
  observationPointId?: string | null;
  source?: 'ndvi-follow-up' | string | null;
};

type UseFieldActivitiesOptions = {
  selectedField: Field | null;
  setSelectedField: Dispatch<SetStateAction<Field | null>>;
  realFields: Field[];
  setScreen: Dispatch<SetStateAction<Screen>>;
  unifiedClimateContext: UnifiedClimateContext | null;
};

export function useFieldActivities({
  selectedField,
  setSelectedField,
  realFields,
  setScreen,
  unifiedClimateContext,
}: UseFieldActivitiesOptions) {
  const [activities, setActivities] = useState<FieldActivity[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activityFormOpen, setActivityFormOpen] = useState(false);
  const [activityFormLoading, setActivityFormLoading] = useState(false);
  const [activityMessage, setActivityMessage] = useState('');
  const [activityType, setActivityType] = useState('Saha Kontrolü');
  const [activityDate, setActivityDate] = useState(new Date().toISOString().slice(0, 10));
  const [activityProductName, setActivityProductName] = useState('');
  const [activityPhiDays, setActivityPhiDays] = useState('');
  const [activityQuantity, setActivityQuantity] = useState('');
  const [activityUnit, setActivityUnit] = useState('');
  const [activityDoseMode, setActivityDoseMode] = useState<'per_decare' | 'total'>('per_decare');
  const [activityWaterM3, setActivityWaterM3] = useState('');
  const [activityDurationHours, setActivityDurationHours] = useState('');
  const [activityCost, setActivityCost] = useState('');
  const [activityNotes, setActivityNotes] = useState('');
  const [activityPhoto, setActivityPhoto] = useState<File | null>(null);
  const [activityPhotoPreview, setActivityPhotoPreview] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState<AiFieldAnalysis | null>(null);
  const [diagnosisSequenceNo, setDiagnosisSequenceNo] = useState(1);
  const diagnosisNeedsMoreEvidence = Boolean(aiAnalysis?.needsMoreEvidence);
  const diagnosisRequestedEvidence = String(aiAnalysis?.followUpPhoto ?? '').trim();
  const previousDiagnosisContext = useRef('');
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiAnalysisError, setAiAnalysisError] = useState('');
  const [aiAccessStatus, setAiAccessStatus] = useState<AiAccessStatus | null>(null);
  const [aiAccessLoading, setAiAccessLoading] = useState(false);
  const [aiHistorySaveStatus, setAiHistorySaveStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [aiHistorySaveMessage, setAiHistorySaveMessage] = useState('');
  const [aiHistorySavedPoints, setAiHistorySavedPoints] = useState(0);
  const aiHistorySaveLockRef = useRef(false);
  const aiObservationContextRef = useRef<AiObservationContext | null>(null);

  const clearActivityPhoto = () => {
    if (activityPhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(activityPhotoPreview);
    }
    setActivityPhoto(null);
    setActivityPhotoPreview('');
    setAiAnalysis(null);
    setAiAnalysisError('');
    setAiHistorySaveStatus('idle');
    setAiHistorySaveMessage('');
    setAiHistorySavedPoints(0);
    aiHistorySaveLockRef.current = false;
  };

  const handleActivityPhotoChange = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setActivityMessage('Lütfen bir fotoğraf dosyası seç.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setActivityMessage('Fotoğraf 12 MB’dan küçük olmalı.');
      return;
    }

    clearActivityPhoto();
    setActivityPhoto(file);
    setActivityPhotoPreview(URL.createObjectURL(file));
    setDiagnosisSequenceNo(1);
    previousDiagnosisContext.current = '';
    setAiAnalysis(null);
    setAiAnalysisError('');
    setActivityMessage('');
  };

  const compressActivityPhoto = async (file: File): Promise<Blob> => {
    const maxSide = 1600;

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Fotoğraf hazırlanamadı.');
    }

    let width = 0;
    let height = 0;

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        width = Math.max(1, Math.round(bitmap.width * scale));
        height = Math.max(1, Math.round(bitmap.height * scale));

        canvas.width = width;
        canvas.height = height;
        context.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();
      } catch (bitmapError) {
        console.warn(
          'createImageBitmap kullanılamadı; klasik Image çözümlemesine geçiliyor:',
          bitmapError,
        );
      }
    }

    if (!width || !height) {
      const objectUrl = URL.createObjectURL(file);
      try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const element = new Image();
          element.onload = () => resolve(element);
          element.onerror = () =>
            reject(new Error('Fotoğraf tarayıcı tarafından açılamadı.'));
          element.src = objectUrl;
        });

        const scale = Math.min(
          1,
          maxSide / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height),
        );
        width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
        height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));

        canvas.width = width;
        canvas.height = height;
        context.drawImage(image, 0, 0, width, height);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error('Fotoğraf JPEG formatına hazırlanamadı.')),
        'image/jpeg',
        0.82,
      );
    });
  };

  const loadAiAccessStatus = async () => {
    setAiAccessLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_ai_access_status');
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      setAiAccessStatus(normalizeAiAccessStatus(row));
    } catch (error) {
      console.error('AI kullanım hakkı yüklenemedi:', error);
    } finally {
      setAiAccessLoading(false);
    }
  };

  const openAiAnalysisScreen = (
    field?: Field | null,
    context?: AiObservationContext | null,
  ) => {
    setActivityType('Saha Kontrolü');
    setActivityDate(new Date().toISOString().slice(0, 10));
    setActivityNotes('');
    setActivityMessage('');
    clearActivityPhoto();
    setAiAnalysis(null);
    setAiAnalysisError('');

    const targetField =
      field && !field.demo
        ? field
        : selectedField && !selectedField.demo
          ? selectedField
          : realFields[0] ?? null;

    if (targetField && String(selectedField?.id ?? '') !== String(targetField.id)) {
      setSelectedField(targetField);
    }

    const observationPointId = String(context?.observationPointId ?? '').trim();
    aiObservationContextRef.current = observationPointId
      ? {
          observationPointId,
          source: context?.source ?? 'ndvi-follow-up',
        }
      : null;

    setScreen('aiAnalysis');
    void loadAiAccessStatus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAiAnalyzeActivityPhoto = async (newPhoto?: File) => {
    if (!selectedField) {
      setAiAnalysisError('Önce analiz yapılacak tarlayı seç.');
      return;
    }

    let photoForAnalysis: File | null = newPhoto ?? activityPhoto;

    // HMR / ekran geçişi sonrası File state kaybolup önizleme kalabiliyor.
    // Önizleme hâlâ okunabiliyorsa dosyayı yeniden üret.
    if (!photoForAnalysis && activityPhotoPreview) {
      try {
        const response = await fetch(activityPhotoPreview);
        if (response.ok) {
          const blob = await response.blob();
          photoForAnalysis = new File(
            [blob],
            `pusula-ai-${Date.now()}.jpg`,
            {
              type: blob.type || 'image/jpeg',
              lastModified: Date.now(),
            },
          );
        }
      } catch (previewError) {
        console.warn('AI fotoğrafı önizlemeden geri yüklenemedi:', previewError);
      }
    }

    if (!photoForAnalysis) {
      setAiAnalysisError(
        'Fotoğraf dosyası artık tarayıcıda mevcut değil. Fotoğrafı bir kez yeniden seç.',
      );
      return;
    }

    setAiAnalyzing(true);
    setAiAnalysisError('');
    // Başarılı mevcut sonucu yeni istek daha başlamadan silme.
    // Fotoğraf değiştiğinde handleActivityPhotoChange zaten sonucu temizliyor.
    setAiHistorySaveStatus('idle');
    setAiHistorySaveMessage('');
    setAiHistorySavedPoints(0);
    aiHistorySaveLockRef.current = false;

    let uploadedPath: string | null = null;
    let jobId: string | null = null;

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Oturum bulunamadı.');


      // Kullanıcı Free ise reklam ekrandayken yerel fotoğraf hazırlığını arkada bitir.
      // Böylece reklam kapanınca yalnız yükleme + AI çağrısı kalır.
      // AI sağlayıcısını reklam doğrulanmadan başlatmıyoruz; ödül sistemi suistimal edilemesin.
      setActivityMessage('Fotoğraf hazırlanıyor…');

      const preparedPhotoPromise = (async () => {
        const compressedPhoto = await compressActivityPhoto(photoForAnalysis);

        let photoRewardHash =
          `${photoForAnalysis.name}:${photoForAnalysis.size}:${photoForAnalysis.lastModified}`;

        try {
          if (globalThis.crypto?.subtle) {
            const digest = await globalThis.crypto.subtle.digest(
              'SHA-256',
              await compressedPhoto.arrayBuffer(),
            );

            photoRewardHash = Array.from(new Uint8Array(digest))
              .map((value) => value.toString(16).padStart(2, '0'))
              .join('');
          }
        } catch (hashError) {
          console.warn('AI analiz fotoğraf hash değeri üretilemedi:', hashError);
        }

        return {
          compressedPhoto,
          photoRewardHash,
        };
      })();

      const {
        compressedPhoto,
        photoRewardHash,
      } = await preparedPhotoPromise;

      // Aynı fotoğraf + aynı tarla + aynı ürün/not bağlamı daha önce başarıyla
      // analiz edildiyse modeli tekrar çağırma. Böylece aynı fotoğraf bir sefer
      // teşhis koyup bir sefer "emin değilim" demez; reklam ve AI kotası da boşa gitmez.
      try {
        const { data: cachedRows, error: cacheError } = await supabase.rpc(
          'tp_find_cached_ai_image_analysis',
          {
            p_field_id: String(selectedField.id),
            p_photo_hash: photoRewardHash,
            p_task_type: 'disease_pest_diagnosis',
            p_notes: [activityNotes.trim(), previousDiagnosisContext.current].filter(Boolean).join('\n') || null,
            p_crop: selectedField.crop || null,
          },
        );

        if (cacheError) {
          console.warn('AI fotoğraf önbelleği okunamadı; yeni analizle devam ediliyor:', cacheError);
        } else {
          const cached = Array.isArray(cachedRows) ? cachedRows[0] : cachedRows;

          if (cached?.analysis) {
            setAiAnalysis(cached.analysis as AiFieldAnalysis);
            setAiAnalysisError('');
            setActivityMessage('Bu fotoğraf daha önce analiz edilmişti · aynı doğrulanmış sonuç gösteriliyor.');

            window.setTimeout(() => {
              document
                .getElementById('tp-ai-analysis-result')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 120);

            return;
          }
        }
      } catch (cacheLookupError) {
        console.warn('AI fotoğraf önbelleği kontrol edilemedi:', cacheLookupError);
      }

      const { data: accessData, error: accessError } = await supabase.rpc('check_ai_access');
      if (accessError) throw accessError;
      const accessRow = Array.isArray(accessData) ? accessData[0] : accessData;
      if (accessRow) setAiAccessStatus(normalizeAiAccessStatus(accessRow));

      // Ücretsiz planda fotoğraf analizi reklam desteklidir.
      // Gerçek Free hesapta backend de reward credit ister.
      // TEST ÜCRETSİZ görünümünde de frontend reklam akışını gösterir.
      // Included analyses consume the free daily quota. Once exhausted, extra
      // analyses require an optional verified ad credit from the server.
      const shouldShowRewardedAd = !accessRow?.allowed;

      if (shouldShowRewardedAd) {
        const adResult = await showRewardedAdAndClaim('ai_extra_analysis');

        if (!adResult.completed) {
          throw new Error('AI analizini açmak için ödüllü reklamı tamamlamalısın.');
        }

        if (!adResult.claim?.awarded && adResult.claim?.reason === 'daily_limit') {
          throw new Error('Bugünkü reklam ödülü sınırına ulaştın.');
        }

        if (!adResult.claim?.awarded) {
          throw new Error('Reklam tamamlandı ancak ödül doğrulanamadı.');
        }

        // Gerçek Free hesapta bu claim 1 AI analiz kredisi de üretir.
        if (
          String(accessRow?.plan ?? '').toLowerCase() === 'free' &&
          !adResult.claim?.aiCreditGranted
        ) {
          throw new Error('AI analiz hakkı reklam ödülüne eklenemedi.');
        }

        const { data: retryData, error: retryError } = await supabase.rpc('check_ai_access');
        if (retryError) throw retryError;
        const retryRow = Array.isArray(retryData) ? retryData[0] : retryData;
        if (retryRow) setAiAccessStatus(normalizeAiAccessStatus(retryRow));

        // Gerçek Free hesap için backend krediyi görmeli.
        // TEST ÜCRETSİZ + gerçek Premium hesapta backend doğal olarak Premium yetkisini görür.
        if (
          String(retryRow?.plan ?? '').toLowerCase() === 'free' &&
          !retryRow?.allowed
        ) {
          throw new Error('Reklam tamamlandı ancak AI analiz hakkı henüz açılamadı.');
        }

        setActivityMessage(`Reklam tamamlandı · +${adResult.claim.awardedPoints} P · Pusula AI başlıyor…`);
      }

      const rawPath = `${user.id}/${selectedField.id}/ai/${Date.now()}-${crypto.randomUUID()}.jpg`;
      setActivityMessage('Fotoğraf güvenli alana yükleniyor…');
      uploadedPath = await uploadPrivateFile(
        'field-activity-photos',
        rawPath,
        compressedPhoto,
        'image/jpeg',
      );

      const climateContext =
        unifiedClimateContext && String(unifiedClimateContext.fieldId) === String(selectedField.id)
          ? unifiedClimateContext
          : null;

      const { data: job, error: jobError } = await supabase
        .from('ai_image_analysis_jobs')
        .insert({
          user_id: user.id,
          field_id: String(selectedField.id),
          storage_bucket: 'field-activity-photos',
          storage_path: uploadedPath,
          mime_type: 'image/jpeg',
          notes: [activityNotes.trim(), previousDiagnosisContext.current].filter(Boolean).join('\n') || null,
          crop: selectedField.crop || null,
          field_name: selectedField.name || null,
          climate_context: climateContext,
          task_type: 'disease_pest_diagnosis',
          photo_hash: photoRewardHash,
        })
        .select('id')
        .single();
      if (jobError) throw jobError;
      jobId = String(job.id);

      setActivityMessage('Pusula AI görüntüyü inceliyor… Genellikle 10–50 saniye sürer.');

      const analysisRequest = supabase.functions.invoke('analyze-field-image', {
        body: {
          jobId,
        },
      });

      const timeoutRequest = new Promise<never>((_, reject) => {
        window.setTimeout(() => {
          reject(
            new Error(
              'Pusula AI 60 saniye içinde sonuç veremedi. Analizi tekrar deneyebilirsin.',
            ),
          );
        }, 60_000);
      });

      const { data, error } = await Promise.race([
        analysisRequest,
        timeoutRequest,
      ]);

      if (error) throw error;
      if (data?.access) setAiAccessStatus(normalizeAiAccessStatus(data.access));
      if (data?.limitReached) throw new Error(data?.message ?? 'AI analiz hakkı bulunmuyor.');
      if (!data?.analysis) throw new Error(data?.userMessage ?? 'Pusula AI analiz sonucu alınamadı.');

      let result = data.analysis as AiFieldAnalysis;

      // Resmî BKU doğrulama kapısı yalnız hastalık/zararlı analizine uygulanır.
      // Weed çıktısını bu kapıdan geçirmek yapılandırılmış yabancı ot alanlarını
      // kaybettirebilir; yabancı ot tarafı zaten kimyasal reçete üretmez.
      if (result.issueType === 'disease' || result.issueType === 'pest') {
        try {
          const guardResponse = await supabase.functions.invoke('official-recommendation-guard', {
            body: { jobId },
          });

          if (!guardResponse.error && guardResponse.data?.analysis) {
            result = guardResponse.data.analysis as AiFieldAnalysis;
          } else if (guardResponse.error) {
            console.warn('Resmî doğrulama kapısı yanıt vermedi:', guardResponse.error);
          }
        } catch (guardError) {
          console.warn('Resmî doğrulama kapısı çalıştırılamadı:', guardError);
        }
      }

      // BKU kapısı erişilemese bile hastalık/zararlı analizinde güvenlik kapısı açık kalır.
      // Bu fallback ruhsat doğrulaması yapmaz; tam tersine doğrulama olmadan kimyasal öneriyi engeller.
      if (
        (result.issueType === 'disease' || result.issueType === 'pest') &&
        !result.officialVerification
      ) {
        result = {
          ...result,
          officialVerification: {
            domain: 'plant_protection',
            source: 'BKU',
            sourceName: 'Tarım ve Orman Bakanlığı · Bitki Koruma Ürünleri Veri Tabanı',
            status: 'requires_verification',
            sourceUrl: 'https://bku.tarimorman.gov.tr/Arama/Index',
            crop: selectedField.crop || null,
            issue:
              result.possibleIssue && result.possibleIssue.toLocaleLowerCase('tr-TR') !== 'belirsiz'
                ? result.possibleIssue
                : null,
            officialRecordId: null,
            verifiedAt: null,
            guardEvaluatedAt: new Date().toISOString(),
            sourceMode: 'official_web_check',
            note:
              'Pusula AI ürün, etken madde veya doz önermedi. Bitki koruma ürünü kullanılacaksa güncel ruhsat ve bitki-zararlı tavsiyesi resmî BKU kaydından doğrulanmalıdır.',
          },
        };
      }

      const analyzedAt = new Date().toISOString();

      const normalizedAnalysis: AiFieldAnalysis = {
        status: result.status ?? 'uncertain',
        issueType: result.issueType ?? 'uncertain',
        severity: result.severity ?? 'unknown',
        headline: result.headline ?? 'Analiz tamamlandı',
        possibleIssue: result.possibleIssue ?? 'Belirsiz',
        confidence: Math.max(0, Math.min(100, Number(result.confidence ?? 0))),
        observations: Array.isArray(result.observations) ? result.observations : [],
        recommendations: Array.isArray(result.recommendations) ? result.recommendations : [],
        needsMoreEvidence: Boolean(result.needsMoreEvidence),
        followUpPhoto: result.followUpPhoto ?? null,
        comparison: result.comparison ?? null,
        trend: result.trend ?? 'unknown',
        weedPresence: result.weedPresence ?? 'uncertain',
        weedCoverPercent: result.weedCoverPercent ?? null,
        cropCoverPercent: result.cropCoverPercent ?? null,
        bareSoilPercent: result.bareSoilPercent ?? null,
        weedDensity: result.weedDensity ?? 'unknown',
        weedDistribution: result.weedDistribution ?? 'unknown',
        weedCandidate: result.weedCandidate ?? null,
        weedEvidence: Array.isArray(result.weedEvidence) ? result.weedEvidence : [],
        disclaimer: result.disclaimer ?? 'Bu sonuç fotoğraf ve tarla bağlamına dayalı ön değerlendirmedir.',
        officialVerification: result.officialVerification ?? null,
        source: 'gemini_image_analysis',
        provider: typeof data?.provider === 'string' ? data.provider : 'google',
        model: typeof data?.modelUsed === 'string' ? data.modelUsed : null,
        analyzedAt,
      };

      setAiAnalysis(normalizedAnalysis);
      setActivityMessage('Analiz tamamlandı.');

      // Puanı sunucu, tamamlanan analiz kaydını görerek verir; aynı fotoğraf bir kez sayılır.
      void addPoints('PEST_ANALYSIS', {
        metadata: { fieldId: String(selectedField.id), photoHash: photoRewardHash },
        toastTitle: 'Fotoğraf incelemesi',
      }).catch((pointsError) => {
        console.warn('Fotoğraf inceleme puanı eklenemedi:', pointsError);
      });

      window.setTimeout(() => {
        document
          .getElementById('tp-ai-analysis-result')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);

      const observationPointId = String(
        aiObservationContextRef.current?.observationPointId ?? '',
      ).trim();
      if (observationPointId) {
        try {
          await linkAiDiagnosisToObservationPoint({
            pointId: observationPointId,
            fieldId: String(selectedField.id),
            analysis: normalizedAnalysis as unknown as Record<string, unknown>,
          });
        } catch (linkError) {
          console.warn(
            'AI ön değerlendirmesi analiz sonrası takip noktasına bağlanamadı:',
            linkError,
          );
        }
      }

      void loadAiAccessStatus();
    } catch (error) {
      console.error('Pusula AI görsel teşhis hatası:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Fotoğraf Pusula AI ile analiz edilemedi.';
      setAiAnalysisError(message);
      setActivityMessage(message);
      if (uploadedPath && !jobId) {
        await deletePrivateFile(
          'field-activity-photos',
          uploadedPath,
          'field-activity-photos',
        ).catch(() => undefined);
      }
    } finally {
      setAiAnalyzing(false);
    }
  };

  const resetActivityForm = (type = 'Saha Kontrolü') => {
    setActivityType(type);
    setActivityDate(new Date().toISOString().slice(0, 10));
    setActivityProductName('');
    setActivityPhiDays('');
    setActivityQuantity('');
    setActivityUnit('');
    setActivityDoseMode(type === 'Gübreleme' || type === 'İlaçlama' ? 'per_decare' : 'total');
    setActivityWaterM3('');
    setActivityDurationHours('');
    setActivityCost('');
    setActivityNotes('');
    clearActivityPhoto();
    setAiAnalysis(null);
    setAiAnalysisError('');
    setActivityMessage('');
  };

  const loadFieldActivities = async (field: Field) => {
    if (field.demo) {
      setActivities([]);
      return;
    }

    setActivitiesLoading(true);
    setActivityMessage('');
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        setActivities([]);
        return;
      }

      const { data, error } = await supabase
        .from('activities')
        .select('id, activity_type, title, activity_date, product_name, quantity, unit, cost, notes, photo_path, ai_analysis')
        .eq('field_id', String(field.id))
        .eq('user_id', user.id)
        .order('activity_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;

      const mappedActivities = await Promise.all(
        (data ?? []).map(async (item) => {
          let photoUrl: string | null = null;
          if (item.photo_path) {
            photoUrl = await getPrivateFileUrl(
              'field-activity-photos',
              item.photo_path,
              'field-activity-photos',
            );
          }

          return {
            id: String(item.id),
            type: item.activity_type ?? 'Diğer',
            title: item.title ?? item.activity_type ?? 'Tarla işlemi',
            activityDate: item.activity_date,
            productName: item.product_name ?? null,
            quantity: item.quantity == null ? null : Number(item.quantity),
            unit: item.unit ?? null,
            cost: item.cost == null ? null : Number(item.cost),
            notes: item.notes ?? null,
            photoPath: item.photo_path ?? null,
            photoUrl,
            aiAnalysis: item.ai_analysis ? (item.ai_analysis as AiFieldAnalysis) : null,
          } satisfies FieldActivity;
        }),
      );
      setActivities(mappedActivities);
    } catch (error) {
      console.error('Tarla işlemleri yüklenemedi:', error);
      setActivityMessage(error instanceof Error ? error.message : 'Tarla işlemleri yüklenemedi.');
    } finally {
      setActivitiesLoading(false);
    }
  };

  const openActivityForm = (type: string) => {
    if (!selectedField || selectedField.demo) {
      alert('Örnek tarlaya gerçek işlem kaydı eklenmez.');
      return;
    }
    resetActivityForm(type);
    setActivityFormOpen(true);
    setTimeout(() => {
      document.querySelector('.tp-activity-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleAddActivity = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!selectedField || selectedField.demo) return;

    const quantityValue = activityQuantity.trim() ? Number(activityQuantity.replace(',', '.')) : null;
    const costValue = activityCost.trim() ? Number(activityCost.replace(',', '.')) : null;
    const waterM3Value = activityWaterM3.trim() ? Number(activityWaterM3.replace(',', '.')) : null;
    const durationHoursValue = activityDurationHours.trim()
      ? Number(activityDurationHours.replace(',', '.'))
      : null;
    const isDoseActivity = activityType === 'Gübreleme' || activityType === 'İlaçlama';

    const calculatedTotalQuantity =
      isDoseActivity && quantityValue !== null && activityDoseMode === 'per_decare' && selectedField.area > 0
        ? quantityValue * selectedField.area
        : quantityValue;
    const calculatedPerDecare =
      isDoseActivity && quantityValue !== null && activityDoseMode === 'total' && selectedField.area > 0
        ? quantityValue / selectedField.area
        : quantityValue;

    if (quantityValue !== null && (!Number.isFinite(quantityValue) || quantityValue < 0)) {
      setActivityMessage('Miktar geçerli bir sayı olmalı.');
      return;
    }
    if (costValue !== null && (!Number.isFinite(costValue) || costValue < 0)) {
      setActivityMessage('Maliyet geçerli bir sayı olmalı.');
      return;
    }
    if (waterM3Value !== null && (!Number.isFinite(waterM3Value) || waterM3Value < 0)) {
      setActivityMessage('Sulama suyu miktarı geçerli bir sayı olmalı.');
      return;
    }
    if (durationHoursValue !== null && (!Number.isFinite(durationHoursValue) || durationHoursValue < 0)) {
      setActivityMessage('Sulama süresi geçerli bir sayı olmalı.');
      return;
    }

    setActivityFormLoading(true);
    setActivityMessage('');
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Oturum bulunamadı.');

      let uploadedPhotoPath: string | null = null;
      if (activityPhoto) {
        setActivityMessage('Fotoğraf hazırlanıyor...');
        const compressedPhoto = await compressActivityPhoto(activityPhoto);
        const rawPath = `${user.id}/${selectedField.id}/${Date.now()}-${crypto.randomUUID()}.jpg`;
        uploadedPhotoPath = await uploadPrivateFile(
          'field-activity-photos',
          rawPath,
          compressedPhoto,
          'image/jpeg',
        );
        setActivityMessage('');
      }

      const automaticDetails: string[] = [];
      if (isDoseActivity && quantityValue !== null) {
        if (activityDoseMode === 'per_decare') {
          automaticDetails.push(`Dekara uygulama: ${quantityValue} ${activityUnit || ''}/da`);
          automaticDetails.push(`Toplam kullanılan: ${calculatedTotalQuantity} ${activityUnit || ''}`);
        } else {
          automaticDetails.push(`Toplam kullanılan: ${quantityValue} ${activityUnit || ''}`);
          automaticDetails.push(
            `Dekara uygulama: ${calculatedPerDecare !== null ? calculatedPerDecare.toFixed(2) : '0.00'} ${activityUnit || ''}/da`,
          );
        }
      }
      if (activityType === 'Sulama') {
        if (waterM3Value !== null) {
          automaticDetails.push(`Toplam sulama suyu: ${waterM3Value} m³`);
          if (selectedField.area > 0) {
            automaticDetails.push(`Dekara sulama suyu: ${(waterM3Value / selectedField.area).toFixed(2)} m³/da`);
          }
        }
        if (durationHoursValue !== null) automaticDetails.push(`Sulama süresi: ${durationHoursValue} saat`);
      }

      if (activityType === 'İlaçlama') {
        const phi = parsePhiInput(activityPhiDays);
        if (phi === 'invalid') {
          setActivityMessage('Hasat öncesi bekleme süresini 0–365 gün arasında tam sayı olarak gir.');
          return;
        }
        if (phi !== null) automaticDetails.push(phiNote(phi).replace(/\.$/, ''));
      }
      const combinedNotes = [...automaticDetails, activityNotes.trim()].filter(Boolean).join(' • ');
      const { error } = await supabase.from('activities').insert({
        user_id: user.id,
        field_id: String(selectedField.id),
        field_section_id: null,
        activity_type: activityType,
        title: activityType,
        activity_date: activityDate,
        product_name: activityProductName.trim() || null,
        quantity: isDoseActivity ? calculatedTotalQuantity : quantityValue,
        unit: activityType === 'Sulama' && waterM3Value !== null ? 'm³' : activityUnit.trim() || null,
        cost: costValue,
        notes: combinedNotes || null,
        photo_path: uploadedPhotoPath,
        ai_analysis: aiAnalysis,
        ai_analyzed_at: aiAnalysis ? new Date().toISOString() : null,
      });

      if (error) {
        if (uploadedPhotoPath) {
          await deletePrivateFile(
            'field-activity-photos',
            uploadedPhotoPath,
            'field-activity-photos',
          ).catch(() => undefined);
        }
        throw error;
      }

      notifyFieldOperationImpact({
        fieldId: String(selectedField.id),
        type: activityType,
        mutation: 'saved',
        source: 'field-detail-activity-form',
        operation: {
          fieldId: String(selectedField.id),
          type: activityType,
          date: activityDate,
          productName: activityProductName.trim() || null,
          quantity: isDoseActivity ? calculatedTotalQuantity : quantityValue,
          unit: activityType === 'Sulama' && waterM3Value !== null ? 'm³' : activityUnit.trim() || null,
          cost: costValue,
          notes: combinedNotes || null,
        },
      });

      resetActivityForm();
      setActivityFormOpen(false);
      await loadFieldActivities(selectedField);
    } catch (error) {
      console.error('Tarla işlemi kaydedilemedi:', error);
      setActivityMessage(error instanceof Error ? error.message : 'Tarla işlemi kaydedilemedi.');
    } finally {
      setActivityFormLoading(false);
    }
  };

  const handleSaveAiAnalysisToHistory = async () => {
    if (aiHistorySaveLockRef.current || aiHistorySaveStatus === 'success') return;

    if (!selectedField || selectedField.demo) {
      setAiHistorySaveStatus('error');
      setAiHistorySaveMessage('Bu tarla için geçmiş kaydı oluşturulamıyor.');
      return;
    }

    if (!aiAnalysis) {
      setAiHistorySaveStatus('error');
      setAiHistorySaveMessage('Önce Pusula AI analizini tamamla.');
      return;
    }

    aiHistorySaveLockRef.current = true;
    setAiHistorySaveStatus('saving');
    setAiHistorySaveMessage('Tarla geçmişine kaydediliyor...');
    setAiHistorySavedPoints(0);

    let uploadedPhotoPath: string | null = null;

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Oturum bulunamadı.');

      // AI analizi zaten kendi görselini saklıyor. Tarla geçmişinde de fotoğraf
      // görünmesi için ayrı bir kopya yüklemeyi deneriz; kopya yüklenemezse
      // analiz kaydı yine de kaybolmaz.
      if (activityPhoto) {
        try {
          const compressedPhoto = await compressActivityPhoto(activityPhoto);
          const rawPath = `${user.id}/${selectedField.id}/history/${Date.now()}-${crypto.randomUUID()}.jpg`;
          uploadedPhotoPath = await uploadPrivateFile(
            'field-activity-photos',
            rawPath,
            compressedPhoto,
            'image/jpeg',
          );
        } catch (photoError) {
          console.warn('Tarla geçmişi için fotoğraf kopyalanamadı; analiz kaydı fotoğrafsız devam ediyor:', photoError);
          uploadedPhotoPath = null;
        }
      }

      const historyNotes = [
        activityNotes.trim(),
        `Pusula AI: ${aiAnalysis.headline}`,
        aiAnalysis.possibleIssue && aiAnalysis.possibleIssue !== 'Belirsiz'
          ? `Olası durum: ${aiAnalysis.possibleIssue}`
          : '',
      ]
        .filter(Boolean)
        .join(' • ');

      const { data: savedActivity, error: saveError } = await supabase
        .from('activities')
        .insert({
          user_id: user.id,
          field_id: String(selectedField.id),
          field_section_id: null,
          activity_type: 'Saha Kontrolü',
          title: 'Pusula AI Görsel Ön Değerlendirme',
          activity_date: new Date().toISOString().slice(0, 10),
          product_name: selectedField.crop || null,
          quantity: null,
          unit: null,
          cost: null,
          notes: historyNotes || null,
          photo_path: uploadedPhotoPath,
          ai_analysis: aiAnalysis,
          ai_analyzed_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (saveError) {
        if (uploadedPhotoPath) {
          await deletePrivateFile(
            'field-activity-photos',
            uploadedPhotoPath,
            'field-activity-photos',
          ).catch(() => undefined);
        }
        throw saveError;
      }

      notifyFieldOperationImpact({
        fieldId: String(selectedField.id),
        type: 'Saha Kontrolü',
        mutation: 'saved',
        source: 'pusula-ai-history',
        operation: {
          id: String(savedActivity.id),
          fieldId: String(selectedField.id),
          type: 'Saha Kontrolü',
          title: 'Pusula AI Görsel Ön Değerlendirme',
          date: new Date().toISOString().slice(0, 10),
          productName: selectedField.crop || null,
          notes: historyNotes || null,
        },
      });

      const savedActivityId = String(savedActivity.id);
      let awardedPoints = 0;
      let pointWarning = '';

      const observationPointId = String(
        aiObservationContextRef.current?.observationPointId ?? '',
      ).trim();

      try {
        await publishWeedVisualObservation({
          fieldId: String(selectedField.id),
          analysis: aiAnalysis,
          activityId: savedActivityId,
          observationPointId: observationPointId || null,
        });
      } catch (weedError) {
        // Ana saha kaydı kaybolmaz; weed omurgası best-effort güncellenir.
        console.warn('Yabancı ot gözlemi ortak tarla omurgasına yazılamadı:', weedError);
        pointWarning = ' Yabancı ot karar bağlantısı şu anda güncellenemedi.';
      }

      if (observationPointId) {
        try {
          await linkAiDiagnosisToObservationPoint({
            pointId: observationPointId,
            fieldId: String(selectedField.id),
            analysis: aiAnalysis as unknown as Record<string, unknown>,
            activityId: savedActivityId,
          });
        } catch (linkError) {
          console.warn(
            'AI ön değerlendirmesi NDVI takip noktasına bağlanamadı:',
            linkError,
          );
          pointWarning = ' Takip noktası bağlantısı şu anda güncellenemedi.';
        }
      }

      try {
        const reward = await addPoints('FIELD_OBSERVATION_PHOTO', {
          dedupeKey: `field-history:${savedActivityId}`,
          metadata: {
            source: 'pusula_ai_history',
            fieldId: String(selectedField.id),
            activityId: savedActivityId,
            crop: selectedField.crop ?? null,
          },
          toastTitle: 'Tarla geçmişi kaydı',
        });

        if (reward.awarded && reward.awardedPoints > 0) {
          awardedPoints = reward.awardedPoints;
        }
      } catch (pointError) {
        console.warn('Tarla geçmişi kaydedildi fakat puan eklenemedi:', pointError);
        pointWarning = ' Kayıt tamamlandı; puan şu anda eklenemedi.';
      }

      setAiHistorySavedPoints(awardedPoints);
      setAiHistorySaveStatus('success');
      setAiHistorySaveMessage(
        awardedPoints > 0
          ? `Kayıt başarılı. Değerlendirme tarla geçmişine eklendi ve +${awardedPoints} Puan kazandın.`
          : `Kayıt başarılı. Değerlendirme tarla geçmişine eklendi.${pointWarning}`,
      );

      await loadFieldActivities(selectedField);
    } catch (error) {
      console.error('Pusula AI tarla geçmişi kaydı başarısız:', error);
      setAiHistorySaveStatus('error');

      const saveErrorMessage =
        error instanceof Error
          ? error.message
          : typeof error === 'object' &&
              error !== null &&
              'message' in error
            ? String((error as { message?: unknown }).message ?? '')
            : '';

      setAiHistorySaveMessage(
        saveErrorMessage
          ? `Kaydedilemedi: ${saveErrorMessage}`
          : 'Tarla geçmişine kaydedilemedi. Lütfen tekrar dene.',
      );
      aiHistorySaveLockRef.current = false;
    }
  };

  const handleDeleteActivity = async (id: string) => {
    if (!selectedField || selectedField.demo) return;
    if (!window.confirm('Bu işlem kaydını silmek istiyor musun?')) return;

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Oturum bulunamadı.');

      const activityToDelete = activities.find((item) => item.id === id);
      const { error } = await supabase
        .from('activities')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);
      if (error) throw error;

      if (activityToDelete) {
        notifyFieldOperationImpact({
          fieldId: String(selectedField.id),
          type: String(activityToDelete.type ?? 'Diğer'),
          mutation: 'deleted',
          source: 'field-detail-activity-delete',
          operation: {
            id: activityToDelete.id,
            fieldId: String(selectedField.id),
            type: activityToDelete.type,
            date: activityToDelete.activityDate,
            cost: activityToDelete.cost,
          },
        });
      }

      if (activityToDelete?.photoPath) {
        await deletePrivateFile(
          'field-activity-photos',
          activityToDelete.photoPath,
          'field-activity-photos',
        );
      }
      await loadFieldActivities(selectedField);
    } catch (error) {
      setActivityMessage(error instanceof Error ? error.message : 'İşlem kaydı silinemedi.');
    }
  };

  const handleDiagnosisFollowUpPhoto = async (file?: File) => {
    if (!file || !file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) {
      setAiAnalysisError('Lütfen 12 MB altında geçerli bir takip fotoğrafı seç.');
      return;
    }
    const earlier = aiAnalysis;
    handleActivityPhotoChange(file);
    setDiagnosisSequenceNo((sequence) => Math.max(1, sequence) + 1);
    previousDiagnosisContext.current = earlier
      ? `Önceki fotoğrafın teşhisi: ${earlier.headline}; olası durum: ${earlier.possibleIssue}; belirtiler: ${earlier.observations.join('; ')}. Yeni fotoğrafla karşılaştır, emin olmadığın noktaları belirt.`
      : '';
    await handleAiAnalyzeActivityPhoto(file);
  };

  return {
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
    setActivityProductName,
    activityPhiDays,
    setActivityPhiDays,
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
    loadAiAccessStatus,
    openAiAnalysisScreen,
    handleAiAnalyzeActivityPhoto,
    handleDiagnosisFollowUpPhoto,
    resetActivityForm,
    loadFieldActivities,
    openActivityForm,
    handleAddActivity,
    handleSaveAiAnalysisToHistory,
    handleDeleteActivity,
  };
}
