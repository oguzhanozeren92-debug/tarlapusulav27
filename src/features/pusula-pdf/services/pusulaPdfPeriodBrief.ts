/**
 * PusulaPDF dönem özeti.
 *
 * Uydu ölçümü, saha fotoğrafı veya risk motoru kaydı olmayan dönemlerde
 * (özellikle kış ve bulutlu haftalar) raporun "kanıt yok" kutularıyla dolmaması
 * için, her zaman elde olan verilerden somut içerik üretir:
 *   - dönemin günlük hava kayıtları (don geceleri, yağış, kuru günler, ET₀)
 *   - Kc kaydı → bitkinin gerçek su tüketimi tahmini (Kc × ET₀)
 *   - ürünün resmî Entegre Mücadele Teknik Talimatı takvimi (dönem ayları + sonraki ay)
 * Sayılar yalnız kayıtlardan gelir; ilaç/doz önerilmez.
 */
import { calendarForCrop, entryMonths, type PestEntry } from '../../pest-calendar/data/pestCalendar';

export type PeriodRiskRow = {
  label: string;
  status: string;
  tone: 'danger' | 'warning' | 'ok' | 'info';
  detail: string;
};

export type PeriodBrief = {
  observedDays: number;
  frostNights: number;
  coldest: { date: string; value: number } | null;
  hottest: { date: string; value: number } | null;
  totalRain: number | null;
  rainyDays: number;
  heaviestRain: { date: string; mm: number } | null;
  longestDry: number;
  et0: number | null;
  kc: number | null;
  stageLabel: string | null;
  etc: number | null;
  balance: number | null;
  chill: { hours: number | null; portions: number | null; utah: number | null } | null;
  workability: { status: string; ratio: number | null; rain72: number | null } | null;
  frostPockets: number | null;
  calendarName: string | null;
  periodEntries: PestEntry[];
  nextEntries: PestEntry[];
  nextMonthName: string | null;
  risks: PeriodRiskRow[];
  summary: string;
  verdict: string;
  actions: [string, string, string];
  /** Tek satırlık en önemli iş (kısa kutular için). */
  headlineAction: string;
};

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const SPRING_BLOOM = new Set(['badem', 'kayisi', 'kiraz', 'visne', 'elma', 'armut', 'ayva', 'seftali', 'nektarin', 'erik', 'ceviz', 'antep fistigi', 'fistik']);
const CITRUS = new Set(['portakal', 'mandalina', 'limon', 'greyfurt']);
const TONE_RANK = { danger: 0, warning: 1, info: 2, ok: 3 } as const;

const fold = (v: string) => v.trim().toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const pick = (row: any, ...keys: string[]) => { for (const k of keys) { const n = num(row?.[k]); if (n !== null) return n; } return null; };
const dayOf = (row: any) => String(row?.date ?? row?.time ?? row?.datetime ?? '').slice(0, 10);
const tr = (n: number, d = 1) => n.toLocaleString('tr-TR', { maximumFractionDigits: d });
const dayName = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

function firstSentence(text: string | undefined, max = 200) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const cut = clean.split(/(?<=\.)\s/)[0] ?? clean;
  return cut.length > max ? `${cut.slice(0, max - 1).trimEnd()}…` : cut;
}

function monthsBetween(start: string, end: string) {
  const out: number[] = [];
  const s = new Date(`${start}T12:00:00Z`), e = new Date(`${end}T12:00:00Z`);
  const cur = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1));
  while (cur <= e && out.length < 13) { out.push(cur.getUTCMonth() + 1); cur.setUTCMonth(cur.getUTCMonth() + 1); }
  return [...new Set(out)];
}

function frostLimit(cropKey: string, month: number) {
  if (SPRING_BLOOM.has(cropKey)) {
    return month >= 2 && month <= 5
      ? { limit: -1, label: 'çiçek/küçük meyve dönemi (≈ −1…−2 °C)' }
      : { limit: -15, label: 'uyku dönemi (sert don ≈ −15 °C altı)' };
  }
  if (CITRUS.has(cropKey)) return { limit: -2, label: 'turunçgil meyve/yaprak (≈ −2 °C)' };
  return null;
}

