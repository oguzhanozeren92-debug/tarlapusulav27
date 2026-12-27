/**
 * Pusula "Bugün" özetinin veri toplayıcısı.
 * - Hava: Open-Meteo (Supabase kotası harcamaz), 14 gün geçmiş + 7 gün tahmin.
 * - Yangın: firms_hotspots tablosundan tek hafif sorgu.
 * - Karar motoru: ana sayfanın yayınladığı son kararlar (localStorage).
 * - Sonuç tarla + gün başına önbellekte; yapay zekâ ifadesi günde en fazla 1 kez.
 */
import { supabase } from '../../../supabaseClient';
import { fetchNearbyFires } from '../../space-layers/services/spaceLayers.service';
import {
  briefToInsight, buildTodayBrief, isoDay,
  type DecisionLike, type ForecastDay, type TodayBrief,
} from './pusulaTodayBrief';
import { buildNitrogenBrief } from '../../fertilizer-decision/nitrogenBrief';
import { readAlmondYield, readOrganicMatter, readPistachioYield, readWalnutYield } from '../../fertilizer-decision/nitrogenYieldStore';
import { fieldFactsSignature } from '../../field-results/fieldFactsStore';
import { loadFieldFacts } from '../../field-results/fieldResults.service';
import type { PusulaInsight } from '../../../assets/pusula/PusulaGuide';

const DECISIONS_PREFIX = 'tp_pusula_decisions_v1:';
const BRIEF_PREFIX = 'tp_pusula_today_v1:';
const DECISION_TTL = 12 * 3_600_000;
const BRIEF_TTL = 3 * 3_600_000;

type FieldRef = {
  fieldId: string | null;
  fieldName: string | null;
  crop: string | null;
  latitude: number | null;
  longitude: number | null;
  plantingYear: number | null;
  bearing: boolean | null;
  city: string | null;
  irrigation: 'irrigated' | 'rainfed' | 'partial' | null;
};

const keyOf = (ref: FieldRef) => String(ref.fieldId || ref.fieldName || '').trim();

/** Ana sayfa karar motoru çıktısını diğer ekranlardaki Pusula için yayınlar. */
export function publishPusulaDecisions(fieldKey: string, events: DecisionLike[]) {
  const key = String(fieldKey ?? '').trim();
  if (!key) return;
  try {
    const compact = events.slice(0, 12).map((e) => ({
      id: e.id, priority: e.priority, severity: e.severity, title: e.title,
      detail: String(e.detail ?? '').slice(0, 400), label: e.label, kind: e.kind, channels: e.channels,
    }));
    window.localStorage.setItem(DECISIONS_PREFIX + key, JSON.stringify({ at: Date.now(), events: compact }));
  } catch { /* depolama kapalı */ }
}

function readDecisions(fieldKey: string): DecisionLike[] {
  try {
    const raw = window.localStorage.getItem(DECISIONS_PREFIX + fieldKey);
    const parsed = raw ? JSON.parse(raw) as { at: number; events: DecisionLike[] } : null;
    if (parsed && Date.now() - parsed.at < DECISION_TTL && Array.isArray(parsed.events)) return parsed.events;
  } catch { /* yok */ }
  return [];
}

