import { useState } from 'react';
import { Chips, Gauge, More, Tips, Visual, VisualHead, type Tone } from '../../components/visual/VisualKit';
import type { CropSuitabilityResponse, CropVarietyFit } from '../../services/fieldCropSuitability.service';
import FieldLongTermClimate from '../climate-normals/FieldLongTermClimate';
import { TRIAL_CROPS, TRIAL_MAX_KM, ageWarning, bloomLag, nearbyTrials, trialCrop } from './varietyTrials';
import './CropSuitabilityCard.css';

const tone = (score: number | null): Tone => (score === null ? 'info' : score >= 55 ? 'ok' : score >= 35 ? 'watch' : 'bad');
const word = (score: number | null) => (score === null ? 'Veri yok' : score >= 75 ? 'Çok uygun' : score >= 55 ? 'Uygun' : score >= 35 ? 'Sınırlı' : 'Zayıf');
const title = (key: string) => key.split(' ').map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)).join(' ');

function Row({ name, note, score, mine }: { name: string; note?: string | null; score: number | null; mine?: boolean }) {
  return (
    <li className={`is-${tone(score)}${mine ? ' is-mine' : ''}`}>
      <div><b>{name}{mine ? <em>Senin çeşidin</em> : null}</b><strong>{score ?? '—'}<small>{word(score)}</small></strong></div>
      <i aria-hidden="true"><span style={{ width: `${Math.max(3, score ?? 0)}%` }} /></i>
      {note ? <small>{note}</small> : null}
    </li>
  );
}

function varietyNote(v: CropVarietyFit, items: CropVarietyFit[]) {
  if (v.chillYears < v.years) return `Kış soğuklaması ${v.years} yılın ${v.chillYears} tanesinde doldu`;
  const lag = bloomLag(items, v);
  if (!lag) return 'Kış soğuklaması her yıl doldu';
  const frost = v.frostYears === null ? '' : v.frostYears === 0 ? ' · çiçekte don yok' : ` · ${v.years} yılın ${v.frostYears} tanesinde don`;
  return `${lag}${frost}`;
}

function TrialCard({ trial, mine, plantingYear }: { trial: ReturnType<typeof nearbyTrials>[number]; mine: string; plantingYear?: number | null }) {
  const age = trial.tree?.age;
  const [all, setAll] = useState(false);
  const top = trial.yields[0][1];
  const shown = all ? trial.yields : trial.yields.slice(0, 5);
  return (
    <Visual label={`${trial.place} ${trial.title} denemesi`}>
      <VisualHead kicker={trial.placeUnknown ? 'ÇEŞİT VERİMLERİ' : trial.km > TRIAL_MAX_KM ? 'EN YAKIN DENEME' : 'YAKININDA DENENMİŞ ÇEŞİTLER'} title={trial.placeUnknown ? trial.title : `${trial.title} · ${trial.place}`} />
      <Chips items={[!trial.placeUnknown && (trial.km < 15 ? 'Aynı bölge' : `${trial.km} km uzakta`), age && `${age[0] === age[1] ? age[0] : `${age[0]}–${age[1]}`} yaşında ağaç`, trial.tree?.rootstock && `Anaç: ${trial.tree.rootstock}`, trial.years, trial.condition]} />
      <ol className="tp-suit-list">
        {shown.map(([name, kg]) => (
          <li key={name} className={`is-ok${mine === name.toLocaleLowerCase('tr-TR') ? ' is-mine' : ''}`}>
            <div><b>{name}{mine === name.toLocaleLowerCase('tr-TR') ? <em>Senin çeşidin</em> : null}</b><strong>{kg.toLocaleString('tr-TR')}<small>{trial.unit ?? 'kg/da'}</small></strong></div>
            <i aria-hidden="true"><span style={{ width: `${Math.round((kg / top) * 100)}%` }} /></i>
          </li>
        ))}
      </ol>
      {trial.yields.length > 5 ? <button type="button" className="tp-v-btn is-wide" onClick={() => setAll((v) => !v)}>{all ? 'Kısalt' : `Tümünü gör (${trial.yields.length})`}</button> : null}
      <Tips items={[ageWarning(trial, plantingYear), !trial.placeUnknown && trial.km > TRIAL_MAX_KM && 'Yakınında deneme kaydı yok; iklimin farklı olabilir.', trial.note, trial.tree ? 'Verim ağacın yaşına, anacına ve dikim aralığına göre çok değişir.' : 'Deneme verimidir; senin tarlanda alacağın verim değildir.']} />
      <More title="Kaynak"><p>{trial.source}</p><p>{trial.crop === 'walnut' ? 'Ceviz çeşitlerinin tescil durumu kontrol edilmedi.' : 'Yalnız Bakanlık listesinde tescilli çeşitler gösterilir.'} Başka denemenin verimiyle karşılaştırılmaz.</p></More>
    </Visual>
  );
}