export function buildPeriodBrief(input: {
  crop: string | null | undefined;
  start: string;
  end: string;
  weatherRows: any[];
  kcSnapshots?: unknown[];
  layers?: Array<{ layer?: string; observedAt?: string | null; metrics?: Record<string, unknown> }>;
}): PeriodBrief {
  const latestMetrics = (name: string) => {
    const row = [...(input.layers ?? [])]
      .filter((r) => r?.layer === name && String(r?.observedAt ?? '').slice(0, 10) <= input.end)
      .sort((a, b) => String(a.observedAt ?? '').localeCompare(String(b.observedAt ?? '')))
      .at(-1);
    return (row?.metrics ?? null) as Record<string, unknown> | null;
  };
  const crop = String(input.crop ?? '').trim();
  const cropKey = fold(crop);
  const rows = input.weatherRows
    .filter((r) => dayOf(r) >= input.start && dayOf(r) <= input.end)
    .sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
  const days = [...new Map(rows.map((r) => [dayOf(r), r])).values()];

  let frostNights = 0, rainyDays = 0, longestDry = 0, run = 0;
  let coldest: PeriodBrief['coldest'] = null, hottest: PeriodBrief['hottest'] = null, heaviest: PeriodBrief['heaviestRain'] = null;
  let rainSum = 0, rainCount = 0, et0Sum = 0, et0Count = 0, wetWarm = 0, wetRun = 0, maxWetRun = 0;
  for (const r of days) {
    const date = dayOf(r);
    const tmin = pick(r, 'tempMin', 'minTemp', 'minTemperature', 'temperature_2m_min');
    const tmax = pick(r, 'tempMax', 'maxTemp', 'maxTemperature', 'temperature_2m_max');
    const rain = pick(r, 'precipitation', 'rain', 'precipitationMm', 'precipitation_sum');
    const et0 = pick(r, 'et0', 'referenceEt0', 'et0_fao_evapotranspiration');
    if (tmin !== null) {
      if (tmin <= 0) frostNights += 1;
      if (!coldest || tmin < coldest.value) coldest = { date, value: tmin };
    }
    if (tmax !== null && (!hottest || tmax > hottest.value)) hottest = { date, value: tmax };
    if (rain !== null) {
      rainSum += rain; rainCount += 1;
      if (rain >= 1) {
        rainyDays += 1; run = 0; wetRun += 1;
        if (!heaviest || rain > heaviest.mm) heaviest = { date, mm: rain };
        const mean = tmin !== null && tmax !== null ? (tmin + tmax) / 2 : null;
        if (mean !== null && mean >= 10 && mean <= 25) wetWarm += 1;
      } else { run += 1; wetRun = 0; }
      longestDry = Math.max(longestDry, run);
      maxWetRun = Math.max(maxWetRun, wetRun);
    }
    if (et0 !== null) { et0Sum += et0; et0Count += 1; }
  }
  const totalRain = rainCount ? Math.round(rainSum * 10) / 10 : null;
  const et0 = et0Count ? Math.round(et0Sum * 10) / 10 : null;

  const kcRows = (input.kcSnapshots ?? []) as any[];
  const kcLatest = [...kcRows].sort((a, b) => String(b?.snapshot_date ?? '').localeCompare(String(a?.snapshot_date ?? '')))[0];
  const kc = num(kcLatest?.kc);
  const stageLabel = kcLatest?.stage_label ? String(kcLatest.stage_label) : null;
  const etc = kc !== null && et0 !== null ? Math.round(kc * et0 * 10) / 10 : null;
  const balance = etc !== null && totalRain !== null ? Math.round((totalRain - etc) * 10) / 10 : null;

  const chillM = latestMetrics('orchard-chill-evidence');
  const chill = chillM && (num(chillM.classicHours) !== null || num(chillM.chillPortions) !== null)
    ? { hours: num(chillM.classicHours), portions: num(chillM.chillPortions), utah: num(chillM.utahUnits) } : null;
  const workM = latestMetrics('field-workability');
  const workability = workM && workM.status ? {
    status: String(workM.status), ratio: num(workM.ratioToFieldCapacity), rain72: num(workM.rainLast72hMm),
  } : null;
  const frostPockets = num(latestMetrics('frost-pocket')?.highPocketCount);

  // Resmî takvim
  const cal = crop ? calendarForCrop(crop) : null;
  const months = monthsBetween(input.start, input.end);
  const endMonth = Number(input.end.slice(5, 7));
  const nextMonth = (endMonth % 12) + 1;
  const periodEntries = cal ? cal.girdiler.filter((e) => entryMonths(e).some((m) => months.includes(m))) : [];
  const nextEntries = cal ? cal.girdiler.filter((e) => entryMonths(e).includes(nextMonth) && !entryMonths(e).some((m) => months.includes(m))) : [];
  const rankEntry = (e: PestEntry) => (e.izleme ? 2 : 0) + (e.aylar?.some((m) => months.includes(m)) ? 2 : 0) + (e.esik ? 1 : 0);
  periodEntries.sort((a, b) => rankEntry(b) - rankEntry(a));

  // Risk satırları
  const risks: PeriodRiskRow[] = [];
  const thr = cropKey ? frostLimit(cropKey, endMonth) : null;
  if (coldest) {
    const below = thr ? days.filter((r) => (pick(r, 'tempMin', 'minTemp', 'minTemperature') ?? 99) <= thr.limit).length : 0;
    risks.push({
      label: 'Don',
      status: thr ? (below ? 'Eşik aşıldı' : frostNights ? 'Eşiğin üstünde' : 'Don yok') : frostNights ? `${frostNights} gece` : 'Don yok',
      tone: thr ? (below ? 'danger' : frostNights ? 'ok' : 'ok') : frostNights ? 'warning' : 'ok',
      detail: `${frostNights} gece 0 °C altı; en soğuk ${dayName(coldest.date)} ${tr(coldest.value)} °C.${thr ? ` Ölçüt: ${thr.label}.` : ''}${frostPockets ? ` Parselde ${frostPockets} soğuk hava cebi adayı var.` : ''}`,
    });
  }
  if (totalRain !== null) {
    const waterTone = balance !== null && balance < -15 ? 'warning' : 'ok';
    risks.push({
      label: 'Su dengesi',
      status: balance === null ? `${tr(totalRain)} mm yağış` : balance >= 0 ? 'Yağış yetti' : `${tr(Math.abs(balance))} mm açık`,
      tone: waterTone,
      detail: balance !== null
        ? `${tr(totalRain)} mm yağışa karşı bitki tüketimi ≈ ${tr(etc as number)} mm (Kc ${tr(kc as number, 2)}${stageLabel ? `, ${stageLabel}` : ''}). En uzun kuru dönem ${longestDry} gün.`
        : `${rainyDays} yağışlı gün; en uzun kuru dönem ${longestDry} gün.${et0 !== null ? ` Referans ET₀ ${tr(et0)} mm.` : ''}`,
    });
  }
  if (rainCount) {
    const tone = maxWetRun >= 3 && wetWarm >= 2 ? 'warning' : 'ok';
    risks.push({
      label: 'Islaklık (mantar)',
      status: tone === 'warning' ? 'Uygun koşul' : 'Düşük',
      tone,
      detail: `${rainyDays} yağışlı gün, en uzun ıslak seri ${maxWetRun} gün; bunların ${wetWarm} günü 10–25 °C ılık. Ilık ve art arda ıslak günler mantar hastalıklarını kolaylaştırır.`,
    });
  }
  if (periodEntries.length) {
    risks.push({
      label: 'Resmî takvim',
      status: `${periodEntries.length} konu`,
      tone: 'info',
      detail: `${cal!.ad} talimatında bu dönemde: ${periodEntries.slice(0, 3).map((e) => e.ad).join(', ')}${periodEntries.length > 3 ? ` ve ${periodEntries.length - 3} konu daha` : ''}.`,
    });
  }
  if (workability && (workability.status === 'wait' || workability.status === 'avoid' || workability.status === 'blocked')) {
    risks.push({
      label: 'Toprak işlenebilirliği', status: 'Tarlaya girme', tone: 'warning',
      detail: `Toprak nemi tarla kapasitesinin ${workability.ratio !== null ? `${tr(workability.ratio, 2)} katı` : 'üstünde'}${workability.rain72 !== null ? `, son 72 saatte ${tr(workability.rain72)} mm yağış` : ''}. Ağır makine toprağı sıkıştırır.`,
    });
  }
  if (chill && SPRING_BLOOM.has(cropKey)) {
    risks.push({
      label: 'Kış soğuklaması', status: chill.hours !== null ? `${Math.round(chill.hours)} saat` : `${tr(chill.portions as number)} CP`,
      tone: 'info',
      detail: `Bu kış biriken soğuklama: ${chill.hours !== null ? `${Math.round(chill.hours)} saat (0–7,2 °C)` : ''}${chill.portions !== null ? `${chill.hours !== null ? ', ' : ''}${tr(chill.portions)} soğuklama porsiyonu` : ''}. Yeterli soğuklama düzenli uyanma ve çiçeklenme sağlar.`,
    });
  }
  if (hottest && hottest.value >= 35) {
    risks.push({ label: 'Sıcak stresi', status: 'Yüksek', tone: 'warning', detail: `En yüksek ${dayName(hottest.date)} ${tr(hottest.value)} °C.` });
  }

  // Özet ve dönem sonu yorumu (yalnız ölçülen sayılar)
  const parts: string[] = [];
  if (days.length) {
    parts.push(`${days.length} günlük kayıtta ${totalRain !== null ? `${tr(totalRain)} mm yağış (${rainyDays} yağışlı gün)` : 'yağış verisi eksik'}${frostNights ? `, ${frostNights} don gecesi` : ''}${coldest ? `, en düşük ${tr(coldest.value)} °C` : ''}${hottest ? `, en yüksek ${tr(hottest.value)} °C` : ''} ölçüldü.`);
  }
  if (balance !== null) {
    parts.push(balance >= 0
      ? `Yağış, bitkinin bu dönemdeki ≈ ${tr(etc as number)} mm su tüketimini karşıladı.`
      : `Bitkinin ≈ ${tr(etc as number)} mm su tüketimine karşı ${tr(Math.abs(balance))} mm açık oluştu.`);
  }
  if (stageLabel) parts.push(`Bitki dönemi: ${stageLabel}.`);
  const summary = parts.join(' ') || 'Bu dönem için günlük hava kaydı alınamadı.';

  const verdictParts: string[] = [];
  if (thr && coldest) {
    verdictParts.push(coldest.value <= thr.limit
      ? `En soğuk gece (${tr(coldest.value)} °C) ${crop.toLocaleLowerCase('tr-TR')} için ${thr.label} ölçütünün altına indi; zarar olup olmadığını dallarda/tomurcuklarda kontrol et.`
      : `Soğuklar (en düşük ${tr(coldest.value)} °C) ${crop.toLocaleLowerCase('tr-TR')} için ${thr.label} ölçütüne ulaşmadı; dondan zarar beklenmez.`);
  }
  if (workability && workability.status === 'wait') {
    verdictParts.push('Toprak şu an çok ıslak; traktörle girişi toprak tava gelene kadar ertele.');
  }
  if (balance !== null) {
    verdictParts.push(balance >= 0 ? 'Su açısından ek sulama gerekmedi.' : 'Dönemde su açığı birikti; sulama kayıtlarını kontrol et.');
  }
  if (periodEntries.length) {
    verdictParts.push(`Takvimdeki öncelikli iş: ${periodEntries[0].ad}.`);
  }
  const verdict = verdictParts.join(' ') || summary;

  // Aksiyonlar
  const a1 = periodEntries[0]
    ? `${periodEntries[0].ad}: ${firstSentence(periodEntries[0].izleme || periodEntries[0].zaman, 135)}`
    : balance !== null && balance < 0 ? `Sulama planını gözden geçir: dönemde ${tr(Math.abs(balance))} mm su açığı var.`
    : 'Tarla turu yap; renk farkı, kuruma ve su birikintisi olan yerleri fotoğrafla kaydet.';
  const a2 = nextEntries[0]
    ? `${MONTHS[nextMonth - 1]}: ${nextEntries[0].ad} dönemi başlıyor. ${firstSentence(nextEntries[0].izleme || nextEntries[0].zaman, 135)}`
    : periodEntries[1]
      ? `${periodEntries[1].ad}: ${firstSentence(periodEntries[1].izleme || periodEntries[1].zaman, 135)}`
      : frostNights ? 'Don gecelerinden sonra dal ve tomurcukları kontrol et.' : 'Bir sonraki raporda karşılaştırmak için aynı noktadan fotoğraf çek.';
  const below = thr && coldest ? coldest.value <= thr.limit : false;
  const headlineAction = workability && workability.status === 'wait'
    ? 'Toprak çok ıslak: tava gelene kadar tarlaya makineyle girme.'
    : below ? 'Don sonrası dal ve tomurcukları kontrol et.'
    : balance !== null && balance < -15 ? `Sulama planını gözden geçir: ${tr(Math.abs(balance))} mm su açığı var.`
    : periodEntries[0] ? `Takvimdeki öncelikli iş: ${periodEntries[0].ad}.`
    : 'Tarla turu yap; farklı görünen yerleri fotoğrafla kaydet.';
  const a3 = 'Yaptığın sulama, budama ve ilaçlamayı uygulamaya kaydet; sonraki rapor bunları da hesaba katar.';

  return {
    observedDays: days.length, frostNights, coldest, hottest, totalRain, rainyDays, heaviestRain: heaviest, longestDry,
    et0, kc, stageLabel, etc, balance, chill, workability, frostPockets,
    calendarName: cal?.ad ?? null, periodEntries, nextEntries, nextMonthName: MONTHS[nextMonth - 1],
    headlineAction, risks: risks.map((r, i) => ({ r, i })).sort((a, b) => (TONE_RANK[a.r.tone] - TONE_RANK[b.r.tone]) || a.i - b.i).slice(0, 5).map((x) => x.r), summary, verdict, actions: [a1, a2, a3],
  };
}
