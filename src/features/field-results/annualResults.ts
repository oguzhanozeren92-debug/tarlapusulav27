// Tek yıllık ürünlerin (buğday, arpa, mısır, ayçiçeği, sebze…) net sonuçları.
// Ekim tarihi çoğu tarlada girilmediği için sonuçlar konum, hava ve ürün takviminden çıkar;
// takvimden gelen dönem her yerde "takvime göre" diye belirtilir.
// Kaynaklar: don eşikleri – Kansas State "Spring Freeze Injury to Kansas Wheat" (2 saatlik sıcaklık);
// gübrenin toprağa inmesi için 6–10 mm yağış – Manitoba Tarım; süne, pas, septorya, yaprak yanıklığı – Bakanlık hububat talimatı.
import type { ResultDay, ResultItem } from './resultTypes';

export type AnnualKind = 'cereal' | 'summer' | 'vegetable' | 'other';
export type CerealStage = 'sowing' | 'tillering' | 'jointing' | 'heading' | 'filling' | 'harvest' | 'fallow';

export type AnnualFacts = {
  kind: AnnualKind;
  crop: string;
  barley: boolean;
  /** Yalnız tahılda: dönem ve kaynağı. */
  stage: { key: CerealStage; label: string; fromRecord: boolean } | null;
  rain: { total: number; normal: number | null; since: string } | null;
  /** Son 14 günde yağışlı (≥1 mm) ve ılık (ort. 4–25 °C) gün; son 3 günün ortalama sıcaklığı. */
  recent: { wetDays: number; mean3: number | null } | null;
  soil: { tempC: number; minC: number; months: number[] } | { tempC: null; minC: number; months: number[] } | null;
  feed: { step: string; label: string; monthsUntil: number } | null;
  harvest: { label: string; days: number | null } | null;
  frostSensitive: boolean;
  rainfed: boolean;
  next: ResultDay[];
};

export type AnnualTopic = {
  key: string; tone: string; kicker: string; title: string; line: string;
  tiles: Array<{ label: string; value: string; sub?: string }>; tips: string[]; source: string;
};

export const STAGE_LABEL: Record<CerealStage, string> = {
  sowing: 'Ekim ve çıkış', tillering: 'Kardeşlenme', jointing: 'Sapa kalkma', heading: 'Başaklanma', filling: 'Tane dolumu', harvest: 'Hasat dönemi', fallow: 'Tarla boş',
};

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export function evaluateSowing(soil: { tempC: number | null; minC: number; months: number[] }, month: number) {
  const t = soil.tempC === null ? null : `${(Math.round(soil.tempC * 10) / 10).toLocaleString('tr-TR')} °C`;
  if (soil.months.includes(month)) {
    if (t === null) return { line: 'Ekim ayındasın' };
    return { line: soil.tempC! >= soil.minC ? `Toprak ${t}, sıcaklık yeterli` : `Toprak ${t}, henüz soğuk` };
  }
  const until = Math.min(...soil.months.map((m) => (m - month + 12) % 12));
  const first = soil.months.find((m) => (m - month + 12) % 12 === until)!;
  return { line: `Ekim ${MONTHS[first - 1]} ayında başlar, yaklaşık ${until} ay var` };
}

const mm = (v: number) => `${Math.round(v).toLocaleString('tr-TR')} mm`;
const deg = (v: number) => `${(Math.round(v * 10) / 10).toLocaleString('tr-TR')} °C`;

/** Bu dönemde iki saat görülürse zarar beklenen sıcaklık (°C). */
export const FREEZE_LIMIT: Record<CerealStage, number | null> = {
  sowing: -11, tillering: -11, jointing: -4, heading: -1, filling: -2, harvest: null, fallow: null,
};

function coldest(days: ResultDay[]) {
  return days.filter((d) => d.tmin !== null).sort((a, b) => a.tmin! - b.tmin!)[0] ?? null;
}

/** Üst gübre için: çalışılabilir gün ve ardından 2 gün içinde gübreyi indirecek ama yıkamayacak yağış. */
export function feedingDay(days: ResultDay[]) {
  for (let i = 0; i < days.length - 1; i += 1) {
    if (!days[i].workable) continue;
    const rain = (days[i + 1]?.rain ?? 0) + (days[i + 2]?.rain ?? 0);
    if (rain >= 6 && rain <= 25) return { date: days[i].date, rain };
  }
  return null;
}

const rainRatio = (f: AnnualFacts) => (f.rain?.normal && f.rain.normal >= 40 ? f.rain.total / f.rain.normal : null);
const springStage = (f: AnnualFacts) => f.stage && ['tillering', 'jointing', 'heading'].includes(f.stage.key);
const diseaseName = (f: AnnualFacts) => (f.barley ? 'yaprak yanıklığı' : 'pas ve septorya');
const WET_LIMIT = 6;

