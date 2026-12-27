import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, FlaskConical } from 'lucide-react';
import { fetchSoilGridsProfile } from '../../services/soilGridsService';
import { buildFertilizerDecision } from './fertilizerDecision';
import AlmondNitrogenResult from './AlmondNitrogenResult';
import { calculateAlmondNitrogen, isAlmond, type AlmondYieldInput } from './almondNitrogen';
import WalnutNitrogenResult from './WalnutNitrogenResult';
import { calculateWalnutNitrogen, isWalnut } from './walnutNitrogen';
import RegionalNitrogenResult from './RegionalNitrogenResult';
import { buildRegionalNitrogen } from './regionalNitrogen';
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
    });
  }, [crop, lat, lon, rain, gridPh, soilAnalyses]);

  if (!crop || field?.demo) return null;

  return (
    <div className="tp-field-status-summary-grid tp-spray-decision is-tone-brown">
      <button type="button" style={{ gridColumn: '1 / -1' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <FlaskConical size={18} />
        <span><small>Gübre · Pusula kararı</small>{almond?.status === 'ok' ? (
          <><strong>{almond.season}: dekara ~{Math.round(almond.applyKgDa)} kg azot (~{Math.round(almond.ureaKgDa)} kg üre)</strong><small>{almond.yieldSource === 'default' ? '100 kg iç verim varsayımı · ' : ''}{decision.short}</small></>
        ) : walnut?.status === 'ok' ? (
          <><strong>{walnut.season}: dekara azot damlada ~{Math.round(walnut.drip.nKgDa)}, serpmede ~{Math.round(walnut.broadcast.nKgDa)} kg</strong><small>{walnut.yieldSource === 'default' ? '200 kg verim varsayımı · ' : ''}{decision.short}</small></>
        ) : walnut?.status === 'young' ? (
          <><strong>{walnut.season}: ağaç başına {walnut.minG}–{walnut.maxG} g azot</strong><small>{decision.short}</small></>
        ) : regional?.headline ? (
          <><strong>{regional.headline}</strong><small>{regional.assumption ? `${regional.assumption} · ` : ''}{decision.short}</small></>
        ) : <strong>{decision.short}</strong>}</span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
      {open ? (
        <section className={`tp-spray-detail is-${decision.tone === 'act' ? 'watch' : decision.tone}`} style={{ gridColumn: '1 / -1' }}>
          {almond ? <AlmondNitrogenResult key={String(fieldId)} result={almond} area={num(field?.area)} yieldInput={yieldInput} onYieldChange={saveYield} onEditProfile={onEditProfile} /> : null}
          {walnut ? <WalnutNitrogenResult key={String(fieldId)} result={walnut} area={num(field?.area)} yieldKgDa={walnutYield} onYieldChange={changeWalnutYield} onEditProfile={onEditProfile} /> : null}
          {regional ? <RegionalNitrogenResult key={String(fieldId)} result={regional} pistachioYield={pistachioYield} onYieldChange={(v) => { setPistachioYield(v); savePistachioYield(fieldId, v); }} onEditProfile={onEditProfile} /> : null}
          <p>{decision.text}</p>
          {decision.facts.length ? <dl>{decision.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl> : null}
          <p className="tp-spray-source">Takvim Türkiye ortalamasıdır, bölgeye göre kayar; miktarlar dekar başına kaba değerdir. Kesin doz için toprak analizi ve ziraat mühendisi önerisi gerekir.</p>
          <button type="button" onClick={onOpenDetail}>Toprak ayrıntıları</button>
        </section>
      ) : null}
    </div>
  );
}
