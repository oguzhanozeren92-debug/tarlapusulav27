/**
 * Pusula "Bugün" özeti.
 *
 * Logoya dokununca genel ipucu yerine, seçili tarlanın bütün sinyallerini
 * (hava tahmini, son yağışlar, resmî zararlı/hastalık takvimi, yakın yangın,
 * ana sayfadaki karar motorunun uyarıları) tek listede toplar ve önem sırasına
 * koyar. Her madde: ne yapılacak + ne zaman + neden.
 *
 * Kurallar:
 *  - Hesaplanan her sayı gerçek veriden gelir; veri yoksa o madde üretilmez.
 *  - İlaç adı / doz önerilmez; zararlı takviminde yalnız resmî EMTT'deki
 *    izleme ve karar zamanı metni kullanılır.
 *  - Sonuç tarla+gün başına önbelleğe alınır (kota dostu).
 */
import type { PusulaInsight } from '../../../assets/pusula/PusulaGuide';
import { resultItems, type FieldFacts } from '../../field-results/fieldResults';
import type { NitrogenBrief } from '../../fertilizer-decision/nitrogenBrief';
import { calendarForCrop, entryMonths, type PestEntry } from '../../pest-calendar/data/pestCalendar';

export type BriefTone = 'danger' | 'warning' | 'info';

export type BriefItem = {
  id: string;
  priority: number;
  tone: BriefTone;
  /** Kısa durum cümlesi (gözlem). */
  title: string;
  /** Yapılacak somut iş. */
  action: string;
  /** Ne zaman (gün adları / tarih aralığı). */
  when?: string;
  source: string;
};

export type ForecastDay = {
  date: string; // YYYY-MM-DD
  tmin: number | null;
  tmax: number | null;
  rain: number | null;
  windMax: number | null;
  gustMax: number | null;
};

export type DecisionLike = {
  id: string;
  priority: number;
  severity: 'info' | 'warning' | 'danger';
  title: string;
  detail: string;
  label?: string;
  kind?: string;
  channels?: string[];
};

export type NearbyFireLike = { distanceKm: number; direction?: string | null; acquiredAt: string };

export type BriefInput = {
  today: Date;
  crop: string | null | undefined;
  fieldName?: string | null;
  /** Geçmiş günler (bugün hariç) + bugün + tahmin günleri; tarih sıralı. */
  days: ForecastDay[];
  fires?: NearbyFireLike[] | null;
  decisions?: DecisionLike[] | null;
  nitrogen?: NitrogenBrief | null;
  /** Bahçe kayıtlarının birbirine bağlanmış net sonuçları. */
  facts?: FieldFacts | null;
};

export type TodayBrief = {
  date: string;
  fieldName: string | null;
  crop: string | null;
  items: BriefItem[];
  sources: string[];
};

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const fold = (value: string) => value.trim().toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');

const TREE_CROPS = new Set(['badem', 'kayisi', 'kiraz', 'visne', 'elma', 'armut', 'ayva', 'seftali', 'nektarin', 'erik',
  'ceviz', 'findik', 'antep fistigi', 'fistik', 'zeytin', 'uzum', 'nar', 'incir', 'portakal', 'mandalina', 'limon', 'greyfurt']);
const SPRING_BLOOM_CROPS = new Set(['badem', 'kayisi', 'kiraz', 'visne', 'elma', 'armut', 'ayva', 'seftali', 'nektarin', 'erik', 'ceviz', 'antep fistigi', 'fistik']);
const CITRUS = new Set(['portakal', 'mandalina', 'limon', 'greyfurt']);

