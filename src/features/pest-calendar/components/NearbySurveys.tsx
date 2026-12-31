import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { isOldSurvey, nearbySurveys, surveyYears } from '../data/pestSurveys';

const FIRST = 3;

/** Makalelerdeki il taramaları: tarlaya yakın yerlerde ne bulunmuş. */
export default function NearbySurveys({ crop, lat, lng }: { crop: string | null | undefined; lat: number | null; lng: number | null }) {
  const { uzak, liste } = useMemo(() => nearbySurveys(crop, lat, lng), [crop, lat, lng]);
  const [all, setAll] = useState(false);
  if (!liste.length) return null;
  const shown = all ? liste : liste.slice(0, FIRST);
  return (
    <div className="tp-survey">
      <h4>Yakınında görülenler</h4>
      <p className="tp-pest-empty">
        {uzak ? 'Yakında yayımlanmış tarama yok; en yakını bu. ' : ''}Makalelerdeki taramalar. Bugün salgın var demek değildir.
      </p>
      {shown.map((s) => (
        <article key={s.id} className="tp-survey-item">
          <header>
            <b>{s.yer}</b>
            <span>{s.km < 15 ? 'aynı bölge' : `yaklaşık ${s.km} km`} · {surveyYears(s)}{isOldSurvey(s) ? ' · eski çalışma' : ''}</span>
          </header>
          <ul>
            {s.bulgular.map((b) => (
              <li key={b.ad} className={`tp-survey-${b.tur}`}>
                <strong>{b.ad}</strong>
                {b.latince && <i>{b.latince}</i>}
                {b.deger && <em>{b.deger}</em>}
              </li>
            ))}
          </ul>
          {s.not && <p>{s.not}</p>}
          <a href={s.url} target="_blank" rel="noreferrer"><ExternalLink size={13} aria-hidden="true" />{s.kaynak}</a>
        </article>
      ))}
      {liste.length > FIRST && (
        <button type="button" className="tp-pest-more" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Daha az göster' : `Diğer taramalar (${liste.length - FIRST})`}
        </button>
      )}
    </div>
  );
}
