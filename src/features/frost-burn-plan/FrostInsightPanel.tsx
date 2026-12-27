import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Gauge, More, Tiles } from '../../components/visual/VisualKit';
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
      <Tiles items={[
        cold && {
          label: `5 günün en soğuğu · ${day(cold.date)}`, value: deg(cold.fieldC),
          sub: cold.fieldC < cold.regionC ? `bölge ${deg(cold.regionC)}; tarla çukurda` : verdict?.level === 'dormant' ? 'ağaç kış dinlenmesinde' : null,
          tone: verdict && ['loss', 'heavy'].includes(verdict.level) ? 'bad' as const : verdict?.level === 'near' ? 'watch' as const : undefined,
        },
        verdict && verdict.criticalC !== null && {
          label: verdict.level === 'heavy' ? 'Ağır kayıp olabilir' : verdict.level === 'loss' ? 'Kayıp başlayabilir' : verdict.level === 'near' ? 'Sınıra çok yakın' : 'Sınırın üstünde',
          value: deg(verdict.criticalC), sub: `${verdict.stageLabel?.toLocaleLowerCase('tr-TR')} evresinde kayıp sınırı`,
        },
        range && {
          label: range.observed ? 'Tam çiçek (senin girdiğin)' : 'Çiçek tahmini',
          value: range.observed ? day(range.earliest) : `${day(range.earliest)} – ${day(range.latest)}`, sub: range.observed ? null : 'yaklaşık, her gün yenilenir',
        },
      ]} />
      {!range && bloom?.status === 'chill_only' && progress ? (
        <Gauge label="Kış soğuklaması" value={`%${Math.min(100, Math.round((progress.chill_cu / progress.chill_required) * 100))}`} percent={(progress.chill_cu / progress.chill_required) * 100} />
      ) : null}

      {thresholds.length ? (
        <div className="tp-frost-block">
          <h4>Kritik sıcaklıklar (kayıp başlar)</h4>
          <p className="tp-frost-hint">Ağacınla karşılaştır; büyütmek için dokun.</p>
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
        <>
          <Tiles items={[
            { label: 'Rakım', value: `${Number(terrain.elevation_m).toLocaleString('tr-TR')} m` },
            { label: 'Eğim · bakı', value: `%${Number(terrain.slope_percent).toLocaleString('tr-TR')} · ${terrain.aspect_label}` },
            { label: 'Arazi', value: String(terrain.position_label), sub: adjust < 0 ? `açık gecede ~${Math.abs(adjust).toLocaleString('tr-TR')} °C daha soğuk` : null, tone: adjust < 0 ? 'watch' as const : undefined },
          ]} />
          <More title="Bu tahminler nasıl yapılıyor?">
            {range && !range.observed ? <p>Çiçek aralığı; bu kışın sıcaklığına, son 5 yıla ve tarlanın bakısına göre hesaplanır.</p> : null}
            {!range && bloom?.status === 'chill_only' ? <p>Bu ürün için güvenilir çiçek tarihi hesaplanamıyor; yalnız soğuklama izlenir.</p> : null}
            {adjust < 0 ? <p>Açık ve rüzgârsız gecelerde soğuk hava burada birikir; bölge tahmininden yaklaşık {Math.abs(adjust).toLocaleString('tr-TR')} °C daha soğuk olabilir.</p> : null}
            {terrain.aspect_note ? <p>{terrain.aspect_note}</p> : null}
          </More>
        </>
      ) : null}

      {thresholds.length && bloom && month >= 2 && month <= 5 ? (
        <div className="tp-frost-block">
          <h4>Tam çiçek tarihini gir</h4>
          <p>Çiçeklerin çoğu açınca gir; tahmin yerine bu tarih kullanılır.</p>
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
