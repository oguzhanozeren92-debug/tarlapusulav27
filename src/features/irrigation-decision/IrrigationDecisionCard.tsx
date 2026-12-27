import { TileArt } from '../../components/visual/TileArt';
import { TileText } from '../../components/visual/TileText';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Droplets } from 'lucide-react';
import { fetchSoilGridsProfile } from '../../services/soilGridsService';
import {
  IRRIGATION_SYSTEMS, PRESSURIZED_CONVEYANCE, decadeOf, loadWaterNeedDataset, matchRehberCrops, pickStation, systemFromFieldMethod,
} from '../water-need/services/waterNeed.service';
import { textureFromPercents } from '../planting-readiness/plantingReadiness';
import { buildIrrigationDecision, type DayWeather } from './irrigationDecision';
import { Facts, Gauge, More, Strip, Tiles, Tips, Visual, weekday } from '../../components/visual/VisualKit';
import '../spray-decision/SprayDecisionCard.css';

type Activity = { type: string; activityDate: string };
const DORMANT = /dorman|kış dinlen|kis dinlen|post_harvest|hasat sonrası/i;

async function fetchWater(lat: number, lon: number) {
  const url = 'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&daily=et0_fao_evapotranspiration,precipitation_sum&hourly=soil_moisture_9_to_27cm,soil_moisture_27_to_81cm' +
    '&forecast_days=6&timezone=Europe%2FIstanbul';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Tahmin alınamadı');
  const j = await res.json();
  const nowH = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 13).replace(' ', 'T');
  const times: string[] = j?.hourly?.time ?? [];
  let idx = times.findIndex((t) => t.slice(0, 13) === nowH);
  if (idx < 0) idx = 0;
  const a = Number(j?.hourly?.soil_moisture_9_to_27cm?.[idx]);
  const b = Number(j?.hourly?.soil_moisture_27_to_81cm?.[idx]);
  const theta = Number.isFinite(a) && Number.isFinite(b) ? (a * 18 + b * 54) / 72 : Number.isFinite(b) ? b : Number.isFinite(a) ? a : null;
  const days: DayWeather[] = (j?.daily?.time ?? []).map((d: string, i: number) => ({
    date: d, et0: j.daily.et0_fao_evapotranspiration?.[i] ?? null, rain: j.daily.precipitation_sum?.[i] ?? null,
  }));
  return { theta, days };
}

