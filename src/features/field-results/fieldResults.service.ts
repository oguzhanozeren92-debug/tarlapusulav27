// Sonuçları arka planda toplar. Kota için tarla başına 12 saat (çiçekte 3 saat) cihazda saklanır.
import type { Field } from '../../types';
import { isChillRelevantCrop, loadOrchardChillSnapshot } from '../orchard-chill/services/orchardChill.service';
import { loadOrchardIntelligenceSnapshot } from '../orchard/services/orchardIntelligence.service';
import { isOrchardTreePilotCrop } from '../orchard/services/orchardTree.service';
import { buildFruitLoadRadarSnapshot } from '../orchard-fruit-load/services/fruitLoadRadar.service';
import { formatPollinationHour, loadPollinationWindow, resolvePollinationMode } from '../orchard-pollination/services/pollinationWindow.service';
import { buildHarvestReadiness, nextHarvestWindow } from '../orchard-harvest-readiness/services/harvestReadiness.service';
import { buildOrchardQualitySummary } from '../orchard-quality/services/orchardQualitySummary.service';
import { listOrchardTrackingZones, ORCHARD_TRACKING_ZONES_CHANGED_EVENT } from '../orchard-tracking-zones/services/orchardTrackingZone.service';
import { loadFieldYieldHarvestQualitySnapshot } from '../yield-quality/services/fieldYieldHarvestQuality.service';
import { clearFieldFacts, FIELD_FACTS_CHANGED, readFieldFacts, writeFieldFacts } from './fieldFactsStore';
import { annualKindOf } from './annualCrops';
import { collectAnnualFacts } from './annualFacts.service';
import { evaluateCropRisk, riskCropOf, type CropRisk } from '../disease-risk/cropRisk';
import { bloomRange } from '../frost-burn-plan/frostInsight';
import { loadFrostInsight } from '../frost-burn-plan/frostInsight.service';
import { isoDay, loadPestWeather } from '../pest-calendar/services/pestWeather.service';
import type { FieldFacts } from './fieldResults';

export type FieldFactsRef = {
  fieldId: string | null; crop: string | null; latitude: number | null; longitude: number | null;
  city?: string | null; irrigation?: 'irrigated' | 'rainfed' | 'partial' | null;
};

/** Çiçek ve stres gözlemi bu kadar günden eskiyse bugünün durumu sayılmaz. */
const FRESH_DAYS = 30;
const DORMANT = /dorman|kış dinlen|post.?harvest|hasat sonrası|yaprak dökümü|leaf.?fall/i;

const inflight = new Map<string, Promise<FieldFacts | null>>();
const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

/** Tanınan bahçe ve tarla ürünlerinde çalışır; diğerlerinde istek atmaz. */
export function hasFieldResults(crop: string | null | undefined) {
  return Boolean(crop && (annualKindOf(crop) || isChillRelevantCrop(crop) || riskCropOf(crop) || nextHarvestWindow(crop, new Date())));
}

/** Hava cihazdan (Open-Meteo) gelir; çiçek tahmini bademde, kayısıda ve kirazda şubat–mayısta sorulur. */
async function loadCropRisk(ref: FieldFactsRef & { fieldId: string; crop: string }): Promise<CropRisk | null> {
  const crop = riskCropOf(ref.crop);
  const { latitude, longitude } = ref;
  if (!crop || latitude === null || longitude === null) return null;
  const now = new Date();
  const month = now.getMonth() + 1;
  const [weather, insight] = await Promise.all([
    loadPestWeather(latitude, longitude, new Date(now.getFullYear(), 0, 1), now),
    month >= 2 && month <= 5 && ['almond', 'apricot', 'cherry'].includes(crop) ? loadFrostInsight(ref.fieldId, ref.crop, latitude, longitude).catch(() => null) : null,
  ]);
  if (weather.past.length + weather.forecast.length < 7) return null;
  return evaluateCropRisk(crop, [...weather.past, ...weather.forecast], isoDay(now), bloomRange(insight?.bloom));
}

