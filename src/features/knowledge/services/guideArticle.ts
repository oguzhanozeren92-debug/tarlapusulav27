// Kart içeriğinin ekrandaki düzeni: kısa özet, rakamlar ve renkli bölümler.
export type SectionKind = 'why' | 'look' | 'when' | 'steps' | 'do' | 'avoid';
export type GuideSection<P = string> = { kind: SectionKind; title?: string; items: string[]; photos?: Array<[P, string]>; small?: boolean };
export type GuideArticleData<P = string> = { short: string; numbers?: Array<[value: string, label: string]>; sections: GuideSection<P>[]; note?: string };
export const SECTION_TITLE: Record<SectionKind, string> = {
  why: 'Neden önemli?', look: 'Nasıl tanırsın?', when: 'Ne zaman bak?', steps: 'Adım adım', do: 'Ne yapmalı?', avoid: 'Bunları yapma',
};
type Raw = Partial<Record<'quick_answer' | 'why_it_matters' | 'source_limits' | 'turkey_note', string | null>
  & Record<'what_to_look_for' | 'when_to_check' | 'field_check_steps' | 'decision_rules' | 'management_steps' | 'prevention' | 'common_mistakes' | 'avoid', string[] | null>>;

const key = (v: string) => v.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sentences = (v: string) => v.replace(/\s+/g, ' ').trim().match(/[^.!?]+(?:[.!?]+(?!\s|$)[^.!?]*)*[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
/** İlk cümleler; en çok ~220 karakter. */
export function shorten(text: string, max = 220): string {
  let out = ''; for (const s of sentences(text)) { if (out && (out + s).length > max) break; out += (out ? ' ' : '') + s; } return out;
}

/** Yeni yayınlanan kartlar için: yapay zekâ taslağındaki alanları tekrarsız bölümlere ayırır. */
export function articleFromGuide(guide: Raw | null | undefined, fallback: { summary: string; body: string }): GuideArticleData {
  const seen = new Set<string>();
  const pick = (max: number, ...lists: Array<string[] | null | undefined>) => {
    const out: string[] = [];
    for (const raw of lists.flatMap((l) => l ?? [])) {
      const text = String(raw ?? '').trim(); const k = key(text);
      if (!k || seen.has(k) || out.length >= max) continue;
      seen.add(k); out.push(text.replace(/[.;]$/, ''));
    }
    return out;
  };
  const sections: GuideSection[] = [];
  const add = (kind: SectionKind, items: string[], title?: string) => { if (items.length) sections.push({ kind, items, title }); };
  if (guide?.why_it_matters) add('why', [shorten(guide.why_it_matters)]);
  add('look', pick(4, guide?.what_to_look_for));
  add('when', pick(3, guide?.when_to_check));
  add('steps', pick(5, guide?.field_check_steps));
  add('do', pick(5, guide?.management_steps, guide?.decision_rules, guide?.prevention));
  add('avoid', pick(4, guide?.avoid, guide?.common_mistakes));
  const short = shorten(guide?.quick_answer || fallback.summary || fallback.body);
  if (!sections.length) {
    // Yapısız metin: özette geçen cümleler tekrarlanmaz, kalan metin kısa maddelere bölünür.
    const used = key(short); const rest = sentences(fallback.body).filter((s) => !used.includes(key(s)));
    if (rest.length) sections.push({ kind: 'why', title: 'Bilmen gerekenler', items: rest.slice(0, 8) });
  }
  return { short, sections, note: guide?.source_limits || undefined };
}