export function annualTopics(f: AnnualFacts, today: Date, dayName: (iso: string) => string): AnnualTopic[] {
  const out: AnnualTopic[] = [];
  const month = today.getMonth() + 1;
  const cereal = f.kind === 'cereal';

  if (cereal && f.stage) out.push({
    key: 'stage', tone: 'green', kicker: 'GELİŞİM DÖNEMİ', title: 'Ürün şu an hangi dönemde?',
    line: f.stage.fromRecord ? f.stage.label : `${f.stage.label} (takvime göre)`,
    tiles: [{ label: 'Dönem', value: f.stage.label, sub: f.stage.fromRecord ? 'saha gözlemine göre' : 'bölgenin olağan takvimine göre' }],
    tips: f.stage.fromRecord ? [] : ['Ayrıntılar bölümünden saha gözlemi girersen dönem senin tarlana göre yazılır'],
    source: 'Son 45 günde saha gözlemi yoksa bölgenin olağan buğday–arpa takvimi kullanılır.',
  });

  if (f.soil && !(cereal && f.stage && f.stage.key !== 'sowing' && f.stage.key !== 'fallow')) {
    const s = evaluateSowing(f.soil, month);
    out.push({
      key: 'sow', tone: 'brown', kicker: 'EKİM ZAMANI', title: 'Toprak ekime hazır mı?', line: s.line,
      tiles: [
        { label: 'Toprak sıcaklığı', value: f.soil.tempC === null ? 'Veri yok' : deg(f.soil.tempC), sub: '6 cm derinlikte' },
        { label: 'Gereken', value: `en az ${deg(f.soil.minC)}`, sub: 'çimlenme için' },
      ],
      tips: f.frostSensitive ? ['Fidesi dona hassastır; ekimden sonraki don tahminine de bak'] : [],
      source: 'Toprak sıcaklığı Open-Meteo modelinden gelir; tarlada termometreyle doğrula.',
    });
  }

  if (f.rain) {
    const r = rainRatio(f);
    out.push({
      key: 'rain', tone: 'blue', kicker: 'SEZON YAĞIŞI', title: 'Tarlaya ne kadar yağmur düştü?',
      line: f.rain.normal === null ? `${mm(f.rain.total)} yağdı`
        : `${mm(f.rain.total)} yağdı, olağanı ${mm(f.rain.normal)}`,
      tiles: [
        { label: `${f.rain.since} beri`, value: mm(f.rain.total) },
        { label: 'Son 10 yıl ortalaması', value: f.rain.normal === null ? 'Hesaplanamadı' : mm(f.rain.normal), sub: 'aynı tarihe kadar' },
      ],
      tips: r !== null && r < 0.7 ? ['Bu sezon olağandan kurak'] : r !== null && r > 1.3 ? ['Bu sezon olağandan yağışlı'] : [],
      source: 'Tarla konumundaki günlük yağış (Open-Meteo). Yağış ölçerle küçük farklar olabilir.',
    });
  }

  const cold = coldest(f.next);
  const limit = cereal && f.stage ? FREEZE_LIMIT[f.stage.key] : f.frostSensitive && f.kind !== 'cereal' ? 0 : null;
  const inField = cereal || (month >= 4 && month <= 10);
  if (cold && limit !== null && inField) out.push({
    key: 'frost', tone: 'violet', kicker: 'DON TEHLİKESİ', title: 'Önümüzdeki hafta don zarar verir mi?',
    line: cold.tmin! <= limit ? `${dayName(cold.date)} gecesi ${deg(cold.tmin!)}, dikkat` : `En soğuk gece ${deg(cold.tmin!)}, tehlike görünmüyor`,
    tiles: [
      { label: 'En soğuk gece', value: deg(cold.tmin!), sub: dayName(cold.date) },
      { label: 'Zarar başlar', value: deg(limit), sub: cereal ? `${f.stage!.label.toLocaleLowerCase('tr-TR')} döneminde` : 'fidede' },
    ],
    tips: cereal && limit === -11 ? ['Kar örtüsü varsa bitki daha soğuğa dayanır'] : [],
    source: cereal ? 'Eşik, bu sıcaklığın yaklaşık iki saat sürmesi içindir (Kansas State Üniversitesi).' : 'Fide dönemi için 0 °C esas alınır.',
  });

  if (f.feed) {
    const day = f.feed.monthsUntil === 0 ? feedingDay(f.next) : null;
    out.push({
      key: 'feed', tone: 'amber', kicker: 'AZOT ZAMANI', title: 'Sıradaki azotu ne zaman vermelisin?',
      line: f.feed.monthsUntil === 0 ? (day ? `${dayName(day.date)} uygun, ardından ${mm(day.rain)} yağmur var` : `Dönemi geldi: ${f.feed.label}`)
        : `${f.feed.label}, yaklaşık ${f.feed.monthsUntil} ay var`,
      tiles: [{ label: 'Sıradaki', value: f.feed.step, sub: f.feed.label }],
      tips: ['Üstten verilen azotu toprağa 6–10 mm yağmur indirir', 'Miktar Özet sekmesindeki Gübre kutusunda'],
      source: 'Dönem gübre takviminden, gün 7 günlük tahminden seçilir.',
    });
  }

  if (cereal && f.stage && f.stage.key !== 'fallow' && f.stage.key !== 'harvest') {
    const spring = springStage(f) && month >= 2 && month <= 6;
    const wet = f.recent?.wetDays ?? null;
    out.push({
      key: 'disease', tone: 'red', kicker: 'HASTALIK VE SÜNE', title: 'Hava hastalığa uygun mu?',
      line: !spring || wet === null ? 'İlkbaharda izlenecek'
        : wet >= WET_LIMIT ? `Son 14 günün ${wet} günü yağışlı, yaprakları kontrol et` : `Son 14 günde ${wet} yağışlı gün, hava kuru`,
      tiles: [
        { label: 'Yağışlı ılık gün', value: wet === null ? 'Veri yok' : `${wet} / 14` },
        { label: 'Son 3 gün ortalaması', value: f.recent?.mean3 == null ? 'Veri yok' : deg(f.recent.mean3), sub: 'süne 15 °C’de tarlaya iner' },
      ],
      tips: [`İzlenecek: ${diseaseName(f)}`, 'Bu kart yalnız havaya bakar, teşhis koymaz'],
      source: 'Bakanlık Hububat Entegre Mücadele Teknik Talimatı.',
    });
  }

  if (f.harvest) out.push({
    key: 'harvest', tone: 'teal', kicker: 'HASAT ZAMANI', title: 'Hasada ne kadar var?',
    line: f.harvest.days === null || f.harvest.days <= 0 ? `Olağan zaman: ${f.harvest.label}`
      : `${f.harvest.days > 60 ? `Yaklaşık ${Math.round(f.harvest.days / 30)} ay` : `Yaklaşık ${f.harvest.days} gün`} var · ${f.harvest.label}`,
    tiles: [{ label: 'Olağan hasat', value: f.harvest.label, sub: 'bölgenin takvimine göre' }],
    tips: ['Kesin günü tane nemi belirler'], source: 'Bölgenin olağan hasat dönemi.',
  });
  return out;
}