export default function IrrigationDecisionCard({ field, perennial, stageKey, stageLabel, activities, onOpenDetail }: {
  field: any; perennial: boolean; stageKey: string | null; stageLabel: string | null; activities: Activity[]; onOpenDetail: () => void;
}) {
  const crop = String(field?.crop ?? '');
  const lat = Number(field?.parcelCentroidLat ?? field?.parcel_centroid_lat ?? field?.latitude);
  const lon = Number(field?.parcelCentroidLng ?? field?.parcel_centroid_lng ?? field?.longitude);
  const [open, setOpen] = useState(false);
  const [kcInfo, setKcInfo] = useState<{ kc: number | null; inSeason: boolean } | null>(null);
  const [water, setWater] = useState<{ theta: number | null; days: DayWeather[] } | null>(null);
  const [texture, setTexture] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!crop || field?.demo || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    let alive = true;
    loadWaterNeedDataset().then((ds) => {
      if (!alive) return;
      const pick = pickStation(ds.istasyonlar, crop, { lat, lng: lon, city: field?.city ?? null });
      const variant = pick ? matchRehberCrops(crop, Object.keys(pick.station.bitkiler))[0] : null;
      const data = pick && variant ? pick.station.bitkiler[variant] : null;
      const d = decadeOf(new Date());
      const etc = data?.etc?.[d] ?? 0;
      const eto = pick?.station.eto?.[d] ?? 0;
      setKcInfo({ kc: data && eto > 0 ? etc / eto : null, inSeason: etc > 0 });
    }).catch(() => { if (alive) setKcInfo({ kc: null, inSeason: false }); });
    fetchWater(lat, lon).then((w) => { if (alive) setWater(w); }).catch(() => { if (alive) setFailed(true); });
    fetchSoilGridsProfile(lat, lon).then((p: any) => {
      if (alive) setTexture(textureFromPercents(p?.texture?.clayPercent ?? null, p?.texture?.sandPercent ?? null, p?.texture?.siltPercent ?? null));
    }).catch(() => { /* doku isteğe bağlı */ });
    return () => { alive = false; };
  }, [crop, lat, lon, field?.demo, field?.city]);

  const decision = useMemo(() => {
    if (!kcInfo || (!water && !failed)) return null;
    const last = activities.filter((a) => /sulama|irrig/i.test(a.type)).map((a) => a.activityDate.slice(0, 10)).sort().at(-1) ?? null;
    const today = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 10);
    const daysAgo = last ? Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${last}T12:00:00Z`)) / 86_400_000) : null;
    const sys = IRRIGATION_SYSTEMS.find((s) => s.id === systemFromFieldMethod(field?.irrigationMethod ?? field?.irrigation_method));
    return buildIrrigationDecision({
      perennial,
      inSeason: kcInfo.inSeason,
      kc: kcInfo.kc,
      thetaRoot: water?.theta ?? null,
      texture,
      next: water?.days ?? [],
      lastIrrigationDaysAgo: daysAgo,
      efficiency: sys?.ea ? sys.ea * PRESSURIZED_CONVEYANCE : null,
      dormant: perennial && DORMANT.test(`${stageKey ?? ''} ${stageLabel ?? ''}`),
    });
  }, [kcInfo, water, failed, texture, activities, perennial, stageKey, stageLabel, field?.irrigationMethod, field?.irrigation_method]);

  if (!crop || field?.demo) return null;

  const v = decision?.visual;
  const area = Number(field?.area) > 0 ? Number(field.area) : null;
  const num = (n: number) => Math.round(n).toLocaleString('tr-TR');
  const factOf = (label: string) => decision?.facts.find((f) => f.label === label)?.value;

  return (
    <div className="tp-field-status-summary-grid tp-spray-decision is-tone-blue">
      <button type="button" style={{ gridColumn: '1 / -1' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Droplets size={18} />
        <span><TileArt name="sulama" /><small>Sulama</small><TileText text={decision?.short ?? 'Toprak suyu hesaplanıyor…'} /></span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
      {open && decision && v ? (
        <Visual tone={decision.tone === 'act' ? 'watch' : decision.tone} label="Sulama kararı">
          {v.availPct !== null ? (
            <Gauge label="Kökteki kullanılabilir su" value={`%${v.availPct}`} percent={v.availPct} mark={v.limitPct}
              markLabel={`Çizgi: sulama sınırı (%${v.limitPct})`} tone={v.availPct <= v.limitPct ? 'watch' : undefined} />
          ) : null}
          <Tiles items={[
            v.dueInDays !== null && { label: 'Ne zaman', value: v.dueInDays === 0 ? 'Bugün' : `${v.dueInDays} gün sonra`, big: true },
            v.amountMm !== null && { label: 'Dekara su', value: `~${num(v.amountMm)} m³`, big: true, sub: v.amountIsNet ? 'net; sistem kaybı hariç' : 'sistem kaybı dahil' },
            v.amountMm !== null && area !== null && { label: 'Tüm tarlaya', value: `~${num(v.amountMm * area)} m³` },
            { label: 'Son sulama', value: factOf('Son sulama') ?? 'Kayıt yok' },
          ]} />
          <Strip title="5 günlük yağış (mm)" items={v.days.map((d) => ({
            key: d.date, top: weekday(d.date), value: d.rain === null ? '–' : num(d.rain), tone: (d.rain ?? 0) >= 1 ? 'wet' as const : undefined,
          }))} />
          <Tips items={[decision.tip]} />
          <More>
            <p>{decision.text}</p>
            <Facts items={decision.facts} />
            <p className="is-source">Kaynak: Open-Meteo toprak nemi ve buharlaşma (ET₀) tahmini, TAGEM/DSİ bitki su tüketimi rehberi (Kc), ISRIC SoilGrids toprak dokusu. Model değeridir; toprağı sahada elle de kontrol et.</p>
            <button type="button" className="tp-v-btn" onClick={onOpenDetail}>Su ihtiyacı ayrıntıları</button>
          </More>
        </Visual>
      ) : null}
    </div>
  );
}
