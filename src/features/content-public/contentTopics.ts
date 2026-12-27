// Görseli olmayan yeni içerik için başlıktan konu fotoğrafı.
import type { ContentCover } from './contentCovers';
const fold = (v: string) => v.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
const RULES: Array<[RegExp, ContentCover]> = [
  [/enginar/, 'enginar'], [/pamuk/, 'pamuk'], [/findik/, 'findik'], [/badem/, 'badem'], [/patates/, 'patates'], [/domates/, 'domates'], [/\bnar\b/, 'nar'], [/elma/, 'elma'], [/kiraz/, 'kiraz'],
  [/uzum|\bbag(lar|ci)?/, 'uzum'], [/incir/, 'incir'], [/\bcay\b|caykur/, 'cay'], [/mandalina|limon|narenciye|portakal|turuncgil/, 'portakal'], [/seker pancari|melas|turkseker/, 'pancar'], [/soya/, 'soya'], [/misir/, 'misir'],
  [/bugday|arpa|hububat|tahil/, 'bugday'], [/\bsut\b|inek|sigir|peynir/, 'inek'], [/yonca|korunga|yem\b/, 'kabayem'], [/drone|\biha\b/, 'drone'], [/yapay zeka|robot/, 'telefon'], [/ihracat|ithalat|liman/, 'liman'],
  [/sulama/, 'sulama'], [/kurak|sicaklik/, 'kuraklik'], [/gubre/, 'gubre'], [/toprak/, 'toprakel'], [/tarla|arazi|parsel/, 'parsel'], [/hasat|verim/, 'hasat'],
];
export const topicCover = (title: string): ContentCover => RULES.find(([re]) => re.test(fold(title)))?.[1] ?? 'parsel';
