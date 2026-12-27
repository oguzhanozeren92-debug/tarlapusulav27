// İlaçlama kararı: zararlı takvimi + bitkinin dönemi + saatlik ilaçlama havası + hasada kalan gün
// + son ilaçlama kaydı tek bir karara bağlanır.
// Not: Takvim (Bakanlık Zirai Mücadele Teknik Talimatları) "ne zaman izle, eşik ne" der; ilaç adı ve
// doz yoktur. Karar da "önce say/izle, eşik aşılırsa ilaçla" mantığıyla kurulur, reçete yerine geçmez.
import type { PestEntry } from '../pest-calendar/data/pestCalendar';
import { DELTA_T_IDEAL_MAX, DELTA_T_LIMIT, deltaT } from './deltaT';

export type SprayHourIn = {
  time: string; // yerel ISO, ör. 2026-12-09T07:00
  windKmh: number | null;
  gustKmh: number | null;
  rainChance: number | null;
  rainMm: number | null;
  tempC: number | null;
  humidity?: number | null;
  isDay: boolean | null;
};

export type SprayWindow = { from: string; to: string; maxWind: number; maxDeltaT: number | null };

/** Ard arda en az 2 saat: rüzgâr ≤ 12 km/sa, hamle ≤ 20, yağış yok (ve sonraki 2 saat de kuru), 5–28 °C, Delta T ≤ 10, gündüz. */
export function findSprayWindows(hours: SprayHourIn[]): SprayWindow[] {
  const ok = (h: SprayHourIn, i: number) => {
    if (h.isDay === false) return false;
    if (h.windKmh === null || h.windKmh > 12) return false;
    if ((h.gustKmh ?? 0) > 20) return false;
    if ((h.rainChance ?? 0) > 30 || (h.rainMm ?? 0) > 0.1) return false;
    if (h.tempC === null || h.tempC < 5 || h.tempC > 28) return false;
    if ((deltaT(h.tempC, h.humidity) ?? 0) > DELTA_T_LIMIT) return false;
    const after = hours.slice(i + 1, i + 3);
    return after.every((a) => (a.rainMm ?? 0) <= 0.2 && (a.rainChance ?? 0) <= 50);
  };
  const out: SprayWindow[] = [];
  let cur: SprayWindow | null = null;
  let len = 0;
  hours.forEach((h, i) => {
    if (ok(h, i)) {
      const dt = deltaT(h.tempC, h.humidity);
      if (cur && len > 0) { cur.to = h.time; cur.maxWind = Math.max(cur.maxWind, h.windKmh ?? 0); if (dt !== null) cur.maxDeltaT = Math.max(cur.maxDeltaT ?? 0, dt); len++; }
      else { cur = { from: h.time, to: h.time, maxWind: h.windKmh ?? 0, maxDeltaT: dt }; len = 1; }
    } else {
      if (cur && len >= 2) out.push(cur);
      cur = null; len = 0;
    }
  });
  if (cur && len >= 2) out.push(cur);
  // "to" son uygun saatin başı; pencere bir saat sonra biter
  return out.map((w) => ({ ...w, to: addHour(w.to) }));
}
const addHour = (iso: string) => {
  const d = new Date(`${iso}:00Z`);
  d.setUTCHours(d.getUTCHours() + 1);
  return d.toISOString().slice(0, 16);
};

export type SprayDecision = {
  tone: 'ok' | 'watch' | 'info';
  short: string;
  text: string;
  facts: Array<{ label: string; value: string }>;
  pests: PestEntry[];
  window: SprayWindow | null;
};

const DORMANT = /dorman|kış dinlen|kis dinlen|post_harvest|hasat sonrası/i;
const BLOOM = /çiçek|cicek|bloom|flower/i;

export function dayHourLabel(iso: string, today = new Date()) {
  const d = iso.slice(0, 10);
  const t = new Date(today.toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 10) + 'T12:00:00Z');
  const tomorrow = new Date(t.getTime() + 86_400_000).toISOString().slice(0, 10);
  const prefix = d === t.toISOString().slice(0, 10) ? 'Bugün' : d === tomorrow ? 'Yarın'
    : new Intl.DateTimeFormat('tr-TR', { weekday: 'long' }).format(new Date(`${d}T12:00:00`));
  return `${prefix} ${iso.slice(11, 16)}`;
}

