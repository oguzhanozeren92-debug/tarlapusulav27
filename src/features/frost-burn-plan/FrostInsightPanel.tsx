import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { assessNight, bloomRange, coldestNight } from './frostInsight';
import { saveFullBloom, type FrostInsight } from './frostInsight.service';
import { STAGE_GUIDE } from './stageGuide';

const deg = (n: number) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 1 }).replace('-', '−')} °C`;
const day = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(`${iso}T12:00:00`));

export default function FrostInsightPanel({ fieldId, insight, today, onSaved }: {
  fieldId: string; insight: FrostInsight; today: string; onSaved: () => void;
}) {
  const [openStage, setOpenStage] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { terrain, bloom, days, thresholds } = insight;
  const range = bloomRange(bloom);
  const cold = coldestNight(days);
  const verdict = cold && thresholds.length ? assessNight(cold.fieldC, cold.date, thresholds, range) : null;
  const month = Number(today.slice(5, 7));
  const adjust = Number(terrain?.frost_adjust_c ?? 0);
  const progress = bloom?.progress;

  const save = async () => {
    setBusy(true);
    setMessage('');
    try {
      await saveFullBloom(fieldId, date);
      setMessage('Kaydedildi.');
      onSaved();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Tarih kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tp-frost-insight">
      {cold ? (
        <div className={`tp-frost-block${verdict && ['loss', 'heavy'].includes(verdict.level) ? ' is-risk' : verdict?.level === 'near' ? ' is-near' : ''}`}>
          <h4>5 günün en soğuk gecesi</h4>
          <p>
            <b>{day(cold.date)} · {deg(cold.fieldC)}</b>
            {cold.fieldC < cold.regionC ? ` (bölge tahmini ${deg(cold.regionC)}; tarla çukurda kaldığı için daha soğuk)` : ''}
          </p>
          {verdict?.level === 'dormant' ? <p>Ağaç kış dinlenmesinde; çiçek dönemi sınırları henüz geçerli değil.</p> : null}
          {verdict && verdict.criticalC !== null ? (
            <p>
              {verdict.level === 'heavy' ? 'Ağır kayıp olabilir. '
                : verdict.level === 'loss' ? 'Kayıp başlayabilir. '
                  : verdict.level === 'near' ? 'Sınıra çok yakın, hazırlıklı ol. ' : 'Sınırın üstünde. '}
              Bu tarihte olası en hassas evre: {verdict.stageLabel?.toLocaleLowerCase('tr-TR')}, kayıp {deg(verdict.criticalC)}’de başlar.
            </p>
          ) : null}
        </div>
      ) : null}

      {range ? (
        <div className="tp-frost-block">
          <h4>{range.observed ? 'Tam çiçek (senin girdiğin)' : 'Çiçeklenme tahmini'}</h4>
          <p><b>{range.observed ? day(range.earliest) : `${day(range.earliest)} – ${day(range.latest)}`}</b></p>
          {!range.observed ? <p>Yaklaşık aralıktır; bu kışın sıcaklığına, son 5 yıla ve tarlanın bakısına göre hesaplanır, her gün yenilenir.</p> : null}
        </div>
      ) : bloom?.status === 'chill_only' && progress ? (
        <div className="tp-frost-block">
          <h4>Kış soğuklaması</h4>
          <p><b>{Math.min(100, Math.round((progress.chill_cu / progress.chill_required) * 100))}% tamam</b></p>
          <p>Bu ürün için güvenilir çiçek tarihi hesaplanamıyor; yalnız soğuklama izlenir.</p>
        </div>
      ) : null}

      {thresholds.length ? (
        <div className="tp-frost-block">
          <h4>Kritik sıcaklıklar (kayıp başlar)</h4>
          <p className="tp-frost-hint">Ağacındaki tomurcuğu fotoğrafla karşılaştır; büyütmek için evreye dokun.</p>
          <ul className="tp-frost-stages">
            {thresholds.filter((t) => t.kill10_c !== null).map((t) => {
              const guide = STAGE_GUIDE[`${t.crop_key}:${t.stage_key}`];
              const photo = guide?.photo ?? null;
              const isOpen = openStage === t.stage_label;
              return (
                <li key={t.stage_label}>
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpenStage(isOpen ? null : t.stage_label)}>
                    {photo
                      ? <img src={`/stage-images/${photo.file}`} alt="" loading="lazy" decoding="async" />
                      : <span className="tp-frost-nophoto" aria-hidden="true">Tarif</span>}
                    <b>{t.stage_label}</b>
                    <strong>{deg(Number(t.kill10_c))}</strong>
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                  {isOpen ? (
                    <div className="tp-frost-stage-body">
                      {photo ? (
                        <figure>
                          <img src={`/stage-images/${photo.file}`} alt={`${t.stage_label} evresi`} decoding="async" />
                          <figcaption>
                            <a href={photo.page} target="_blank" rel="noreferrer">Foto: {photo.artist} · {photo.license} · düzenlendi</a>
                          </figcaption>
                        </figure>
                      ) : null}
                      {guide ? <p>{guide.text}</p> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {terrain ? (
        <div className="tp-frost-block">
          <h4>Tarlanın konumu</h4>
          <dl>
            <div><dt>Rakım</dt><dd>{Number(terrain.elevation_m).toLocaleString('tr-TR')} m</dd></div>
            <div><dt>Eğim · bakı</dt><dd>%{Number(terrain.slope_percent).toLocaleString('tr-TR')} · {terrain.aspect_label}</dd></div>
            <div><dt>Arazi</dt><dd>{terrain.position_label}</dd></div>
          </dl>
          {adjust < 0 ? <p>Açık ve rüzgârsız gecelerde soğuk hava burada birikir; bölge tahmininden yaklaşık {Math.abs(adjust)} °C daha soğuk olabilir.</p> : null}
          {terrain.aspect_note ? <p>{terrain.aspect_note}</p> : null}
        </div>
      ) : null}

      {thresholds.length && bloom && month >= 2 && month <= 5 ? (
        <div className="tp-frost-block">
          <h4>Tam çiçek tarihini gir</h4>
          <p>Çiçeklerin çoğu açtığında tarihi gir; bu kart tahmin yerine senin tarihini kullanır.</p>
          <div className="tp-frost-observe">
            <input type="date" aria-label="Tam çiçek tarihi" value={date} min={`${today.slice(0, 4)}-01-15`} max={today} onChange={(e) => setDate(e.target.value)} />
            <button type="button" disabled={!date || date > today || busy} onClick={() => void save()}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
          </div>
          {message ? <p role="status">{message}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