function dayLabel(iso: string, todayIso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const t = new Date(`${todayIso}T12:00:00`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (diff === 0) return 'bugün';
  if (diff === 1) return 'yarın';
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()];
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

function listDays(isos: string[], todayIso: string, max = 3): string {
  const labels = isos.slice(0, max).map((d) => dayLabel(d, todayIso));
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} ve ${labels[labels.length - 1]}`;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const fmt = (v: number) => r1(v).toLocaleString('tr-TR');

function firstSentence(text: string | undefined, max = 260): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const cut = clean.split(/(?<=\.)\s/)[0] ?? clean;
  const out = cut.length > max ? `${cut.slice(0, max - 1).trimEnd()}…` : cut;
  return /[.…!?]$/.test(out) ? out : `${out}.`;
}

/** Tarlada çalışmaya (kontrol, budama, toplama, ilaçlama kararı) uygun gün. */
export function isWorkableDay(d: ForecastDay): boolean {
  if (d.rain === null || d.windMax === null) return false;
  if (d.rain >= 1) return false;
  if (d.windMax > 20) return false;
  if (d.tmax !== null && d.tmax < 3) return false;
  return true;
}

function frostThreshold(cropKey: string, month: number): { limit: number; why: string } | null {
  if (SPRING_BLOOM_CROPS.has(cropKey)) {
    // Çiçek/küçük meyve dönemi (kabaca şubat–mayıs): kayıp −1…−2 °C'de başlar.
    if (month >= 2 && month <= 5) {
      return { limit: -1, why: 'Tomurcuk patlamasından küçük meyveye kadar çiçek ve meyveler −1…−2 °C civarında zarar görmeye başlar' };
    }
    // Uyku dönemi: ancak sert dona dikkat.
    return { limit: -15, why: 'Uyku dönemindeki ağaçlarda sert don özellikle genç fidanlarda gövde ve sürgün zararı yapabilir' };
  }
  if (CITRUS.has(cropKey)) {
    return { limit: -2, why: 'Turunçgil meyve ve yaprakları −2 °C altında donabilir' };
  }
  return null;
}

/** Saf fonksiyon: sinyallerden sıralı madde listesi üretir. */
export function buildTodayBrief(input: BriefInput): TodayBrief {
  const todayIso = isoDay(input.today);
  const month = input.today.getMonth() + 1;
  const crop = String(input.crop ?? '').trim();
  const cropKey = fold(crop);
  const items: BriefItem[] = [];
  const sources = new Set<string>();

  const past = input.days.filter((d) => d.date < todayIso);
  const upcoming = input.days.filter((d) => d.date >= todayIso).slice(0, 7);
  const hasForecast = upcoming.some((d) => d.tmin !== null || d.rain !== null);
  if (hasForecast) sources.add('7 günlük hava tahmini');

  // 1) Yakın yangın (FIRMS)
  const fires = (input.fires ?? []).filter((f) => Number.isFinite(f.distanceKm)).sort((a, b) => a.distanceKm - b.distanceKm);
  if (fires.length) {
    const near = fires[0];
    sources.add('NASA FIRMS yangın uydusu');
    items.push({
      id: 'fire', priority: near.distanceKm <= 3 ? 99 : 88, tone: near.distanceKm <= 3 ? 'danger' : 'warning',
      title: `Son 3 günde tarlana ${fmt(near.distanceKm)} km mesafede${near.direction ? ` (${near.direction})` : ''} uydu yangın noktası tespit edildi${fires.length > 1 ? ` (toplam ${fires.length} nokta)` : ''}.`,
      action: 'Rüzgâr yönünü takip et; tarla kenarındaki kuru ot ve anız birikintisini temizle, gerekirse 112’ye haber ver.',
      source: 'fire',
    });
  }

  // 2) Don
  const thr = cropKey ? frostThreshold(cropKey, month) : null;
  if (thr && hasForecast) {
    const cold = upcoming.filter((d) => d.tmin !== null && d.tmin <= thr.limit);
    if (cold.length) {
      const worst = cold.reduce((a, b) => ((a.tmin ?? 99) <= (b.tmin ?? 99) ? a : b));
      const blooming = thr.limit > -10;
      items.push({
        id: `frost-${worst.date}`, priority: blooming ? 96 : 80, tone: blooming ? 'danger' : 'warning',
        title: `${dayLabel(worst.date, todayIso)[0].toLocaleUpperCase('tr-TR')}${dayLabel(worst.date, todayIso).slice(1)} gecesi ${fmt(worst.tmin as number)} °C bekleniyor. ${thr.why}.`,
        action: blooming
          ? 'Don gecesinden önceki gün bahçeyi sula (nemli toprak ısıyı tutar), çukur/alçak köşeleri öncelikli izle; dumanlama veya rüzgâr makinesi planın varsa hazırla.'
          : 'Genç fidanların gövdesini sar veya kireç badanası yap; sulama hatlarını ve depoları boşalt.',
        when: listDays(cold.map((d) => d.date), todayIso),
        source: 'frost',
      });
    }
  }

  // 3) Fırtına / yoğun yağış
  if (hasForecast) {
    const stormy = upcoming.filter((d) => (d.gustMax ?? 0) >= 55);
    if (stormy.length) {
      const peak = stormy.reduce((a, b) => ((a.gustMax ?? 0) >= (b.gustMax ?? 0) ? a : b));
      items.push({
        id: `storm-${peak.date}`, priority: 84, tone: 'warning',
        title: `${dayLabel(peak.date, todayIso)} rüzgârın ${Math.round(peak.gustMax as number)} km/sa hamleye ulaşması bekleniyor.`,
        action: 'Sera örtüsü, file, ağaç destek kazıkları ve depo çatısını önceden kontrol et; o gün ilaçlama ve gübre serpme yapma.',
        when: listDays(stormy.map((d) => d.date), todayIso), source: 'storm',
      });
    }
    const heavy = upcoming.filter((d) => (d.rain ?? 0) >= 20);
    if (heavy.length) {
      const total = upcoming.reduce((s, d) => s + (d.rain ?? 0), 0);
      items.push({
        id: `heavyrain-${heavy[0].date}`, priority: 78, tone: 'warning',
        title: `${dayLabel(heavy[0].date, todayIso)} ${fmt(heavy[0].rain as number)} mm yoğun yağış bekleniyor (7 günde toplam ${fmt(total)} mm).`,
        action: 'Su birikme yapan köşelerde drenaj arklarını aç; toprak işleme, gübre ve ilaç uygulamasını yağıştan önceye çek ya da yağıştan sonra toprak tava gelene kadar ertele.',
        when: listDays(heavy.map((d) => d.date), todayIso), source: 'heavy-rain',
      });
    }
  }

  // 4) Su durumu (son yağışlar + tahmin)
  if (past.length >= 10 && hasForecast) {
    const last14 = past.slice(-14);
    const rain14 = last14.reduce((s, d) => s + (d.rain ?? 0), 0);
    const rain7f = upcoming.reduce((s, d) => s + (d.rain ?? 0), 0);
    const lastRain = [...past].reverse().find((d) => (d.rain ?? 0) >= 1);
    const hot = upcoming.filter((d) => (d.tmax ?? 0) >= 30).length;
    const irrigationSeason = month >= 4 && month <= 9;
    sources.add('Son 14 günün yağış kaydı');
    if (irrigationSeason && rain14 < 5 && rain7f < 5) {
      const dry = lastRain ? `Son anlamlı yağış ${dayLabel(lastRain.date, todayIso)} (${fmt(lastRain.rain as number)} mm)` : 'Son 14 günde anlamlı yağış yok';
      items.push({
        id: 'water-dry', priority: hot >= 3 ? 90 : 82, tone: 'warning',
        title: `${dry}; son 14 günde toplam ${fmt(rain14)} mm yağış düştü, önümüzdeki 7 günde ${fmt(rain7f)} mm bekleniyor${hot ? ` ve ${hot} gün 30 °C üstü sıcaklık var` : ''}.`,
        action: 'Bu hafta sulama sırasını planla; sabah erken ya da akşam sula. Sulama yaptıysan uygulamaya kaydet ki kalan su hesabı doğru çıksın.',
        source: 'water',
      });
    } else if (!irrigationSeason && rain14 + rain7f >= 25 && rain14 >= 15) {
      items.push({
        id: 'water-wet', priority: 55, tone: 'info',
        title: `Son 14 günde ${fmt(rain14)} mm yağış düştü; toprak nemli.`,
        action: 'Toprak çamurken traktörle tarlaya girme (sıkışma yapar); kış işlerini toprağın kuruduğu günlere bırak.',
        source: 'water',
      });
    }
  }

  // 5) Resmî zararlı/hastalık takvimi — bu ay
  const cal = crop ? calendarForCrop(crop) : null;
  const workable = upcoming.filter(isWorkableDay).map((d) => d.date);
  if (cal) {
    sources.add(`${cal.ad} Entegre Mücadele Teknik Talimatı`);
    const now = cal.girdiler.filter((e) => entryMonths(e).includes(month));
    const rank = (e: PestEntry) => (e.izleme ? 2 : 0) + (e.esik ? 1 : 0) + (e.aylar?.includes(month) ? 2 : 0);
    const picked = [...now].sort((a, b) => rank(b) - rank(a)).slice(0, 2);
    picked.forEach((entry, i) => {
      // Pusula'da tek kısa cümle; tam metin zararlı takviminde durur. Eşik sayısı kesilmez, sığmıyorsa hiç yazılmaz.
      const how = shortClause(entry.izleme) ?? shortClause(entry.zaman) ?? 'Nasıl izleneceği İlaçlama bölümündeki takvimde yazıyor.';
      const limit = entry.esik && entry.esik.length <= 60 && /\d/.test(entry.esik) ? ` Eşik: ${entry.esik}` : '';
      items.push({
        id: `pest-${entry.id}`, priority: 70 - i * 4, tone: 'info',
        title: `Bu ay izlenecek: ${entry.ad}.`,
        action: `${how}${limit}`,
        when: workable.length ? `Uygun günler: ${listDays(workable, todayIso)}` : hasForecast ? 'Önümüzdeki 7 gün yağışlı/rüzgârlı; ilk açık günü bekle' : undefined,
        source: 'pest-calendar',
      });
    });

    // Gelecek ay başlayanlar → hazırlık
    const nextMonth = (month % 12) + 1;
    const starting = cal.girdiler.filter((e) => {
      const m = entryMonths(e);
      return m.includes(nextMonth) && !m.includes(month);
    }).slice(0, 2);
    if (starting.length) {
      const first = starting[0];
      items.push({
        id: `pest-next-${first.id}`, priority: 58, tone: 'info',
        title: `${MONTHS[nextMonth - 1]} ayında ${starting.map((e) => e.ad).join(' ve ')} dönemi başlıyor.`,
        action: shortClause(first.izleme) ?? shortClause(first.zaman) ?? 'Hazırlığı takvimden kontrol et.',
        source: 'pest-calendar',
      });
    }
  }

  // 6) Ana sayfa karar motoru (don cebi, sulama kararı, uydu anomalisi, risk radarı…)
  for (const d of input.decisions ?? []) {
    if (!d || !d.title) continue;
    if (d.kind === 'data') continue;
    if (d.severity === 'info' && d.priority < 75) continue;
    if (d.channels && !d.channels.some((c) => c === 'pusula' || c === 'today')) continue;
    const detail = firstSentence(d.detail, 240);
    items.push({
      id: `decision-${d.id}`, priority: Math.min(95, d.priority), tone: d.severity,
      title: d.title.endsWith('.') ? d.title : `${d.title}.`,
      action: detail || 'Ayrıntısı ana sayfadaki Bugün kartında.',
      source: 'decision',
    });
    sources.add('Uydu ve tarla karar motoru');
  }

  // Yıllık azot (rakamı doğrulanmış ürünler): gübre bölümündeki hesapla aynı.
  if (input.nitrogen) {
    const n = input.nitrogen;
    sources.add('Azot gübreleme rehberi');
    items.push({ id: n.id, priority: 76, tone: 'info', title: `${n.title}.`, action: n.action, when: n.when, source: 'nitrogen' });
  }

  // Kış soğuğu, çiçek, su stresi ve hasat: hava ile birlikte net sonuç.
  if (input.facts) {
    const results = resultItems(input.facts,
      input.days.map((d) => ({ date: d.date, tmin: d.tmin, rain: d.rain, workable: isWorkableDay(d) })), input.today, (iso) => dayLabel(iso, todayIso));
    // Çiçekteki don sonucu ayrıntılıdır; aynı gecenin genel don maddesini tekrar etme.
    if (results.some((i) => i.id === 'resultbloom-frost')) {
      const at = items.findIndex((i) => i.source === 'frost');
      if (at >= 0) { results.find((i) => i.id === 'resultbloom-frost')!.action = items[at].action; items.splice(at, 1); }
    }
    if (results.length) sources.add('Bahçe kayıtların');
    items.push(...results.map((i) => ({ ...i, source: 'field-result' })));
  }

  // 7) Hiçbir uyarı yoksa yine de bu haftaya özel bir iş öner
  const hasAction = items.some((i) => i.tone !== 'info' || i.source === 'pest-calendar');
  if ((!hasAction || items.length < 3) && hasForecast) {
    const isTree = TREE_CROPS.has(cropKey);
    const dormant = month === 12 || month <= 2;
    const job = isTree && dormant
      ? 'kış budamasını, kurumuş/hastalıklı dalların kesilmesini ve ağaçta kalan mumya meyvelerin toplanmasını'
      : isTree
        ? 'ağaç altı ve yaprak altı kontrolünü (renk değişimi, delik, yapışkanlık)'
        : 'tarla turunu (çıkış, renk farkı olan bölgeler, su birikintisi)';
    items.push({
      id: 'weekly-work', priority: 40, tone: 'info',
      title: workable.length
        ? `Bu hafta ${workable.length} gün tarlada çalışmaya uygun görünüyor.`
        : 'Bu hafta hava tarla işine pek uygun değil.',
      action: workable.length
        ? `${job[0].toLocaleUpperCase('tr-TR')}${job.slice(1)} bu günlerde yap.`
        : 'Ağır işleri ertele; havanın açacağı ilk güne bırak.',
      when: workable.length ? listDays(workable, todayIso) : undefined,
      source: 'weekly',
    });
  }

  // Aynı kaynaktan tekrarları ele, önceliğe göre sırala, en fazla 4 madde (azot maddesi ayrıca korunur).
  const seen = new Set<string>();
  const ordered = items
    .sort((a, b) => b.priority - a.priority)
    .filter((i) => {
      const key = i.source === 'decision' ? i.id : i.id.split('-')[0] + (i.source === 'pest-calendar' ? i.id : '');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  // En önemli bahçe sonucu da her zaman kalır.
  const others = ordered.filter((i) => i.source !== 'nitrogen');
  const topResult = others.find((i) => i.source === 'field-result');
  const shown = new Set(topResult ? [topResult, ...others.filter((i) => i !== topResult).slice(0, 3)] : others.slice(0, 4));

  return {
    date: todayIso,
    fieldName: String(input.fieldName ?? '').trim() || null,
    crop: crop || null,
    items: ordered.filter((i) => i.source === 'nitrogen' || shown.has(i)),
    sources: [...sources],
  };
}

const TONE_MARK: Record<BriefTone, string> = { danger: '🔴', warning: '🟠', info: '🟢' };

/** İlk cümle ya da noktalı virgüle kadar olan bölüm; 110 karakteri aşıyorsa kesmek yerine boş döner. */
function shortClause(text: string | null | undefined): string | null {
  const clause = String(text ?? '').trim().split(/;\s|\.\s(?=[A-ZÇĞİÖŞÜ0-9])/)[0].replace(/\.$/, '').trim();
  return clause.length >= 8 && clause.length <= 110 ? `${clause}.` : null;
}

/** Pusula balonunda gösterilecek metin. */
export function briefToInsight(brief: TodayBrief, phrased?: { headline?: string; actions?: string[] } | null): PusulaInsight {
  const top = brief.items[0];
  const headline = phrased?.headline?.trim()
    || (top ? top.title : 'Tarlan için bugün öne çıkan bir risk görünmüyor.');
  const lines = brief.items.map((item, i) => {
    const custom = phrased?.actions?.[i]?.trim();
    const body = custom || `${i === 0 ? '' : `${item.title} `}${item.action}`;
    return `${TONE_MARK[item.tone]} ${body}${item.when && !custom ? ` (${item.when})` : ''}`;
  });
  return {
    id: `pusula-today-${brief.date}-${brief.items.map((i) => i.id).join('|').slice(0, 120)}`,
    fieldName: brief.fieldName ?? undefined,
    observationDate: brief.date,
    gozlem: headline,
    yonlendirme: lines.length ? lines.join('\n\n') : 'Yeni bir veri geldiğinde burada haber vereceğim.',
    sources: brief.sources.slice(0, 5),
  };
}