export function annualItems(f: AnnualFacts, days: ResultDay[], today: Date, dayName: (iso: string) => string): ResultItem[] {
  const out: ResultItem[] = [];
  const month = today.getMonth() + 1;
  const next = days.length ? days : f.next;
  const cereal = f.kind === 'cereal';
  const name = f.crop;

  // Dönem + gece sıcaklığı
  const limit = cereal && f.stage ? FREEZE_LIMIT[f.stage.key] : f.frostSensitive && month >= 4 && month <= 10 ? 0 : null;
  const cold = coldest(next);
  if (cold && limit !== null && cold.tmin! <= limit) out.push({
    id: `resultfreeze-${cold.date}`, priority: cereal && f.stage!.key === 'tillering' ? 84 : 95, tone: cereal && f.stage!.key === 'tillering' ? 'warning' : 'danger',
    title: `${dayName(cold.date)} gecesi ${deg(cold.tmin!)} bekleniyor; ${cereal ? `${f.stage!.label.toLocaleLowerCase('tr-TR')} döneminde` : 'fidede'} zarar ${deg(limit)} civarında başlar.`,
    action: !cereal ? 'Fideyi örtüyle koru; dikimi don geçene kadar bekletebilirsin.'
      : limit === -11 ? 'Kar örtüsü yoksa çukur yerleri kontrol et; zarar bir hafta sonra yapraktan belli olur.'
        : 'Don gecesinden bir hafta sonra sapı yarıp büyüme noktasına bak.',
  });

  // Azot dönemi + yağış tahmini
  if (f.feed?.monthsUntil === 0 && !/ekim|dikim/i.test(f.feed.step)) {
    const day = feedingDay(next);
    const heavy = next.find((d) => (d.rain ?? 0) > 25);
    if (day) out.push({
      id: 'resultfeed-day', priority: 83, tone: 'info', title: `${name} üst gübresi için uygun gün: ${dayName(day.date)}.`,
      action: `Ardından beklenen ${mm(day.rain)} yağmur gübreyi toprağa indirir.`,
    });
    else if (heavy) out.push({
      id: 'resultfeed-wait', priority: 82, tone: 'warning', title: `${dayName(heavy.date)} ${mm(heavy.rain!)} yağmur bekleniyor; üst gübreyi sonraya bırak.`,
      action: 'Yoğun yağmur azotu yıkar; toprak tava gelince ver.',
    });
    else out.push({
      id: 'resultfeed-dry', priority: 68, tone: 'info', title: `${name} üst gübresi dönemi, ama 7 günde gübreyi indirecek yağmur görünmüyor.`,
      action: f.rainfed ? 'Acele etme; 6 mm ve üstü yağmur görününce ver.' : 'Vereceksen ardından sula.',
    });
  }

  // Yağışlı ve ılık günler + dönem = hastalık havası; sıcaklık + dönem = süne
  if (cereal && springStage(f) && month >= 2 && month <= 6 && f.recent) {
    if (f.recent.wetDays >= WET_LIMIT) out.push({
      id: 'resultdisease-wet', priority: 81, tone: 'warning', title: `Son 14 günün ${f.recent.wetDays} günü yağışlı ve ılıktı; ${diseaseName(f)} için uygun hava.`,
      action: 'Tarlada birkaç yerde alt yaprakları leke ve pas için kontrol et.',
    });
    if (f.recent.mean3 !== null && f.recent.mean3 >= 15) out.push({
      id: 'resultsune-warm', priority: 79, tone: 'info', title: `Hava ${deg(f.recent.mean3)} ortalamaya çıktı; süne kışlaktan tarlaya inebilir.`,
      action: 'Metrekarede süneyi say; mücadele kararı için il müdürlüğünün duyurusunu bekle.',
    });
  }

  // Hasat dönemi + yağış
  if (f.harvest?.days !== null && f.harvest?.days !== undefined && f.harvest.days <= 21 && f.harvest.days > -30 && cereal) {
    const wet = next.find((d) => (d.rain ?? 0) >= 5);
    out.push({
      id: 'resultreap', priority: 85, tone: wet ? 'warning' : 'info',
      title: wet ? `Hasat dönemi yakın ve ${dayName(wet.date)} ${mm(wet.rain!)} yağmur bekleniyor.` : 'Hasat dönemi yakın, 7 gün kuru görünüyor.',
      action: 'Tane nemini ölç; uygunsa biçerdöveri kuru güne ayarla.',
    });
  }

  // Yazlık ürün: toprak sıcaklığı + ekim ayı
  if (f.kind === 'summer' && f.soil?.tempC != null && f.soil.months.includes(month)) {
    const warm = f.soil.tempC >= f.soil.minC;
    const frost = f.frostSensitive && next.some((d) => d.tmin !== null && d.tmin <= 0);
    out.push({
      id: `resultsow-${warm ? 'ok' : 'cold'}`, priority: 80, tone: 'info',
      title: `Toprak ${deg(f.soil.tempC)}; ${name.toLocaleLowerCase('tr-TR')} için en az ${deg(f.soil.minC)} gerekir.`,
      action: !warm ? 'Toprak henüz soğuk, ekim için bekle.' : frost ? 'Sıcaklık yeterli ama don bekleniyor; birkaç gün bekle.' : 'Sıcaklık yeterli; toprak tavındaysa ekebilirsin.',
    });
  }

  // Sezon yağışı, olağanla karşılaştırma
  const r = rainRatio(f);
  if (f.rain && f.rain.normal !== null) {
    const odd = r !== null && (r < 0.7 || r > 1.3);
    out.push({
      id: `resultrain-${r !== null && r < 0.7 ? 'dry' : r !== null && r > 1.3 ? 'wet' : 'normal'}`, priority: odd ? 77 : 71, tone: r !== null && r < 0.7 ? 'warning' : 'info',
      title: `${f.rain.since} beri ${mm(f.rain.total)} yağdı; son 10 yılın ortalaması ${mm(f.rain.normal)}.`,
      action: r !== null && r < 0.7 ? (f.rainfed ? 'Olağandan kurak; üst gübre miktarını yağışa göre gözden geçir.' : 'Olağandan kurak; sulama hazırlığını erken yap.')
        : r !== null && r > 1.3 ? 'Olağandan yağışlı; su biriken yerleri ve sararmayı kontrol et.' : 'Yağış olağan seyrinde.',
    });
  }
  return out.sort((a, b) => b.priority - a.priority);
}