async function loadDays(lat: number, lng: number): Promise<ForecastDay[]> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lng.toFixed(4),
    daily: 'temperature_2m_min,temperature_2m_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max',
    past_days: '14', forecast_days: '8', timezone: 'auto', wind_speed_unit: 'kmh',
  });
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Hava ${res.status}`);
    const j = await res.json();
    const d = j?.daily ?? {};
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return (d.time ?? []).map((date: string, i: number) => ({
      date,
      tmin: n(d.temperature_2m_min?.[i]),
      tmax: n(d.temperature_2m_max?.[i]),
      rain: n(d.precipitation_sum?.[i]),
      windMax: n(d.wind_speed_10m_max?.[i]),
      gustMax: n(d.wind_gusts_10m_max?.[i]),
    }));
  } finally {
    window.clearTimeout(timer);
  }
}

const nitrogenOf = (ref: FieldRef) => buildNitrogenBrief({
  crop: ref.crop ?? '', today: new Date(), lat: ref.latitude, lon: ref.longitude,
  plantingYear: ref.plantingYear, bearing: ref.bearing,
  almondYield: readAlmondYield(ref.fieldId), walnutYield: readWalnutYield(ref.fieldId),
  city: ref.city, irrigation: ref.irrigation,
  organicMatter: readOrganicMatter(ref.fieldId), pistachioYield: readPistachioYield(ref.fieldId),
});

type Phrased = { headline?: string; actions?: string[] } | null;
/** Azot miktarı ve bahçe sonuçları yapay zekâya gönderilmez; rakamlar kural metninden aynen gelir. */
const isFixed = (item: { source: string }) => item.source === 'nitrogen' || item.source === 'field-result';
const aiItems = (brief: TodayBrief) => brief.items.filter((i) => !isFixed(i));
const aiSig = (brief: TodayBrief) => aiItems(brief).map((i) => i.id).join('|');
function toInsight(brief: TodayBrief, phrased: Phrased): PusulaInsight {
  if (!phrased) return briefToInsight(brief, null);
  const queue = [...(phrased.actions ?? [])];
  return briefToInsight(brief, {
    headline: brief.items[0] && isFixed(brief.items[0]) ? undefined : phrased.headline,
    actions: brief.items.map((i) => (isFixed(i) ? '' : queue.shift() ?? '')),
  });
}

/** Yapay zekâ yalnız verilen maddeleri doğal dile çevirir; hata olursa kural metni kalır. */
async function phraseWithAi(brief: TodayBrief): Promise<Phrased> {
  const visible = aiItems(brief);
  if (!visible.length) return null;
  try {
    const call = supabase.functions.invoke('pusula-ai', {
      body: {
        mode: 'today-brief',
        crop: brief.crop,
        field_name: brief.fieldName,
        date: brief.date,
        items: visible.map((i) => ({ title: i.title, action: i.action, when: i.when ?? null, tone: i.tone })),
      },
    });
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 15000));
    const result: any = await Promise.race([call, timeout]);
    if (!result || result.error) return null;
    const data = result.data;
    const actions = Array.isArray(data?.actions) ? data.actions.map((a: unknown) => String(a ?? '').trim()) : [];
    if (actions.length !== visible.length || actions.some((a: string) => a.length < 8)) return null;
    return { headline: String(data?.headline ?? '').trim() || undefined, actions };
  } catch {
    return null;
  }
}

type Cached = {
  at: number; date: string; insight: PusulaInsight; brief: TodayBrief;
  days: ForecastDay[]; fires: Array<{ distanceKm: number; direction?: string | null; acquiredAt: string }>;
  decisionSig: string; aiCalls: number; nitrogenSig?: string; factsSig?: string; phrased?: Phrased;
};

const decisionSig = (events: DecisionLike[]) =>
  events.map((e) => `${e.id}:${e.severity}`).sort().join('|');

function readRaw(key: string): Cached | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BRIEF_PREFIX + key) ?? 'null') as Cached | null;
    return parsed && parsed.date === isoDay(new Date()) && Array.isArray(parsed.days) ? parsed : null;
  } catch { return null; }
}

/** Güncel önbellek (aynı gün, 3 saatten yeni, karar motoru değişmemiş). */
export function readCachedTodayBrief(ref: FieldRef): Cached | null {
  const key = keyOf(ref);
  if (!key) return null;
  const cached = readRaw(key);
  if (!cached || Date.now() - cached.at >= BRIEF_TTL) return null;
  if (cached.decisionSig !== decisionSig(readDecisions(key))) return null;
  if ((cached.nitrogenSig ?? '') !== JSON.stringify(nitrogenOf(ref))) return null;
  if ((cached.factsSig ?? 'null') !== fieldFactsSignature(ref.fieldId, ref.crop)) return null;
  return cached;
}

const inflight = new Map<string, Promise<Cached | null>>();
const MAX_AI_CALLS_PER_DAY = 3;

/** Seçili tarla için Bugün özetini hazırlar (önbellekten veya yeniden). */
export function loadTodayBrief(ref: FieldRef, options: { force?: boolean } = {}): Promise<Cached | null> {
  const key = keyOf(ref);
  if (!key) return Promise.resolve(null);
  if (!options.force) {
    const cached = readCachedTodayBrief(ref);
    if (cached) return Promise.resolve(cached);
  }
  const running = inflight.get(key);
  if (running) return running;

  const job = (async () => {
    const prev = readRaw(key);
    const fresh = prev && Date.now() - prev.at < BRIEF_TTL && prev.days.length > 0;
    const lat = ref.latitude, lng = ref.longitude;
    const hasCoords = lat != null && lng != null;
    // Bahçe sonuçları yavaş kalırsa özet onları beklemez; hazır olunca bir sonraki açılışta girer.
    const factsJob = Promise.race([
      loadFieldFacts(ref),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 9000)),
    ]);
    const [days, fires] = fresh && prev
      ? [prev.days, prev.fires]
      : await Promise.all([
          hasCoords ? loadDays(lat as number, lng as number).catch(() => [] as ForecastDay[]) : Promise.resolve([] as ForecastDay[]),
          hasCoords ? fetchNearbyFires(lat as number, lng as number, 10, 72).catch(() => []) : Promise.resolve([]),
        ]);
    const decisions = readDecisions(key);
    const nitrogen = nitrogenOf(ref);
    const facts = await factsJob;
    const brief = buildTodayBrief({
      today: new Date(), crop: ref.crop, fieldName: ref.fieldName, days, fires, decisions, nitrogen, facts,
    });
    if (!brief.items.length) return null;

    // Yapay zekâ metni: aynı maddeler için tekrar sorulmaz, günde en fazla 3 kez.
    const sameItems = prev && prev.phrased !== undefined && aiSig(prev.brief) === aiSig(brief);
    let aiCalls = prev?.aiCalls ?? 0;
    let phrased: Phrased = null;
    if (sameItems && prev) {
      phrased = prev.phrased ?? null;
    } else if (aiCalls < MAX_AI_CALLS_PER_DAY) {
      aiCalls += 1;
      phrased = await phraseWithAi(brief);
    }
    const insight = toInsight(brief, phrased);

    const value: Cached = {
      at: fresh && prev ? prev.at : Date.now(), date: brief.date, insight, brief,
      days, fires: fires.map((f) => ({ distanceKm: f.distanceKm, direction: f.direction ?? null, acquiredAt: f.acquiredAt })),
      decisionSig: decisionSig(decisions), aiCalls, nitrogenSig: JSON.stringify(nitrogen), factsSig: JSON.stringify(facts), phrased,
    };
    try { window.localStorage.setItem(BRIEF_PREFIX + key, JSON.stringify(value)); } catch { /* dolu */ }
    return value;
  })().finally(() => inflight.delete(key));

  inflight.set(key, job);
  return job;
}
