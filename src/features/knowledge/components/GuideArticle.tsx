// Bilgi kartının içi: özet, rakamlar ve fotoğrafı kendi yerinde duran renkli bölümler.
import { CalendarClock, ChevronDown, CircleAlert, Eye, Hand, Info, ListChecks, ThumbsUp } from 'lucide-react';
import { GUIDE_PHOTOS, type PhotoName } from '../data/guidePhotos';
import { SECTION_TITLE, type GuideArticleData, type SectionKind } from '../services/guideArticle';
import './GuideArticle.css';

const ICON: Record<SectionKind, typeof Eye> = { why: CircleAlert, look: Eye, when: CalendarClock, steps: ListChecks, do: ThumbsUp, avoid: Hand };
type Extra = { src: string; caption: string };

export default function GuideArticle({ article, extra = [] }: { article: GuideArticleData; extra?: Extra[] }) {
  const lookAt = Math.max(0, article.sections.findIndex((s) => s.kind === 'look'));
  const used = [...new Set(article.sections.flatMap((s) => s.photos?.map(([name]) => name) ?? []))]
    .map((name) => GUIDE_PHOTOS[name as PhotoName]).filter((p): p is { src: string; credit: string; page: string } => Boolean(p && 'credit' in p && p.credit));
  return (
    <div className="tp-ga">
      <p className="tp-ga-short">{article.short}</p>
      {article.numbers?.length ? (
        <dl className="tp-ga-nums">{article.numbers.map(([value, label]) => <div key={label}><dd>{value}</dd><dt>{label}</dt></div>)}</dl>
      ) : null}
      {article.sections.map((s, i) => {
        const Icon = ICON[s.kind]; const List = s.kind === 'steps' ? 'ol' : 'ul';
        const photos = [
          ...(s.photos ?? []).flatMap(([name, caption]) => { const p = GUIDE_PHOTOS[name as PhotoName]; return p ? [{ src: p.src, caption }] : []; }),
          ...(i === lookAt ? extra : []),
        ];
        return (
          <div key={`${s.kind}-${i}`} className={`tp-ga-sec is-${s.kind}`}>
            <h3><span aria-hidden="true"><Icon size={19} strokeWidth={2.3} /></span>{s.title ?? SECTION_TITLE[s.kind]}</h3>
            {photos.length ? (
              <div className={`tp-ga-photos n${Math.min(3, photos.length)}${s.small ? ' is-small' : ''}`}>
                {photos.map((p) => <figure key={p.src}><img src={p.src} alt={p.caption} loading="lazy" draggable={false} onError={(e) => { e.currentTarget.parentElement!.style.display = 'none'; }} />{p.caption ? <figcaption>{p.caption}</figcaption> : null}</figure>)}
              </div>
            ) : null}
            <List>{s.items.map((item) => {
              const cut = item.indexOf(': '); const lead = cut > 0 && cut < 34 && s.kind !== 'steps' ? item.slice(0, cut) : null;
              return <li key={item}>{lead ? <><b>{lead}:</b>{item.slice(cut + 1)}</> : item}</li>;
            })}</List>
          </div>
        );
      })}
      {article.note ? <p className="tp-ga-note"><Info size={17} aria-hidden="true" />{article.note}</p> : null}
      {used.length ? (
        <details className="tp-ga-credit"><summary>Fotoğraf kaynakları<ChevronDown size={16} aria-hidden="true" /></summary>
          {used.map((p) => <a key={p.page} href={p.page} target="_blank" rel="noreferrer">{p.credit}</a>)}
        </details>
      ) : null}
    </div>
  );
}