export default function CropSuitabilityCard({ fieldId, data, cropName, varietyName, plantingYear, latitude, longitude, loading, error, onRefresh }: {
  fieldId?: string; data: CropSuitabilityResponse | null; cropName: string; varietyName?: string | null; plantingYear?: number | null; latitude: number | null; longitude: number | null; loading: boolean; error: string; onRefresh: () => void;
}) {
  const [watered, setWatered] = useState<boolean | null>(null);
  const [group, setGroup] = useState<'fruit' | 'field' | null>(null);
  const [all, setAll] = useState(false);
  const [varietyCrop, setVarietyCrop] = useState<string | null>(null);
  const [pickedTrial, setPickedTrial] = useState<string | null>(null);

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

  // Tarlanın ürünü seçili gelir; kullanıcı başka ürünün denenmiş çeşitlerine de bakabilir.
  const ownTrial = trialCrop(cropName);
  const trialKey = pickedTrial ?? ownTrial ?? 'wheat';
  const trials = nearbyTrials(trialKey === ownTrial ? cropName : TRIAL_CROPS.find((c) => c.key === trialKey)?.label, latitude, longitude);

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

      {latitude !== null && longitude !== null ? (
        <Visual label="Denenmiş çeşitler">
          <VisualHead kicker="DENENMİŞ ÇEŞİTLER" title="Hangi ürünün çeşitlerine bakalım?" />
          <div className="tp-suit-switch is-many" role="group" aria-label="Çeşit denemesine bakılacak ürün">
            {TRIAL_CROPS.map((c) => <button key={c.key} type="button" aria-pressed={c.key === trialKey} onClick={() => setPickedTrial(c.key)}>{c.label}</button>)}
          </div>
          {trials.length ? null : <p>Bu ürün için yakında yayımlanmış çeşit denemesi yok.</p>}
        </Visual>
      ) : null}
      {trials.map((t) => <TrialCard key={t.id} trial={t} mine={trialKey === ownTrial ? mine : ''} plantingYear={trialKey === ownTrial ? plantingYear : null} />)}

      {varietyKeys.length ? (
        <Visual label="Çeşit uygunluğu">
          <VisualHead kicker="ÇEŞİT UYGUNLUĞU" title={vKey ? `Hangi ${cropLabel(vKey).toLocaleLowerCase('tr-TR')} çeşidi?` : 'Ürün seç'} />
          <div className="tp-suit-switch" role="group" aria-label="Çeşidine bakılacak ürün">
            {varietyKeys.map((k) => <button key={k} type="button" aria-pressed={k === vKey} onClick={() => setVarietyCrop(k)}>{cropLabel(k)}</button>)}
          </div>
          {vKey ? (
            <>
              <ol className="tp-suit-list">
                {varieties[vKey].map((v) => <Row key={v.key} name={v.label ?? title(v.key)} score={v.score} note={varietyNote(v, varieties[vKey])} mine={mine === v.key} />)}
              </ol>
              <More>
                <p>Tarlanın son {varieties[vKey][0].years} kışı her çeşit için yeniden hesaplandı: soğuklaması doldu mu, ne zaman çiçek açardı, o günlerde don oldu mu.</p>
                <p>Gün farkları yaklaşıktır, yıldan yıla ve yere göre değişir. Tozlayıcı uyumu, verim ve hastalık dahil değildir. {vKey === 'almond' ? 'Yalnız tescilli ve çiçek zamanı Türkiye’de ölçülmüş çeşitler listelenir (Gaziantep, 2012–2013; Atlı 2019).' : 'Yalnız soğuklama ölçümü bulunan çeşitler listelenir.'}</p>
              </More>
            </>
          ) : null}
        </Visual>
      ) : null}

      {fieldId && latitude !== null && longitude !== null ? <FieldLongTermClimate fieldId={fieldId} latitude={latitude} longitude={longitude} /> : null}
    </>
  );
}
