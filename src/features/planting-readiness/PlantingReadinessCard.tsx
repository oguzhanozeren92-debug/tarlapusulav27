import { TileArt } from '../../components/visual/TileArt';
import { TileText } from '../../components/visual/TileText';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronRight, CircleAlert, CircleHelp, Sprout, XCircle } from 'lucide-react';
import { fetchSoilGridsProfile, type SoilGridsProfile } from '../../services/soilGridsService';
import {
  PLANTING_CROPS, evaluatePlanting, fetchSoilReadiness, savePlantingCrop, savedPlantingCrop,
  type CheckState, type SoilReadinessData,
} from './plantingReadiness';
import { More } from '../../components/visual/VisualKit';
import './PlantingReadinessCard.css';

function textureClass(profile: SoilGridsProfile | null): string | null {
  const clay = profile?.texture?.clayPercent ?? null;
  const sand = profile?.texture?.sandPercent ?? null;
  const silt = profile?.texture?.siltPercent ?? null;
  if (clay === null || sand === null || silt === null) return null;
  if (clay >= 40) return 'Killi';
  if (sand >= 70) return 'Kumlu';
  if (silt >= 50) return 'Siltli';
  if (clay >= 27 && sand <= 52) return 'Killi tın';
  if (sand >= 43) return 'Kumlu tın';
  return 'Tınlı';
}

const ICON: Record<CheckState, ReactNode> = {
  ok: <CheckCircle2 size={17} aria-hidden="true" />,
  warn: <CircleAlert size={17} aria-hidden="true" />,
  bad: <XCircle size={17} aria-hidden="true" />,
  unknown: <CircleHelp size={17} aria-hidden="true" />,
};

export default function PlantingReadinessCard({ field, compact = false }: { field: any; compact?: boolean }) {
  const fieldId = String(field?.id ?? '');
  const lat = Number(field?.parcelCentroidLat ?? field?.parcel_centroid_lat ?? field?.latitude);
  const lng = Number(field?.parcelCentroidLng ?? field?.parcel_centroid_lng ?? field?.longitude);
  const [cropKey, setCropKey] = useState<string | null>(() => (fieldId ? savedPlantingCrop(fieldId) : null));
  const [data, setData] = useState<SoilReadinessData | null>(null);
  const [soil, setSoil] = useState<SoilGridsProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pickOpen, setPickOpen] = useState(false);
  const [open, setOpen] = useState(!compact);

  useEffect(() => { setCropKey(fieldId ? savedPlantingCrop(fieldId) : null); setData(null); setError(''); }, [fieldId]);

  // Veri yalnız ürün seçilince çekilir; seçim yokken hiç istek atılmaz.
  useEffect(() => {
    if (!cropKey || !fieldId || field?.demo || data) return;
    let alive = true;
    setLoading(true); setError('');
    fetchSoilReadiness(fieldId)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Toprak verisi alınamadı.'); })
      .finally(() => { if (alive) setLoading(false); });
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      fetchSoilGridsProfile(lat, lng).then((p) => { if (alive) setSoil(p); }).catch(() => { /* doku isteğe bağlı */ });
    }
    return () => { alive = false; };
  }, [cropKey, fieldId, field?.demo, data, lat, lng]);

  const crop = PLANTING_CROPS.find((c) => c.key === cropKey) ?? null;
  const texture = textureClass(soil);
  const verdict = useMemo(() => (crop && data ? evaluatePlanting(crop, data, texture) : null), [crop, data, texture]);

  // Çok yıllık ürün (badem, ceviz, bağ…) ekili tarlada "ne ekeceksin" sorusu anlamsız: gösterme.
  const cycle = String(field?.cropCycle ?? field?.crop_cycle ?? '').toLowerCase();
  const perennialName = /badem|ceviz|fındık|fistik|fıstık|zeytin|elma|armut|kayısı|kiraz|vişne|şeftali|erik|nar|incir|üzüm|bağ|asma|çay|narenciye|portakal|limon|mandalina|ayva|dut|kestane|antep/i
    .test(String(field?.crop ?? ''));
  if (!fieldId || field?.demo || cycle === 'perennial' || (!cycle && perennialName)) return null;

  const choose = (key: string | null) => {
    setCropKey(key);
    savePlantingCrop(fieldId, key);
  };

  const tile = compact ? (
    <div className="tp-field-status-summary-grid tp-plant-ready-tile is-tone-green">
      <button type="button" style={{ gridColumn: '1 / -1' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Sprout size={18} />
        <span>
          <TileArt name="ekim" /><small>Ekim zamanı{crop ? ` · ${crop.label}` : ''}</small>
          <TileText text={!crop ? 'Ne ekeceksin? Seç' : verdict ? verdict.short : loading ? 'Kontrol ediliyor…' : error ? 'Veri alınamadı' : '—'} />
        </span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
    </div>
  ) : null;
  if (compact && !open) return tile;

  return (
    <>
    {tile}
    <section className={`tp-plant-ready${compact ? ' is-compact' : ''}`} aria-label="Ekim zamanı">
      <header>
        <span aria-hidden="true"><Sprout size={19} /></span>
        <div>
          <small>EKİM ZAMANI · NASA toprak nemi</small>
          <strong>{crop ? (verdict?.headline ?? (loading ? 'Toprak kontrol ediliyor…' : 'Toprak durumu')) : 'Ne ekeceksin?'}</strong>
        </div>
      </header>

      {!crop ? (
        <>
          {pickOpen || compact ? (
            <>
              <p className="tp-plant-ready-lead">Ne ekeceksin?</p>
              <div className="tp-plant-ready-crops">
                {PLANTING_CROPS.map((c) => (
                  <button type="button" key={c.key} onClick={() => { setPickOpen(false); choose(c.key); }}>{c.label}</button>
                ))}
              </div>
            </>
          ) : (
            <button type="button" className="tp-plant-ready-open" onClick={() => setPickOpen(true)}>
              Ürün seç, toprağın ekime hazır mı bakalım
            </button>
          )}
        </>
      ) : (
        <>
          <div className="tp-plant-ready-selected">
            <span>Ekilecek: <b>{crop.label}</b></span>
            <button type="button" onClick={() => choose(null)}>Değiştir</button>
          </div>
          {error ? <p className="tp-plant-ready-error">{error}</p> : null}
          {verdict ? (
            <div className={`tp-plant-ready-verdict is-${verdict.status}`}>
              <ul>
                {verdict.checks.map((c) => (
                  <li key={c.key} className={`is-${c.state}`}>
                    {ICON[c.state]}
                    <span><b>{c.label}</b>{c.text}</span>
                  </li>
                ))}
              </ul>
              {verdict.notes.map((n) => <p key={n} className="tp-plant-ready-note">{n}</p>)}
            </div>
          ) : loading ? <p className="tp-plant-ready-lead">NASA ve hava verisi okunuyor…</p> : null}
          <More title="Kaynak">
            <p className="is-source">NASA POWER (MERRA-2) bölgesel toprak nemi, Open-Meteo toprak sıcaklığı ve tahmin, ISRIC SoilGrids tahmini toprak dokusu. Karar desteğidir; tavı sahada elle de kontrol et.</p>
          </More>
        </>
      )}
    </section>
    </>
  );
}