async function collect(ref: FieldFactsRef & { fieldId: string; crop: string }): Promise<FieldFacts | null> {
  if (annualKindOf(ref.crop)) {
    const annual = await collectAnnualFacts(ref);
    return annual ? { annual, chill: null, trees: null, pollination: null, harvest: null, quality: null, zoneCount: null } : null;
  }
  const field = { id: ref.fieldId, crop: ref.crop, cropCycle: 'perennial', latitude: ref.latitude, longitude: ref.longitude } as unknown as Field;
  const pilot = isOrchardTreePilotCrop(ref.crop);
  const [chillR, treesR, yieldR, zonesR, riskR] = await Promise.allSettled([
    isChillRelevantCrop(ref.crop) ? loadOrchardChillSnapshot(ref.fieldId) : Promise.resolve(null),
    pilot ? loadOrchardIntelligenceSnapshot(ref.fieldId, ref.crop) : Promise.resolve(null),
    loadFieldYieldHarvestQualitySnapshot(field),
    listOrchardTrackingZones(ref.fieldId),
    loadCropRisk(ref),
  ]);
  if ([chillR, treesR, yieldR, zonesR, riskR].every((r) => r.status === 'rejected')) return null;

  const chill = ok(chillR), orchard = ok(treesR), live = ok(yieldR), zones = ok(zonesR);
  const since = Date.now() - FRESH_DAYS * 86_400_000;
  const recent = (orchard?.latestObservations ?? []).filter((o) => new Date(o.observedAt).getTime() >= since);
  const fruit = orchard ? buildFruitLoadRadarSnapshot({ ...orchard, latestObservations: recent }) : null;
  const flowering = recent.filter((o) => o.stage === 'flowering' || (o.stage === 'unknown' && ['medium', 'high', 'very_high'].includes(o.flowerIntensity))).length;

  const mode = resolvePollinationMode(ref.crop);
  const poll = flowering > 0 && mode !== 'unsupported' && ref.latitude !== null && ref.longitude !== null
    ? await loadPollinationWindow({ fieldId: ref.fieldId, crop: ref.crop, latitude: ref.latitude, longitude: ref.longitude, floweringTreeCount: flowering }).catch(() => null)
    : null;
  const window = poll?.today?.bestWindow ?? null;

  const newest = [...recent].sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0] ?? null;
  const harvest = live ? buildHarvestReadiness({
    fieldId: ref.fieldId, crop: ref.crop,
    actualHarvestDate: live.snapshot.harvest.actualDate,
    expectedHarvestDate: live.snapshot.ensemble?.harvestTiming?.date ?? live.snapshot.harvest.expectedDate,
    daysToExpectedHarvest: live.snapshot.harvest.daysToExpectedHarvest,
    phenologyStage: live.snapshot.harvest.stage, orchardStage: newest?.stage ?? null,
    fruitLoad: newest?.fruitLoad ?? null, yieldDataQuality: live.snapshot.dataQuality,
  }) : null;
  const hours = chill?.localMetrics?.classicHours ?? null;

  return {
    chill: chill && hours !== null && (chill.coveragePct ?? 0) >= 80 ? { hours, required: chill.officialReference?.officialRequirementHours ?? null } : null,
    trees: orchard ? {
      count: orchard.treeCount, flowering,
      waterStress: recent.filter((o) => o.waterStatus === 'stress').length,
      stress: recent.filter((o) => o.stressLevel === 'medium' || o.stressLevel === 'high').length,
      fruitLevel: fruit?.status === 'ready' && fruit.level !== 'unknown' ? fruit.level : null,
      fruitMean: fruit?.status === 'ready' ? fruit.measuredFruitCountMean : null,
    } : null,
    pollination: poll && mode !== 'unsupported' ? {
      mode, today: poll.today?.bestStatus ?? null,
      from: window ? formatPollinationHour(window.from, poll.timezone) : null, to: window ? formatPollinationHour(window.to, poll.timezone) : null,
      limiting: poll.today?.limitingFactor ?? null,
    } : null,
    harvest: harvest ? {
      status: harvest.status, days: harvest.daysToExpectedHarvest, label: harvest.expectedWindowLabel ?? null,
      dormant: harvest.status !== 'harvested' && DORMANT.test(`${harvest.phenologyStage ?? ''} ${harvest.orchardStage ?? ''}`),
    } : null,
    quality: live ? buildOrchardQualitySummary(live).metrics.map((m) => ({ label: m.label, value: m.value })) : null,
    zoneCount: zones ? zones.length : null,
    cropRisk: ok(riskR),
  };
}

export function loadFieldFacts(ref: FieldFactsRef): Promise<FieldFacts | null> {
  const fieldId = String(ref.fieldId ?? '').trim();
  const crop = String(ref.crop ?? '').trim();
  if (!fieldId || !hasFieldResults(crop)) return Promise.resolve(null);
  const cached = readFieldFacts(fieldId, crop);
  if (cached) return Promise.resolve(cached);
  const running = inflight.get(fieldId);
  if (running) return running;
  const job = collect({ ...ref, fieldId, crop })
    .then((facts) => { if (facts) writeFieldFacts(fieldId, crop, facts); return facts; })
    .catch(() => null)
    .finally(() => inflight.delete(fieldId));
  inflight.set(fieldId, job);
  return job;
}

// Sonucu etkileyen bir kayıt değişince saklanan sonuç silinir (hangi ekrandan yapılırsa yapılsın).
const RELEVANT = new Set(['yield_context', 'harvest_history', 'season', 'field_profile']);
if (typeof window !== 'undefined') {
  const stale = (event: Event) => {
    const detail = (event as CustomEvent<{ fieldId?: unknown; changedFields?: unknown; operationType?: unknown }>).detail ?? {};
    const fieldId = String(detail.fieldId ?? '');
    if (!fieldId) return;
    if (event.type === 'tp:field-operation-changed' && String(detail.operationType ?? '').toLocaleLowerCase('tr-TR') !== 'hasat') return;
    const changed = Array.isArray(detail.changedFields) ? detail.changedFields.map(String) : [];
    if (changed.length && !changed.some((name) => RELEVANT.has(name))) return;
    clearFieldFacts(fieldId);
  };
  ['tp:field-context-updated', 'tp:field-operation-changed', ORCHARD_TRACKING_ZONES_CHANGED_EVENT].forEach((name) => window.addEventListener(name, stale));
}

/** Saklanan sonuç silinince haber verir; dinleyen ekran yeniden yükler. */
export function watchFieldFacts(fieldId: string, onStale: () => void) {
  const listen = (event: Event) => {
    if (String((event as CustomEvent<{ fieldId?: unknown }>).detail?.fieldId ?? '') === fieldId) onStale();
  };
  window.addEventListener(FIELD_FACTS_CHANGED, listen);
  return () => window.removeEventListener(FIELD_FACTS_CHANGED, listen);
}
