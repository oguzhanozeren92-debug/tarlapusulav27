// Piyasa ekranının hesabı: ham borsa, motorin ve gübre kayıtlarını okunur ve doğru hale getirir.
import type { MarketCropPrice, MarketFertilizerPrice, MarketFuelPrice } from '../../services/marketPricesService';

const DAY = 86_400_000;
const ms = (value: string) => new Date(value).getTime();
export const median = (list: number[]) => {
  if (!list.length) return NaN;
  const s = [...list].sort((a, b) => a - b); const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const CP1252: Record<string, number> = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
/** "BUÄ\u009eDAY" gibi iki kez kodlanmış Türkçe harfleri düzeltir. */
export function repairText(value: unknown): string {
  const text = String(value ?? '');
  if (!/[ÃÄÅ]/.test(text)) return text;
  const bytes: number[] = [];
  for (const ch of text) { const code = CP1252[ch] ?? ch.charCodeAt(0); if (code > 255) return text; bytes.push(code); }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)); } catch { return text; }
}
export const fold = (value: unknown) => repairText(value).toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/i̇/g, 'i')
  .replace(/[^a-z0-9]+/g, ' ').trim();
export const titleTr = (value: unknown) => repairText(value).replace(/\*+/g, '').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim()
  .toLocaleLowerCase('tr-TR').replace(/(\d)\s*\.\s*(derece|grup)/g, '$1. $2')
  .replace(/(^|[\s(/-])([a-zçğıöşü])/g, (_m, p: string, l: string) => p + l.toLocaleUpperCase('tr-TR')).replace(/(\d\. )(Derece|Grup)/g, (_m, n: string, w: string) => n + w.toLocaleLowerCase('tr-TR'));

export type CropGroup = 'tahil' | 'bakliyat' | 'yagli' | 'meyve' | 'hayvan' | 'diger';
export const GROUP_LABELS: Record<CropGroup, string> = { tahil: 'Tahıl', bakliyat: 'Bakliyat', yagli: 'Yağlı tohum', meyve: 'Meyve ve kuruyemiş', hayvan: 'Hayvancılık', diger: 'Diğer' };
export type PhotoKey = 'bugday' | 'hasat' | 'kabayem' | 'arpa' | 'misir' | 'yulaf' | 'celtik' | 'aycicek' | 'nohut' | 'mercimek' | 'fasulye' | 'fistik' | 'badem' | 'ceviz' | 'findik' | 'incir' | 'uzum' | 'zeytin' | 'zeytinyagi' | 'inek' | 'et' | 'koyun' | 'pamuk' | 'patates' | 'cuval';
type Family = { id: string; label: string; group: CropGroup; photo: PhotoKey; test: RegExp; drop?: RegExp; main?: RegExp };
const FAMILIES: Family[] = [
  { id: 'yemlikbugday', label: 'Yemlik buğday', group: 'tahil', photo: 'hasat', test: /^bugday yemlik/, drop: /^Buğday Yemlik\s*/ },
  { id: 'makarnalik', label: 'Makarnalık buğday', group: 'tahil', photo: 'bugday', test: /^bugday.*durum/, drop: /^Buğday\s*/ },
  { id: 'bugday', label: 'Ekmeklik buğday', group: 'tahil', photo: 'bugday', test: /^bugday/, drop: /^Buğday( Ekmeklik)?\s*/ },
  { id: 'arpa', label: 'Arpa', group: 'tahil', photo: 'arpa', test: /^arpa/, drop: /^Arpa\s*/ },
  { id: 'misir', label: 'Mısır', group: 'tahil', photo: 'misir', test: /^misir/, drop: /^Mısır\s*/ },
  { id: 'yulaf', label: 'Yulaf', group: 'tahil', photo: 'yulaf', test: /^yulaf/, drop: /^Yulaf\s*/ },
  { id: 'cavdar', label: 'Çavdar', group: 'tahil', photo: 'hasat', test: /^cavdar/, drop: /^Çavdar\s*/ },
  { id: 'celtik', label: 'Çeltik', group: 'tahil', photo: 'celtik', test: /^celtik/, drop: /^Çeltik\s*/ },
  { id: 'nohut', label: 'Nohut', group: 'bakliyat', photo: 'nohut', test: /^nohut/, drop: /^Nohut\s*/ },
  { id: 'mercimek', label: 'Mercimek', group: 'bakliyat', photo: 'mercimek', test: /^mercimek/, drop: /^Mercimek\s*/, main: /kabuklu/ },
  { id: 'fasulye', label: 'Kuru fasulye', group: 'bakliyat', photo: 'fasulye', test: /fasulye/, drop: /^(K\.|Kuru )\s*Fasulye\s*/i },
  { id: 'aycicegi', label: 'Ayçiçeği', group: 'yagli', photo: 'aycicek', test: /^aycicegi/, drop: /^Ayçiçeği\s*/ },
  { id: 'pamuk', label: 'Pamuk', group: 'yagli', photo: 'pamuk', test: /^pamuk/, drop: /^Pamuk\s*/ },
  { id: 'fistik', label: 'Antep fıstığı', group: 'meyve', photo: 'fistik', test: /antep fistigi/, drop: /^Antep Fıstığı\s*/, main: /kabuklu/ },
  { id: 'badem', label: 'Badem', group: 'meyve', photo: 'badem', test: /^badem/, drop: /^Badem\s*/ },
  { id: 'ceviz', label: 'Ceviz', group: 'meyve', photo: 'ceviz', test: /^ceviz/, drop: /^Ceviz\s*/, main: /kabuklu/ },
  { id: 'findik', label: 'Fındık', group: 'meyve', photo: 'findik', test: /^findik/, drop: /^Fındık\s*/, main: /kabuklu/ },
  { id: 'incir', label: 'Kuru incir', group: 'meyve', photo: 'incir', test: /^incir/, drop: /^İncir Kuru\s*/, main: /naturel/ },
  { id: 'uzum', label: 'Kuru üzüm', group: 'meyve', photo: 'uzum', test: /uzum/, drop: /^(Üzüm Kuru|Kuru Üzüm)\s*/ },
  { id: 'zeytinyagi', label: 'Zeytinyağı', group: 'meyve', photo: 'zeytinyagi', test: /^zeytin ?yagi/, drop: /^Zeytin ?[Yy]ağı\s*/, main: /sizma/ },
  { id: 'zeytin', label: 'Zeytin', group: 'meyve', photo: 'zeytin', test: /^zeytin/, drop: /^Zeytin\s*/, main: /^zeytin yaglik/ },
  { id: 'danaeti', label: 'Dana eti', group: 'hayvan', photo: 'et', test: /^dana eti/, drop: /^Dana Eti\s*/, main: /karkas/ },
  { id: 'kuzueti', label: 'Kuzu eti', group: 'hayvan', photo: 'et', test: /^(kuzu eti|et )/, drop: /^Kuzu Eti\s*/, main: /karkas/ },
  { id: 'dana', label: 'Büyükbaş (canlı)', group: 'hayvan', photo: 'inek', test: /^(dana|duve|inek|manda)$/, main: /^dana/ },
  { id: 'kuzu', label: 'Küçükbaş (canlı)', group: 'hayvan', photo: 'koyun', test: /^(ot kuzusu|sut kuzusu|koyun|keci|oglak)$/, main: /^ot kuzusu/ },
  { id: 'patates', label: 'Patates', group: 'diger', photo: 'patates', test: /^patates/, drop: /^Patates\s*/ },
];
const familyOf = (key: string): Family => FAMILIES.find((f) => f.test.test(key)) ?? { id: key, label: '', group: 'diger', photo: 'cuval', test: /./ };
/** Tarladaki ürün adından piyasa ürünü: "Buğday" → ekmeklik, "Fıstık" → Antep fıstığı. */
export function familyIdOfCrop(crop: unknown): string | null {
  const key = fold(crop); if (!key) return null;
  if (/makarnalik/.test(key)) return 'makarnalik';
  return FAMILIES.find((f) => f.group !== 'hayvan' && f.id !== 'zeytinyagi' && f.test.test(key))?.id ?? (/antep|^fistik$/.test(key) ? 'fistik' : null);
}

/** Borsaların doğru yazımı ve merkez konumu. Kaynakta konum olmadığı için uzaklık buradan hesaplanır. */
const EXCHANGES: Array<[string, string, number, number]> = [
  ['eregli konya', 'Ereğli (Konya)', 37.51, 34.05], ['karapinar', 'Karapınar', 37.72, 33.55], ['aksehir', 'Akşehir', 38.36, 31.42], ['ilgin', 'Ilgın', 38.28, 31.91],
  ['konya', 'Konya', 37.87, 32.48], ['adana', 'Adana', 37.0, 35.32], ['alaca', 'Alaca', 40.17, 34.84], ['ankara', 'Ankara', 39.93, 32.85], ['aydin', 'Aydın', 37.84, 27.84],
  ['bandirma', 'Bandırma', 40.35, 27.97], ['biga', 'Biga', 40.23, 27.24], ['corum', 'Çorum', 40.55, 34.95], ['edirne', 'Edirne', 41.68, 26.56], ['edremit', 'Edremit', 39.6, 27.02],
  ['eskisehir', 'Eskişehir', 39.78, 30.52], ['gaziantep', 'Gaziantep', 37.07, 37.38], ['kutahya', 'Kütahya', 39.42, 29.98], ['nazilli', 'Nazilli', 37.91, 28.32], ['nevsehir', 'Nevşehir', 38.62, 34.71],
  ['ordu', 'Ordu', 40.98, 37.88], ['sungurlu', 'Sungurlu', 40.17, 34.37], ['uzunkopru', 'Uzunköprü', 41.27, 26.69], ['sanliurfa', 'Şanlıurfa', 37.16, 38.79], ['diyarbakir', 'Diyarbakır', 37.91, 40.23],
  ['mardin', 'Mardin', 37.31, 40.74], ['izmir', 'İzmir', 38.42, 27.14], ['manisa', 'Manisa', 38.61, 27.43], ['balikesir', 'Balıkesir', 39.65, 27.89], ['bursa', 'Bursa', 40.18, 29.06], ['mersin', 'Mersin', 36.8, 34.63],
  ['malatya', 'Malatya', 38.35, 38.31], ['elazig', 'Elazığ', 38.67, 39.22], ['samsun', 'Samsun', 41.29, 36.33], ['tekirdag', 'Tekirdağ', 40.98, 27.51], ['kirklareli', 'Kırklareli', 41.73, 27.22], ['luleburgaz', 'Lüleburgaz', 41.41, 27.36],
  ['polatli', 'Polatlı', 39.58, 32.15], ['yozgat', 'Yozgat', 39.82, 34.81], ['kirsehir', 'Kırşehir', 39.15, 34.16], ['kayseri', 'Kayseri', 38.73, 35.49], ['sivas', 'Sivas', 39.75, 37.02], ['aksaray', 'Aksaray', 38.37, 34.03], ['giresun', 'Giresun', 40.91, 38.39], ['trabzon', 'Trabzon', 41.0, 39.72],
];
export function exchangeOf(name: string): { label: string; lat: number | null; lng: number | null } {
  const key = fold(name).replace(/ ?ticaret borsasi$/, '');
  const hit = EXCHANGES.find(([k]) => key === k || key.startsWith(`${k} `));
  return hit ? { label: hit[1], lat: hit[2], lng: hit[3] } : { label: titleTr(name).replace(/ Ticaret Borsas[ıi]$/i, ''), lat: null, lng: null };
}
export function kmBetween(a: { lat?: number | null; lng?: number | null }, b: { lat?: number | null; lng?: number | null }): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const r = Math.PI / 180; const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(x)));
}

