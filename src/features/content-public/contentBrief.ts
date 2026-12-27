// Kısa hal: elle düzenlenmişse o, değilse içeriğin kendi alanlarından otomatik.
import { shorten } from '../knowledge/services/guideArticle';
import { NEWS_BRIEFS, PAPER_BRIEFS } from './contentBriefs';
import type { ContentCover } from './contentCovers';

type Source = {
  id: string; title: string; excerpt: string | null; body: string | null; content_subtype: string | null;
  structured_body: { detail?: { lead?: string | null; what_happened?: string | null; where_when?: string | null } | null; findings?: string[] | null; practical_takeaway?: string | null } | null;
};
export type ContentBrief = { title: string; short: string; points: string[]; material: string; farmer: string; cover: ContentCover | null };

/** "Kaynak bu bilgiyi vermiyor" gibi boş cümleler özete girmez. */
const empty = /belirtilme|belirtmiyor|verilme|vermiyor|yer almıyor|kaynakta yok|bilgi içeriyor|doğrulanam|detay sağlan/i;
const clean = (text: string | null | undefined) => String(text ?? '').split(/(?<=[.!?…])\s+/).filter((s) => s && !empty.test(s)).join(' ');

export function briefOf(item: Source): ContentBrief {
  const key = item.id.slice(0, 8); const paper = item.content_subtype === 'article';
  const len = String(item.body ?? '').length;
  const p = paper ? PAPER_BRIEFS[key] : undefined; const n = paper ? undefined : NEWS_BRIEFS[key];
  if (p && p.len === len) return { title: p.title ?? item.title, short: p.short, points: p.result, material: p.material, farmer: p.farmer ?? '', cover: p.cover ?? null };
  if (n && n.len === len) return { title: n.title ?? item.title, short: n.short, points: n.points ?? [], material: '', farmer: '', cover: n.cover ?? null };
  const s = item.structured_body; const d = s?.detail;
  const lead = clean(item.excerpt) || clean(d?.lead) || clean(item.body) || item.title;
  return {
    title: item.title, short: shorten(lead, 260),
    points: (s?.findings ?? []).map((f) => String(f).trim()).filter((f) => f && !empty.test(f)).slice(0, 4).map((f) => shorten(f, 160)),
    material: paper ? shorten(clean(d?.where_when) || clean(d?.what_happened), 220) : '',
    farmer: paper ? shorten(clean(s?.practical_takeaway), 220) : '', cover: null,
  };
}

const TOPIC_LABELS: Record<string, string> = {
  'iklim-riski': 'İklim riski', yetistiricilik: 'Yetiştiricilik', 'destek-mevzuat': 'Destek ve mevzuat', 'bitki-besleme': 'Bitki besleme',
  'verim-kalite': 'Verim ve kalite', 'arazi-yonetimi': 'Arazi yönetimi', 'hastalik-zararli': 'Hastalık ve zararlı', 'tarım-ekonomisi': 'Tarım ekonomisi',
};
/** "iklim-riski" gibi ham etiketleri okunur yapar. */
export function topicLabel(raw: string): string {
  const text = TOPIC_LABELS[raw] ?? raw.replace(/-/g, ' ');
  return text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);
}
/** Yer: ilk iki parça yeter; "kaynak belirtmiyor" ve İngilizce kalmış metinler gösterilmez. */
export function placeLabel(raw: string | null | undefined): string {
  const text = String(raw ?? '').replace(/\s*\([^)]*\)/g, '').trim();
  if (!text || /belirt|kaynak|orchard|laborator|not specified|unknown/i.test(text)) return '';
  return text.split(',').slice(0, 2).join(',').trim();
}
