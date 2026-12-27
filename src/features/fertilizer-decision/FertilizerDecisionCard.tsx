import { TileArt } from '../../components/visual/TileArt';
import { TileText } from '../../components/visual/TileText';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, FlaskConical } from 'lucide-react';
import { fetchSoilGridsProfile } from '../../services/soilGridsService';
import { buildFertilizerDecision, nitrogenSchedule } from './fertilizerDecision';
import NitrogenPanel from './NitrogenPanel';
import YieldEditor from './YieldEditor';
import { almondView, walnutView } from './nutViews';
import { calculateAlmondNitrogen, isAlmond, toKernelYield, type AlmondYieldInput } from './almondNitrogen';
import { calculateWalnutNitrogen, isValidWalnutYield, isWalnut } from './walnutNitrogen';
import { buildRegionalNitrogen, isValidPistachioYield } from './regionalNitrogen';
import { readAlmondYield, readOrganicMatter, readPistachioYield, readWalnutYield, saveAlmondYield, saveOrganicMatter, savePistachioYield, saveWalnutYield } from './nitrogenYieldStore';
import '../spray-decision/SprayDecisionCard.css';

type SoilAnalysis = { created_at: string; ai_result?: { values?: Record<string, string | number | null | undefined> } | null };

const num = (v: unknown) => {
  if (v === null || v === undefined) return null;
  const m = String(v).replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

async function rainNext(lat: number, lon: number) {
  const res = await fetch('https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&daily=precipitation_sum&forecast_days=4&timezone=Europe%2FIstanbul`);
  if (!res.ok) throw new Error('rain');
  const j = await res.json();
  const r: number[] = (j?.daily?.precipitation_sum ?? []).map((x: unknown) => Number(x) || 0);
  return { rain3: r.slice(0, 3).reduce((a, b) => a + b, 0), heavy: r.slice(0, 2).some((x) => x >= 20) };
}

export default function FertilizerDecisionCard({ field, soilAnalyses, onOpenDetail, onEditProfile }: {
  field: any; soilAnalyses: SoilAnalysis[]; onOpenDetail: () => void; onEditProfile: () => void;
}) {
  const crop = String(field?.crop ?? '');
  const lat = Number(field?.parcelCentroidLat ?? field?.parcel_centroid_lat ?? field?.latitude);
  const lon = Number(field?.parcelCentroidLng ?? field?.parcel_centroid_lng ?? field?.longitude);
  const [open, setOpen] = useState(false);
  const [rain, setRain] = useState<{ rain3: number; heavy: boolean } | null>(null);
  const [gridPh, setGridPh] = useState<number | null>(null);

  const fieldId = field?.id;
  const [yieldInput, setYieldInput] = useState<AlmondYieldInput | null>(() => readAlmondYield(fieldId));
  const [walnutYield, setWalnutYield] = useState<number | null>(() => readWalnutYield(fieldId));
  useEffect(() => { setYieldInput(readAlmondYield(fieldId)); setWalnutYield(readWalnutYield(fieldId)); setPistachioYield(readPistachioYield(fieldId)); }, [fieldId]);
  const [pistachioYield, setPistachioYield] = useState<number | null>(() => readPistachioYield(fieldId));
  const labOm = useMemo(() => {
    const latest = [...(soilAnalyses ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    const v = latest?.ai_result?.values;
    return num(v?.organicMatter ?? v?.organic_matter);
  }, [soilAnalyses]);
  useEffect(() => { if (labOm !== null) saveOrganicMatter(fieldId, labOm); }, [fieldId, labOm]);
  const saveYield = (value: AlmondYieldInput) => {
    setYieldInput(value);
    saveAlmondYield(fieldId, value);
  };
  const changeWalnutYield = (value: number) => {
    setWalnutYield(value);
    saveWalnutYield(fieldId, value);
  };
  const now = new Date();
  const almond = isAlmond(crop) ? calculateAlmondNitrogen({
    plantingYear: num(field?.plantingYear ?? field?.planting_year),
    year: now.getFullYear(), month: now.getMonth() + 1,
    bearing: field?.bearing ?? null, yieldInput,
  }) : null;
  const walnut = isWalnut(crop) ? calculateWalnutNitrogen({
    plantingYear: num(field?.plantingYear ?? field?.planting_year),
    year: now.getFullYear(), month: now.getMonth() + 1,
    bearing: field?.bearing ?? null, yieldKgDa: walnutYield,
  }) : null;

  const regional = buildRegionalNitrogen({
    crop, city: field?.city ?? null, year: now.getFullYear(), month: now.getMonth() + 1,
    plantingYear: num(field?.plantingYear ?? field?.planting_year), bearing: field?.bearing ?? null,
    irrigation: field?.irrigationStatus ?? null, organicMatter: labOm ?? readOrganicMatter(fieldId),
    area: num(field?.area), pistachioYield,
  });

  useEffect(() => {
    if (!crop || field?.demo || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    let alive = true;
    rainNext(lat, lon).then((r) => { if (alive) setRain(r); }).catch(() => { /* yağış isteğe bağlı */ });
    fetchSoilGridsProfile(lat, lon).then((p: any) => { if (alive) setGridPh(num(p?.properties?.ph?.topsoil0To30)); }).catch(() => { /* yoksay */ });
    return () => { alive = false; };
  }, [crop, lat, lon, field?.demo]);

  const decision = useMemo(() => {
    const latest = [...(soilAnalyses ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    const labPh = num(latest?.ai_result?.values?.ph);
    const labP = num(latest?.ai_result?.values?.phosphorus);
    return buildFertilizerDecision({
      crop,
      month: new Date().getMonth() + 1,
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      rain3Mm: rain?.rain3 ?? null,
      heavyRainSoon: rain?.heavy ?? false,
      ph: labPh ?? gridPh,
      phSource: labPh !== null ? 'analiz' : gridPh !== null ? 'tahmin' : null,
      phosphorus: labP,
      hasLabAnalysis: Boolean(latest),
      rainfed: field?.irrigationStatus === 'rainfed',
    });
  }, [field?.irrigationStatus, crop, lat, lon, rain, gridPh, soilAnalyses]);

  if (!crop || field?.demo) return null;

  const area = num(field?.area);
  const view = almond ? almondView(almond, area) : walnut ? walnutView(walnut, area) : regional?.view ?? null;
  const needsYear = almond?.status === 'no-age' || walnut?.status === 'no-age' || regional?.ask === 'year';
  const editor = needsYear ? <button type="button" className="is-primary" onClick={onEditProfile}>Dikim yılını ekle</button>
    : almond?.status === 'ok' ? (
      <YieldEditor key={`a-${fieldId}`} label="Beklenen verim (kg/da)" initial={yieldInput ? String(yieldInput.kgDa) : ''}
        kernel={{ kind: yieldInput?.kind ?? 'ic', pct: yieldInput?.kernelPct ? String(yieldInput.kernelPct) : '' }}
        onSave={({ amount, kind, pct }) => {
          const value: AlmondYieldInput = { kgDa: amount, kind, kernelPct: pct };
          if (toKernelYield(value) === null) return kind === 'kabuklu' ? 'Verimi ve iç oranını (10–80 kg) kontrol et.' : 'İç badem verimini kontrol et (en fazla 600 kg/da).';
          saveYield(value); return null;
        }} />
    ) : walnut?.status === 'ok' || walnut?.status === 'needs-yield' ? (
      <YieldEditor key={`w-${fieldId}`} label="Beklenen kabuklu verim (kg/da)" initial={walnutYield ? String(walnutYield) : ''} startOpen={walnut.status === 'needs-yield'}
        onSave={({ amount }) => {
          if (!isValidWalnutYield(amount)) return 'Kabuklu verimi kontrol et (en fazla 1.200 kg/da).';
          changeWalnutYield(amount); return null;
        }} />
    ) : regional?.ask === 'pistachio-yield' ? (
      <YieldEditor key={`p-${fieldId}`} label="Sulu bahçede kuru kabuklu verim (kg/da)" initial={pistachioYield ? String(pistachioYield) : ''} startOpen={pistachioYield === null}
        onSave={({ amount }) => {
          if (!isValidPistachioYield(amount)) return 'Kuru kabuklu verimi kontrol et (en fazla 700 kg/da).';
          setPistachioYield(amount); savePistachioYield(fieldId, amount); return null;
        }} />
    ) : null;
  const explanation = (
    <>
      {decision.facts.length ? <dl>{decision.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl> : null}
      <p className="tp-spray-source">Takvim Türkiye ortalamasıdır, bölgeye göre kayar; miktarlar dekar başına kaba değerdir. Kesin doz için toprak analizi ve ziraat mühendisi önerisi gerekir.</p>
    </>
  );
  // Gübre dönemindeyken bu haftanın kararı (yağış, sulama) açıkta kalır; dönem dışında açıklamanın içindedir.
  const inPeriod = decision.tone === 'act' || decision.tone === 'watch';

  return (
    <div className="tp-field-status-summary-grid tp-spray-decision is-tone-brown">
      <button type="button" style={{ gridColumn: '1 / -1' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <FlaskConical size={18} />
        <span><TileArt name="gubre" /><small>Gübre</small>{almond?.status === 'ok' ? (
          <TileText text={`Dekara ~${Math.round(almond.applyKgDa)} kg azot`} sub={`~${Math.round(almond.ureaKgDa)} kg üre · ${almond.season}${almond.yieldSource === 'default' ? ' · 100 kg iç verim varsayımı' : ''} · ${decision.short}`} />
        ) : walnut?.status === 'ok' ? (
          <TileText text={`Dekara ~${Math.round(walnut.drip.nKgDa)} kg azot (damla)`} sub={`serpmede ~${Math.round(walnut.broadcast.nKgDa)} kg · ${walnut.season}${walnut.yieldSource === 'default' ? ' · 200 kg verim varsayımı' : ''} · ${decision.short}`} />
        ) : walnut?.status === 'young' ? (
          <TileText text={`Ağaç başına ${walnut.minG}–${walnut.maxG} g azot`} sub={`${walnut.season} · ${decision.short}`} />
        ) : regional?.headline ? (
          <TileText text={regional.headline} sub={[regional.assumption, decision.short].filter(Boolean).join(' · ')} />
        ) : <TileText text={decision.short} />}</span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
      {open ? (
        <section className={`tp-spray-detail is-${decision.tone === 'act' ? 'watch' : decision.tone}`} style={{ gridColumn: '1 / -1' }}>
          {view ? (
            <>
              <NitrogenPanel view={view} steps={nitrogenSchedule(crop, Number.isFinite(lat) ? lat : null, Number.isFinite(lon) ? lon : null, field?.irrigationStatus === 'rainfed')} month={now.getMonth() + 1} editor={editor} />
              {inPeriod ? <p>{decision.text}</p> : null}
              <details className="tp-n-more">
                <summary>{view.table ? 'Nasıl hesaplandı?' : 'Ayrıntılar'}</summary>
                <div>
                  {view.details.map((d) => <p key={d}>{d}</p>)}
                  {inPeriod ? null : <p>{decision.text}</p>}
                  {explanation}
                  {view.source ? <p className="tp-spray-source">{view.source}</p> : null}
                  <button type="button" className="tp-n-link" onClick={onOpenDetail}>Toprak ayrıntıları</button>
                </div>
              </details>
            </>
          ) : (
            <>
              <p>{decision.text}</p>
              {explanation}
              <button type="button" onClick={onOpenDetail}>Toprak ayrıntıları</button>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