export type Exchange = { name: string; price: number; min: number; max: number; date: string; km: number | null };
export type Point = { date: string; price: number };
export type Variety = { key: string; name: string; label: string; price: number; change: number | null; date: string; exchanges: Exchange[]; trend: Point[]; count: number };
export type CropCard = { id: string; label: string; group: CropGroup; photo: PhotoKey; main: Variety; varieties: Variety[] };

function varietyOf(rows: MarketCropPrice[], label: string, here: { lat?: number | null; lng?: number | null }): Variety | null {
  const typical = median(rows.map((r) => r.avgPrice));
  // Bir hane kaymış girişler (inek 16 TL/kg gibi) sonucu bozmasın.
  const clean = rows.filter((r) => r.date && r.avgPrice > typical * 0.35 && r.avgPrice < typical * 2.8);
  if (!clean.length) return null;
  const byName = new Map<string, MarketCropPrice[]>();
  for (const r of clean) { const n = exchangeOf(r.marketName).label; byName.set(n, [...(byName.get(n) ?? []), r]); }
  const newest = Math.max(...clean.map((r) => ms(r.date)));
  const ratios: number[] = [];
  const exchanges = [...byName].map(([name, list]) => {
    list.sort((a, b) => ms(b.date) - ms(a.date));
    const last = ms(list[0].date);
    const recent = list.filter((r) => last - ms(r.date) <= 14 * DAY); const older = list.filter((r) => last - ms(r.date) > 14 * DAY && last - ms(r.date) <= 45 * DAY);
    const price = median(recent.map((r) => r.avgPrice));
    if (older.length >= 2 && recent.length >= 2 && newest - last <= 30 * DAY) ratios.push(price / median(older.map((r) => r.avgPrice)) - 1);
    return { name, price: list[0].avgPrice, typical: price, min: Math.min(list[0].minPrice, list[0].avgPrice), max: Math.max(list[0].maxPrice, list[0].avgPrice), date: list[0].date, km: kmBetween(here, exchangeOf(list[0].marketName)) };
  });
  const current = exchanges.filter((e) => newest - ms(e.date) <= 30 * DAY);
  const weeks = new Map<number, number[]>();
  for (const r of clean) { const w = Math.floor((newest - ms(r.date)) / (7 * DAY)); if (w < 12) weeks.set(w, [...(weeks.get(w) ?? []), r.avgPrice]); }
  return {
    key: fold(rows[0].product), name: titleTr(rows[0].product), label, price: median(current.map((e) => e.typical)),
    change: ratios.length ? median(ratios) * 100 : null, date: new Date(newest).toISOString(),
    exchanges: exchanges.map(({ typical: _t, ...e }) => e).sort((a, b) => Number(newest - ms(a.date) > 45 * DAY) - Number(newest - ms(b.date) > 45 * DAY) || (a.km ?? 9999) - (b.km ?? 9999) || ms(b.date) - ms(a.date)),
    trend: [...weeks].sort((a, b) => b[0] - a[0]).map(([w, list]) => ({ date: new Date(newest - w * 7 * DAY).toISOString(), price: median(list) })), count: clean.length,
  };
}

