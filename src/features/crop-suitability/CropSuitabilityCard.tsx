import { useState } from 'react';
import { Gauge, More, Tips, Visual, VisualHead, type Tone } from '../../components/visual/VisualKit';
import type { CropSuitabilityResponse, CropVarietyFit } from '../../services/fieldCropSuitability.service';
import './CropSuitabilityCard.css';

const tone = (score: number | null): Tone => (score === null ? 'info' : score >= 55 ? 'ok' : score >= 35 ? 'watch' : 'bad');
const word = (score: number | null) => (score === null ? 'Veri yok' : score >= 75 ? 'Çok uygun' : score >= 55 ? 'Uygun' : score >= 35 ? 'Sınırlı' : 'Zayıf');
const title = (key: string) => key.split(' ').map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)).join(' ');
const dayMonth = (md: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(new Date(`2025-${md === '02-29' ? '02-28' : md}T12:00:00`));

function Row({ name, note, score, mine }: { name: string; note?: string | null; score: number | null; mine?: boolean }) {
  return (
    <li className={`is-${tone(score)}${mine ? ' is-mine' : ''}`}>
      <div><b>{name}{mine ? <em>Senin çeşidin</em> : null}</b><strong>{score ?? '—'}<small>{word(score)}</small></strong></div>
      <i aria-hidden="true"><span style={{ width: `${Math.max(3, score ?? 0)}%` }} /></i>
      {note ? <small>{note}</small> : null}
    </li>
  );
}

function varietyNote(v: CropVarietyFit) {
  if (v.chillYears < v.years) return `Kış soğuklaması ${v.years} yılın ${v.chillYears} tanesinde doldu`;
  if (!v.bloomEarliest || !v.bloomLatest) return 'Kış soğuklaması her yıl doldu';
  const frost = v.frostYears === null ? '' : v.frostYears === 0 ? ' · çiçekte don yok' : ` · ${v.years} yılın ${v.frostYears} tanesinde don`;
  return `Çiçek ${dayMonth(v.bloomEarliest)} – ${dayMonth(v.bloomLatest)}${frost}`;
}

export default function CropSuitabilityCard({ data, cropName, varietyName, loading, error, onRefresh }: {
  data: CropSuitabilityResponse | null; cropName: string; varietyName?: string | null; loading: boolean; error: string; onRefresh: () => void;
}) {
  const [watered, setWatered] = useState<boolean | null>(null);
  const [group, setGroup] = useState<'fruit' | 'field' | null>(null);
  const [all, setAll] = useState(false);
  const [varietyCrop, setVarietyCrop] = useState<string | null>(null);

  const s = data?.screening ?? null;
  const irrigated = watered ?? (data?.water ? data.water !== 'rainfed' : false);
  const others = data?.alternatives ?? [];
  const ownIsFruit = data?.crop ? ['almond', 'pistachio', 'walnut', 'apricot', 'cherry', 'sour_cherry', 'peach', 'apple', 'pomegranate', 'fig', 'hazelnut', 'grape', 'olive', 'orange', 'mandarin', 'lemon'].includes(data.crop.key) : false;
  const shownGroup = group ?? (ownIsFruit ? 'fruit' : 'field');
  const ranked = others
    .filter((c) => c.perennial === (shownGroup === 'fruit'))
    .map((c) => ({ ...c, fit: irrigated ? c.irrigated : c.rainfed }))
    .sort((a, b) => (b.fit.score ?? -1) - (a.fit.score ?? -1));
  const visible = all ? ranked : ranked.slice(0, 5);

  const varieties = data?.varieties ?? {};
  const varietyKeys = Object.keys(varieties).filter((k) => varieties[k]?.length);
  const vKey = varietyCrop && varieties[varietyCrop] ? varietyCrop : data?.crop && varieties[data.crop.key] ? data.crop.key : null;
  const cropLabel = (key: string) => (data?.crop?.key === key ? data.crop.label : others.find((c) => c.key === key)?.label ?? key);
  const mine = String(varietyName ?? '').toLocaleLowerCase('tr-TR').trim();

  return (
    <>
      <Visual label="Ürün uygunluğu">
        <VisualHead kicker="ÜRÜN UYGUNLUĞU" title={data?.crop?.label ?? (cropName || 'Kayıtlı ürün')} onRefresh={onRefresh} busy={loading} />
        {loading && !data ? <p>Tarlanın iklimi ve toprağı okunuyor…</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        {s ? (
          <>
            <Gauge label={s.label} value={s.score === null ? '—' : `${Math.round(s.score)}/100`} percent={s.score ?? 0} tone={tone(s.score)} />
            {s.limitingFactor ? <p>Puanı en çok düşüren: <b>{s.limitingFactor.label}</b></p> : null}
            <ul className="tp-suit-factors">
              {s.factors.map((f) => (
                <li key={f.key} className={`is-${tone(f.score)}`}><span>{f.label}</span><b>{f.value === null ? 'Veri yok' : `${f.value.toLocaleString('tr-TR')} ${f.unit}`}</b></li>
              ))}
            </ul>
          </>
        ) : data?.status === 'unsupported_crop' ? <p>{cropName || 'Bu ürün'} için kaynaklı iklim aralığı henüz yok. Aşağıda bu tarlaya uyan ürünler var.</p> : null}
        <More>
          <p>Ürün aralıkları FAO ECOCROP. Sıcaklık son 5 yıl (Open-Meteo), yağış 1991–2020 (NASA POWER), pH tahmini SoilGrids.</p>
          <p>Puanı en zayıf iklim etkeni belirler; pH en çok 15 puan düşürür. Toprak derinliği, drenaj, tuzluluk, hastalık ve pazar dahil değildir.</p>
        </More>
      </Visual>

      {others.length ? (
        <Visual label="Bu tarlada başka ne uygun?">
          <VisualHead kicker="BU TARLADA" title="Başka ne uygun?" />
          <div className="tp-suit-switch" role="group" aria-label="Ürün türü">
            <button type="button" aria-pressed={shownGroup === 'fruit'} onClick={() => { setGroup('fruit'); setAll(false); }}>Meyve</button>
            <button type="button" aria-pressed={shownGroup === 'field'} onClick={() => { setGroup('field'); setAll(false); }}>Tarla ve sebze</button>
          </div>
          <div className="tp-suit-switch is-water" role="group" aria-label="Sulama">
            <button type="button" aria-pressed={irrigated} onClick={() => setWatered(true)}>Sulanırsa</button>
            <button type="button" aria-pressed={!irrigated} onClick={() => setWatered(false)}>Sulanmazsa</button>
          </div>
          <ol className="tp-suit-list">
            {visible.map((c) => <Row key={c.key} name={c.label} score={c.fit.score} note={c.fit.limit ? `Sınırlayan: ${c.fit.limit}` : null} />)}
          </ol>
          {ranked.length > 5 ? <button type="button" className="tp-v-btn is-wide" onClick={() => setAll((v) => !v)}>{all ? 'Kısalt' : `Tümünü gör (${ranked.length})`}</button> : null}
          <Tips items={['İklime göre ön eleme. Dikim kararından önce toprak analizi yaptır.', shownGroup === 'fruit' && 'İlkbahar donu bu puana dahil değil; badem ve kirazda çeşit bölümüne bak.']} />
        </Visual>
      ) : null}

      {varietyKeys.length ? (
        <Visual label="Çeşit uygunluğu">
          <VisualHead kicker="ÇEŞİT UYGUNLUĞU" title={vKey ? `Hangi ${cropLabel(vKey).toLocaleLowerCase('tr-TR')} çeşidi?` : 'Ürün seç'} />
          <div className="tp-suit-switch" role="group" aria-label="Çeşidine bakılacak ürün">
            {varietyKeys.map((k) => <button key={k} type="button" aria-pressed={k === vKey} onClick={() => setVarietyCrop(k)}>{cropLabel(k)}</button>)}
          </div>
          {vKey ? (
            <>
              <ol className="tp-suit-list">
                {varieties[vKey].map((v) => <Row key={v.key} name={v.label ?? title(v.key)} score={v.score} note={varietyNote(v)} mine={mine === v.key} />)}
              </ol>
              <More>
                <p>Tarlanın son {varieties[vKey][0].years} kışı her çeşit için yeniden hesaplandı: soğuklaması doldu mu, ne zaman çiçek açardı, o günlerde don oldu mu.</p>
                <p>Çiçek tarihi tahmindir; bademde ortalama 11 gün yanılabilir. Tozlayıcı uyumu, verim ve hastalık dahil değildir. {vKey === 'almond' ? 'Yalnız tescilli ve çiçek zamanı Türkiye’de ölçülmüş çeşitler listelenir (Gaziantep, 2012–2013; Atlı 2019).' : 'Yalnız soğuklama ölçümü bulunan çeşitler listelenir.'}</p>
              </More>
            </>
          ) : null}
        </Visual>
      ) : null}
    </>
  );
}