export function buildSprayDecision(input: {
  crop: string;
  perennial: boolean;
  stageKey: string | null;
  stageLabel: string | null;
  bloomMonth: number | null;
  calendarName: string | null;
  monthPests: PestEntry[];
  lastSprayDate: string | null;
  harvestStart: string | null;
  hours: SprayHourIn[] | null;
  now?: Date;
}): SprayDecision {
  const now = input.now ?? new Date();
  const month = now.getMonth() + 1;
  const facts: SprayDecision['facts'] = [];
  const windows = input.hours ? findSprayWindows(input.hours) : [];
  const window = windows[0] ?? null;
  const todayYmd = now.toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 10);
  const daysSince = input.lastSprayDate ? Math.round((Date.parse(`${todayYmd}T12:00:00Z`) - Date.parse(`${input.lastSprayDate.slice(0, 10)}T12:00:00Z`)) / 86_400_000) : null;
  const daysToHarvest = input.harvestStart ? Math.ceil((Date.parse(`${input.harvestStart}T12:00:00`) - now.getTime()) / 86_400_000) : null;
  const stageText = `${input.stageKey ?? ''} ${input.stageLabel ?? ''}`;
  const dormant = DORMANT.test(stageText) || (input.perennial && (month === 12 || month === 1) && !BLOOM.test(stageText));
  const bloom = BLOOM.test(stageText) || (input.perennial && input.bloomMonth !== null && (month === input.bloomMonth || month === input.bloomMonth + 1) && !dormant);
  const pests = input.monthPests;

  if (input.stageLabel) facts.push({ label: 'Dönem', value: input.stageLabel });
  if (pests.length) facts.push({ label: 'Bu ay takvimde', value: pests.slice(0, 3).map((p) => p.ad).join(', ') + (pests.length > 3 ? ` +${pests.length - 3}` : '') });
  facts.push({ label: 'Son ilaçlama', value: daysSince === null ? 'Kayıt yok' : `${daysSince} gün önce` });
  if (daysToHarvest !== null && daysToHarvest < 120) facts.push({ label: 'Hasada', value: `~${daysToHarvest} gün` });
  facts.push({
    label: 'Uygun hava (48 saat)',
    value: !input.hours ? 'Tahmin okunuyor…' : window ? `${dayHourLabel(window.from, now)}–${window.to.slice(11, 16)} · rüzgâr ≤ ${Math.round(window.maxWind)} km/sa` : 'Uygun pencere yok',
  });

  if (window && window.maxDeltaT !== null) facts.push({
    label: 'Damla kuruması',
    value: window.maxDeltaT > DELTA_T_IDEAL_MAX ? 'Hava kuru, damla çabuk kurur' : 'Sorun yok',
  });

  const windowText = window ? `Uygun hava: ${dayHourLabel(window.from, now)}–${window.to.slice(11, 16)}.` : 'Önümüzdeki 48 saatte rüzgâr, yağış ya da kuru hava nedeniyle uygun ilaçlama saati görünmüyor.';

  if (!input.calendarName) {
    return { tone: 'info', short: 'Bu ürün için takvim yok · hava penceresi var', text: `${input.crop} için resmî izleme takvimi bulunmuyor. ${windowText}`, facts, pests, window };
  }
  if (!pests.length) {
    return {
      tone: 'ok',
      short: dormant ? 'Kış dinlenmesi · ilaçlama gerekmiyor' : 'Bu ay takvimde zararlı yok',
      text: dormant
        ? 'Ağaçlar kış dinlenmesinde ve bu ay takvimde izlenecek zararlı/hastalık yok. Budama sonrası yara yerlerini ve kışlık ilaçlama dönemini (göz uyanmadan önce) takip et.'
        : `${input.calendarName} takviminde bu ay için kayıtlı izleme yok. Bahçede belirti görürsen saha kontrolü ekle.`,
      facts, pests, window,
    };
  }
  if (daysSince !== null && daysSince <= 10) {
    return {
      tone: 'ok',
      short: `Son ilaçlama ${daysSince} gün önce · tekrar gerekmiyor`,
      text: `Bu ay ${pests[0].ad} izlenecek ama ${daysSince} gün önce ilaçlama yapılmış. Etki süresi dolmadan tekrar ilaçlama; birkaç gün sonra tuzak ya da sayımla kontrol et.`,
      facts, pests, window,
    };
  }
  const notes: string[] = [];
  if (bloom) notes.push('Çiçeklenme döneminde arıya zararlı ilaç kullanma; uygulama gerekiyorsa arıların uçmadığı akşam serinliğini seç ve arıcıları haberdar et.');
  if (daysToHarvest !== null && daysToHarvest <= 30) notes.push(`Hasada yaklaşık ${daysToHarvest} gün var; kullanacağın ilacın etiketindeki son ilaçlama ile hasat arası süreyi mutlaka kontrol et.`);
  const lead = pests[0];
  const leadName = lead.ad.replace(/\s*\([^)]*\)/g, '').trim();
  const how = lead.esik ? `Eşik: ${lead.esik}` : lead.izleme ? `İzleme: ${lead.izleme}` : `Zaman: ${lead.zaman}`;
  return {
    tone: bloom || (daysToHarvest !== null && daysToHarvest <= 30) ? 'watch' : 'watch',
    short: window ? `${leadName} kontrolü · uygun saat ${dayHourLabel(window.from, now)}` : `${leadName} kontrolü · 48 saatte uygun hava yok`,
    text: `Takvime göre bu ay ${pests.map((p) => p.ad).slice(0, 3).join(', ')} izlenmeli. Önce say ya da tuzağa bak; eşik aşılırsa ilaçla. ${how} ${windowText}${notes.length ? ` ${notes.join(' ')}` : ''}`,
    facts, pests, window,
  };
}