export function buildCropCards(rows: MarketCropPrice[], here: { lat?: number | null; lng?: number | null } = {}): CropCard[] {
  const groups = new Map<string, MarketCropPrice[]>();
  for (const r of rows) {
    const key = fold(r.product);
    if (!key || /bugday unu/.test(key)) continue; // un, 50 kg'lık çuval fiyatıyla giriliyor
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const cards = new Map<string, { family: Family; list: Variety[] }>();
  for (const [key, list] of groups) {
    const family = familyOf(key); const name = titleTr(list[0].product);
    const label = (family.drop ? name.replace(family.drop, '') : family.label ? name : '').replace(/^\((.*)\)$/, '$1').trim();
    const variety = varietyOf(list, label ? label.charAt(0).toLocaleUpperCase('tr-TR') + label.slice(1) : 'Genel', here); if (!variety) continue;
    const card = cards.get(family.id) ?? { family, list: [] }; card.list.push(variety); cards.set(family.id, card);
  }
  return [...cards.values()].map(({ family, list }) => {
    const newest = Math.max(...list.map((v) => ms(v.date)));
    const score = (v: Variety) => (family.main?.test(v.key) ? 10_000 : 0) + (newest - ms(v.date) <= 30 * DAY ? 5_000 : 0) + v.count;
    const varieties = list.sort((a, b) => score(b) - score(a));
    return { id: family.id, label: family.label || varieties[0].name, group: family.group, photo: family.photo, main: varieties[0], varieties };
  }).sort((a, b) => a.label.localeCompare(b.label, 'tr'));
}

export type FuelView = { city: string; price: number; min: number; max: number; date: string; change: number | null; brands: Array<{ name: string; price: number; date: string }>; trend: Point[] };
/** İlin motorin fiyatı: her markanın son kaydı; hatalı girişler (ortancadan %12'den fazla sapan) dışarıda. */
export function buildFuel(rows: MarketFuelPrice[]): FuelView[] {
  const byCity = new Map<string, MarketFuelPrice[]>();
  for (const r of rows) if (r.date && r.price > 0) byCity.set(fold(r.city), [...(byCity.get(fold(r.city)) ?? []), r]);
  return [...byCity.values()].map((list) => {
    const newest = Math.max(...list.map((r) => ms(r.date)));
    const last = new Map<string, MarketFuelPrice>();
    for (const r of list) if (newest - ms(r.date) <= 10 * DAY && (!last.has(r.brand) || ms(r.date) > ms(last.get(r.brand)!.date))) last.set(r.brand, r);
    const mid = median([...last.values()].map((r) => r.price));
    const brands = [...last.values()].filter((r) => Math.abs(r.price / mid - 1) <= 0.12).map((r) => ({ name: titleTr(r.brand), price: r.price, date: r.date })).sort((a, b) => a.price - b.price);
    const days = new Map<string, number[]>();
    for (const r of list) days.set(r.date.slice(0, 10), [...(days.get(r.date.slice(0, 10)) ?? []), r.price]);
    const trend = [...days].filter(([, p]) => p.length >= 3).sort((a, b) => a[0].localeCompare(b[0])).slice(-45).map(([date, p]) => ({ date, price: median(p) }));
    const month = trend.filter((t) => newest - ms(t.date) >= 25 * DAY).at(-1);
    return { city: titleTr(list[0].city), price: mid, min: brands[0]?.price ?? mid, max: brands.at(-1)?.price ?? mid, date: new Date(newest).toISOString(), change: month ? (mid / month.price - 1) * 100 : null, brands, trend };
  }).sort((a, b) => a.city.localeCompare(b.city, 'tr'));
}

const NITROGEN: Array<[RegExp, number]> = [[/^ure/, 0.46], [/amonyum nitrat 26/, 0.26], [/amonyum sulfat 21/, 0.21]];
export type FertilizerView = { id: string; name: string; ton: number; bag: number; date: string; change: number | null; nitrogenKg: number | null };
export function buildFertilizers(rows: MarketFertilizerPrice[]): FertilizerView[] {
  const by = new Map<string, MarketFertilizerPrice[]>();
  for (const r of rows) by.set(fold(r.product), [...(by.get(fold(r.product)) ?? []), r]);
  return [...by].map(([key, list]) => {
    list.sort((a, b) => ms(b.date) - ms(a.date)); const [now, before] = list; const n = NITROGEN.find(([re]) => re.test(key))?.[1];
    return { id: key, name: key === 'ure' ? 'Üre' : key === 'dap' ? 'DAP' : now.product, ton: now.price, bag: now.price / 20, date: now.date, change: before ? (now.price / before.price - 1) * 100 : null, nitrogenKg: n ? now.price / (n * 1000) : null };
  }).sort((a, b) => a.bag - b.bag);
}

export type PriceAlarm = { id: string; product: string; targetPrice: number; triggeredAt?: string | null; currentPrice?: number };
/** Hedefe ulaşan ve daha önce haber verilmemiş alarmlar. */
export const reachedAlarms = (alarms: PriceAlarm[], cards: CropCard[]) => alarms.flatMap((alarm) => {
  const v = cards.flatMap((c) => c.varieties).find((x) => x.key === fold(alarm.product));
  return v && !alarm.triggeredAt && Number(alarm.targetPrice) > 0 && v.price >= Number(alarm.targetPrice) ? [{ alarm, price: v.price, date: v.date, name: v.name }] : [];
});
