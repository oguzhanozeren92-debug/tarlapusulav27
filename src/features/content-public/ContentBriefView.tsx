// Açılan haber/makalenin içi: özet, (makalede) materyal, bulgular ve çiftçiye sonucu.
import { FlaskConical, ListChecks, Sprout } from 'lucide-react';
import type { ContentBrief } from './contentBrief';
import '../knowledge/components/GuideArticle.css';

const Items = ({ list }: { list: string[] }) => <ul>{list.map((item) => {
  const cut = item.indexOf(': '); const lead = cut > 0 && cut < 40 ? item.slice(0, cut) : null;
  return <li key={item}>{lead ? <><b>{lead}:</b>{item.slice(cut + 1)}</> : item}</li>;
})}</ul>;

export default function ContentBriefView({ brief, paper }: { brief: ContentBrief; paper: boolean }) {
  return (
    <div className="tp-ga tp-cb">
      <div className="tp-ga-short"><b>Özet</b>{brief.short}</div>
      {brief.material ? <div className="tp-ga-sec is-look"><h3><span aria-hidden="true"><FlaskConical size={19} strokeWidth={2.3} /></span>Materyal</h3><p>{brief.material}</p></div> : null}
      {brief.points.length ? <div className={`tp-ga-sec ${paper ? 'is-when' : 'is-look'}`}><h3><span aria-hidden="true"><ListChecks size={19} strokeWidth={2.3} /></span>{paper ? 'Ne buldular?' : 'Öne çıkanlar'}</h3><Items list={brief.points} /></div> : null}
      {brief.farmer ? <div className="tp-ga-sec is-do"><h3><span aria-hidden="true"><Sprout size={19} strokeWidth={2.3} /></span>Çiftçiye ne der?</h3><p>{brief.farmer}</p></div> : null}
    </div>
  );
}
