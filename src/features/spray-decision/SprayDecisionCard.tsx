import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, SprayCan } from 'lucide-react';
import { calendarForCrop, splitByMonth } from '../pest-calendar/data/pestCalendar';
import { fetchHourlySprayForecast } from '../weather/services/hourlySprayForecast';
import { nextHarvestWindow } from '../orchard-harvest-readiness/services/harvestReadiness.service';
import { buildSprayDecision, type SprayHourIn } from './sprayDecision';
import './SprayDecisionCard.css';

type Activity = { type: string; activityDate: string };

function bloomMonth(crop: string) {
  const c = crop.toLocaleLowerCase('tr-TR');
  if (/badem/.test(c)) return 2;
  if (/(kayısı|kayisi|kiraz|vişne|visne|şeftali|seftali|nektarin|erik)/.test(c)) return 3;
  if (/(armut|elma|ayva|ceviz|antep|fıstık|fistik|üzüm|uzum|bağ|asma|incir|nar|zeytin)/.test(c)) return 4;
  return null;
}

const localIso = (ms: number) =>
  new Date(ms).toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 16).replace(' ', 'T');

export default function SprayDecisionCard({ field, perennial, stageKey, stageLabel, activities, onOpenDetail }: {
  field: any;
  perennial: boolean;
  stageKey: string | null;
  stageLabel: string | null;
  activities: Activity[];
  onOpenDetail: () => void;
}) {
  const crop = String(field?.crop ?? '');
  const lat = Number(field?.parcelCentroidLat ?? field?.parcel_centroid_lat ?? field?.latitude);
  const lon = Number(field?.parcelCentroidLng ?? field?.parcel_centroid_lng ?? field?.longitude);
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState<SprayHourIn[] | null>(null);

  // Saatlik ilaçlama havası doğrudan cihazdan (Open-Meteo); Supabase isteği yok.
  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || field?.demo) return;
    let alive = true;
    fetchHourlySprayForecast(lat, lon)
      .then((data) => {
        if (!alive) return;
        const now = Date.now() - 3600_000;
        setHours(data.hours.filter((h) => h.time >= now).slice(0, 48).map((h) => ({
          time: localIso(h.time), windKmh: h.windKmh, gustKmh: h.gustKmh, rainChance: h.rainChance,
          rainMm: h.rainMm, tempC: h.temperatureC, isDay: h.isDay,
        })));
      })
      .catch(() => { if (alive) setHours([]); });
    return () => { alive = false; };
  }, [lat, lon, field?.demo]);

  const decision = useMemo(() => {
    const now = new Date();
    const cal = calendarForCrop(crop);
    const monthPests = cal ? splitByMonth(cal, now.getMonth() + 1).thisMonth : [];
    const last = activities
      .filter((a) => /ilaç|ilac|zirai mücadele|spray|püskürt/i.test(a.type))
      .map((a) => a.activityDate.slice(0, 10))
      .sort()
      .at(-1) ?? null;
    return buildSprayDecision({
      crop, perennial, stageKey, stageLabel, bloomMonth: perennial ? bloomMonth(crop) : null,
      calendarName: cal?.ad ?? null, monthPests, lastSprayDate: last,
      harvestStart: perennial ? nextHarvestWindow(crop, now)?.date ?? null : null,
      hours, now,
    });
  }, [crop, perennial, stageKey, stageLabel, activities, hours]);

  if (!crop || field?.demo) return null;

  return (
    <div className="tp-field-status-summary-grid tp-spray-decision">
      <button type="button" style={{ gridColumn: '1 / -1' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <SprayCan size={18} />
        <span><small>İlaçlama · Pusula kararı</small><strong>{decision.short}</strong></span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
      {open ? (
        <section className={`tp-spray-detail is-${decision.tone}`} style={{ gridColumn: '1 / -1' }}>
          <p>{decision.text}</p>
          <dl>
            {decision.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
          </dl>
          {decision.pests.length ? (
            <ul>
              {decision.pests.slice(0, 4).map((p) => (
                <li key={p.id}><b>{p.ad}</b>{p.esik ? ` · Eşik: ${p.esik}` : p.izleme ? ` · ${p.izleme}` : ` · ${p.zaman}`}</li>
              ))}
            </ul>
          ) : null}
          <p className="tp-spray-source">Takvim: Tarım ve Orman Bakanlığı Zirai Mücadele Teknik Talimatları. İlaç ve doz için e-reçete gerekir; bu bölüm reçete yerine geçmez.</p>
          <button type="button" onClick={onOpenDetail}>Zararlı takvimini aç</button>
        </section>
      ) : null}
    </div>
  );
}
