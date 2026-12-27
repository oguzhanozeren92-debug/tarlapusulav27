// Bilgi Rehberi'nin üst konuları. Kartın veritabanındaki kategorisi dağınık yazılabildiği için
// ("Hastalık", "Bitki Koruma", "Zararlı"...) üst konu başlık + kategoriden bulunur.
export type CoverName = 'badem' | 'camur' | 'domates' | 'domatesyaprak' | 'don' | 'elma' | 'findik' | 'firtina' | 'gubre' | 'hasat' | 'ilaclama' | 'kiraz'
  | 'kirazcicek' | 'kirazsinegi' | 'munavebe' | 'numune' | 'sera' | 'sulama' | 'toprak' | 'turuncgil' | 'ugurbocegi' | 'yabanciot';
export type GuideText = { title: string; category: string };
type Sub = { name: string; cover: CoverName; test: RegExp };
export type GuideTopic = { id: string; name: string; cover: CoverName; subs: Sub[] };

const fold = (v: string) => v.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

/** Sıra önemlidir: ilk uyan alt başlık alınır. */
export const GUIDE_TOPICS: GuideTopic[] = [
  { id: 'iklim', name: 'İklim ve Don', cover: 'don', subs: [
    { name: 'Don ve soğuk', cover: 'don', test: /\bdon\b|soguk|kirag/ },
    { name: 'Kuraklık ve sıcak', cover: 'firtina', test: /kurak|sicak stres|asiri sicak/ },
    { name: 'Hava riski', cover: 'firtina', test: /iklim|dolu\b|firtina/ },
  ] },
  { id: 'ot', name: 'Yabancı Ot', cover: 'yabanciot', subs: [{ name: 'Yabancı ot mücadelesi', cover: 'ilaclama', test: /herbisit|yabanci ot|\bot (yonetimi|mucadele|ilac)/ }] },
  { id: 'yetistirme', name: 'Yetiştirme', cover: 'badem', subs: [
    { name: 'Çiçek ve tozlaşma', cover: 'badem', test: /tozlas|dollen|polinas/ },
    { name: 'Ekim ve ekim nöbeti', cover: 'munavebe', test: /munavebe|ekim nobeti|ekim zamani|\bekim\b|dikim|fidan|cesit secimi/ },
    { name: 'Budama ve bakım', cover: 'elma', test: /budama|seyreltme|asilama|bahce bakimi/ },
  ] },
  { id: 'hasat', name: 'Hasat ve Depolama', cover: 'hasat', subs: [{ name: 'Hasat sonrası', cover: 'findik', test: /harman|kurutma|depolama|hasat sonrasi/ }] },
  { id: 'toprak', name: 'Toprak ve Gübre', cover: 'toprak', subs: [
    { name: 'Gübreleme', cover: 'gubre', test: /gubre|azot|fosfor|potasyum/ },
    { name: 'Toprak', cover: 'numune', test: /toprak/ },
    { name: 'Bitki besleme', cover: 'gubre', test: /besleme|besin/ },
  ] },
  { id: 'sulama', name: 'Sulama', cover: 'sulama', subs: [{ name: 'Sulama', cover: 'sulama', test: /sulama|damla/ }] },
  { id: 'koruma', name: 'Hastalık ve Zararlılar', cover: 'domatesyaprak', subs: [
    { name: 'Biyolojik mücadele', cover: 'ugurbocegi', test: /biyolojik mucadele|dogal dusman|faydali/ },
    { name: 'Zararlılar', cover: 'kirazsinegi', test: /zararli izleme|sinegi|bocek|tuzak|\bzararli\b|\bbit|kurt|tirtil|entegre mucadele|akar/ },
    { name: 'Hastalıklar', cover: 'domatesyaprak', test: /hastalik|virus|yaniklik|pas\b|kulleme|mildiyo|mantar|bakteri|koruma|zararli/ },
  ] },
];
const OTHER: GuideTopic = { id: 'diger', name: 'Diğer Bilgiler', cover: 'munavebe', subs: [{ name: 'Genel', cover: 'munavebe', test: /./ }] };
/** Ana ekrandaki sıra: çiftçinin en çok baktığı üstte. */
export const TOPIC_ORDER = ['koruma', 'toprak', 'sulama', 'ot', 'iklim', 'yetistirme', 'hasat', 'diger'];

export function placeGuide(card: GuideText): { topic: GuideTopic; sub: Sub } {
  // Önce başlık: kategori yanlış yazılmış olsa da konu başlıktan anlaşılır.
  for (const text of [fold(card.title), fold(card.category)]) for (const topic of GUIDE_TOPICS) {
    const sub = topic.subs.find((s) => s.test.test(text)); if (sub) return { topic, sub };
  }
  return { topic: OTHER, sub: OTHER.subs[0] };
}

/** Elle seçilmiş kapaklar; başlıktaki konuya bakar. */
const PICKED: Array<[RegExp, CoverName]> = [
  [/badem.*tozlas/, 'badem'], [/erken yaniklik/, 'domatesyaprak'], [/tobrfv|domates.*virus/, 'domates'], [/kiraz sinegi/, 'kiraz'],
  [/kiraz.*cicek/, 'kirazcicek'], [/kiraz.*sulama/, 'sulama'], [/kiraz/, 'kiraz'], [/turuncgil|portakal|limon|mandalina/, 'turuncgil'], [/dogal dusman/, 'ugurbocegi'], [/elma/, 'elma'],
  [/findik/, 'findik'], [/ortualti|sera/, 'sera'], [/islak toprak|sikisma/, 'camur'], [/toprak numune/, 'numune'], [/gubre/, 'gubre'],
  [/munavebe/, 'munavebe'], [/herbisit/, 'ilaclama'], [/\bdon\b|soguk/, 'don'],
];
export const pickedCover = (title: string): CoverName | null => PICKED.find(([re]) => re.test(fold(title)))?.[1] ?? null;
