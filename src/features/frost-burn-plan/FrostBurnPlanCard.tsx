import { TileArt } from '../../components/visual/TileArt';
import { TileText } from '../../components/visual/TileText';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Flame } from 'lucide-react';
import { loadFrostPocketSnapshot } from '../frost-pocket/services/frostPocket.service';
import {
  DEFAULT_BURN_SETTINGS, burnEffectiveness, directionName, estimateBales, findBurnWindow, outerRing, planBurnPoints,
  type BurnWindow, type HourPoint,
} from './frostBurnPlan';
import { More, Strip, Tiles, Tips, Visual } from '../../components/visual/VisualKit';
import FrostInsightPanel from './FrostInsightPanel';
import { applyColdPool, bloomRange, possiblePhases } from './frostInsight';
import { loadFrostInsight, readCachedInsight, type FrostInsight } from './frostInsight.service';
import './FrostBurnPlanCard.css';

// Çiçeklenme başlangıç ayı (yaklaşık, Türkiye ortalaması) — don_policy ile aynı tablo.
function bloomMonth(crop: string) {
  const c = crop.toLocaleLowerCase('tr-TR');
  if (/badem/.test(c)) return 2;
  if (/(kayısı|kayisi|kiraz|vişne|visne|şeftali|seftali|nektarin|erik)/.test(c)) return 3;
  if (/^nar|nar$/.test(c)) return 5;
  if (/(armut|elma|ayva|ceviz|antep|fıstık|fistik|üzüm|uzum|bağ|asma|incir|ahududu|çilek|cilek|dut)/.test(c)) return 4;
  return null;
}

const hhmm = (iso: string) => iso.slice(11, 16);
const dayLabel = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }).format(new Date(`${iso.slice(0, 10)}T12:00:00`));

const shortDay = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`));

async function fetchNightHours(lat: number, lon: number): Promise<HourPoint[]> {
  const url = 'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,is_day' +
    '&forecast_days=2&timezone=Europe%2FIstanbul&wind_speed_unit=kmh';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Saatlik tahmin alınamadı.');
  const j = await res.json();
  const now = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 13).replace(' ', 'T');
  const h = j?.hourly ?? {};
  return (h.time ?? []).map((t: string, i: number) => ({
    time: t,
    tempC: h.temperature_2m?.[i] ?? null,
    windKmh: h.wind_speed_10m?.[i] ?? null,
    windFromDeg: h.wind_direction_10m?.[i] ?? null,
    cloudPct: h.cloud_cover?.[i] ?? null,
    isDay: h.is_day?.[i] === 1 ? true : h.is_day?.[i] === 0 ? false : null,
  })).filter((x: HourPoint) => x.time.slice(0, 13) >= now).slice(0, 36);
}

export default function FrostBurnPlanCard({ field, onBeforeMap }: { field: any; onBeforeMap?: () => void }) {
  const crop = String(field?.crop ?? '');
  const bloom = bloomMonth(crop);
  const lat = Number(field?.parcelCentroidLat ?? field?.parcel_centroid_lat ?? field?.latitude);
  const lon = Number(field?.parcelCentroidLng ?? field?.parcel_centroid_lng ?? field?.longitude);
  const geometry = field?.parcelGeometry ?? field?.parcel_geometry ?? null;
  const ring = useMemo(() => outerRing(geometry), [geometry]);
  const month = new Date().getMonth() + 1;
  const fieldId = String(field?.id ?? '');
  const located = Number.isFinite(lat) && Number.isFinite(lon);
  const todayIso = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const [insight, setInsight] = useState<FrostInsight | null>(() => (located ? readCachedInsight(fieldId, crop, lat, lon) : null));
  const [insightError, setInsightError] = useState('');
  const range = bloomRange(insight?.bloom);
  const monthSensitive = bloom !== null && month >= bloom && month <= 5;
  // Takvim ayı ya da çiçek tahmini hassas dönemi gösteriyorsa kart uyanıktır.
  const sensitive = monthSensitive || (range !== null && possiblePhases(todayIso, range).some((p) => p !== 'pre'));
  const critical = -1;

  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState<HourPoint[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Saatlik tahmin doğrudan cihazdan; yalnız hassas dönemde ya da kart açılınca çekilir.
  useEffect(() => {
    if (bloom === null || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (!sensitive && !open) return;
    if (hours) return;
    let alive = true;
    fetchNightHours(lat, lon).then((h) => { if (alive) setHours(h); }).catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [bloom, sensitive, open, lat, lon, hours]);

  // Arazi, kritik sıcaklık ve çiçek tahmini: kart açılınca ya da hassas ayda, günde bir kez.
  useEffect(() => {
    if (bloom === null || field?.demo || !ring || !located || insight) return;
    if (!monthSensitive && !open) return;
    let alive = true;
    setInsightError('');
    loadFrostInsight(fieldId, crop, lat, lon)
      .then((value) => { if (alive) setInsight(value); })
      .catch((e) => { if (alive) setInsightError(e instanceof Error ? e.message : 'Arazi bilgisi alınamadı.'); });
    return () => { alive = false; };
  }, [bloom, crop, field?.demo, fieldId, insight, lat, located, lon, monthSensitive, open, ring]);

  const refreshInsight = () => {
    loadFrostInsight(fieldId, crop, lat, lon, true).then(setInsight)
      .catch(() => setInsightError('Tarih kaydedildi ama ekran yenilenemedi; kartı sonra tekrar aç.'));
  };

  const burnWin = useMemo(
    () => (hours ? findBurnWindow(applyColdPool(hours, insight?.terrain?.frost_adjust_c), critical) : null),
    [hours, insight],
  );
  const eff = burnWin ? burnEffectiveness(burnWin, critical) : null;

  if (bloom === null || field?.demo || !ring) return null;

  const showOnMap = async (w: BurnWindow | null, preview: boolean) => {
    setBusy(true);
    try {
      const windFrom = w?.windFromDeg ?? hours?.find((x) => x.isDay === false)?.windFromDeg ?? hours?.[0]?.windFromDeg ?? null;
      const windKmh = w?.windKmh ?? hours?.[0]?.windKmh ?? null;
      let pockets: Array<{ lon: number; lat: number }> = [];
      try {
        const snap = await loadFrostPocketSnapshot(String(field.id));
        pockets = snap.terrain.cells.filter((c) => c.susceptibility === 'high').map((c) => ({ lon: c.longitude, lat: c.latitude }));
      } catch { /* don cebi verisi isteğe bağlı */ }
      const points = planBurnPoints({ ring, windFromDeg: windFrom, windKmh, pockets });
      onBeforeMap?.();
      globalThis.setTimeout(() => {
        globalThis.dispatchEvent(new CustomEvent('tp:home-map-show-burn-points', {
          detail: {
            fieldId: String(field.id),
            points,
            windFromDeg: windFrom,
            title: preview ? 'Örnek don planı' : `Don planı · ${hhmm(w!.startTime)}–${hhmm(w!.endTime)}`,
            summary: `${points.length} nokta · rüzgâr ${directionName(windFrom) ?? 'sakin'} yönünden`,
          },
        }));
      }, 180);
    } finally {
      setBusy(false);
    }
  };

  // Önümüzdeki gecenin saatleri (en çok 7 hücre), planla aynı arazi düzeltmesiyle.
  const night = (() => {
    const list = applyColdPool(hours ?? [], insight?.terrain?.frost_adjust_c);
    const start = list.findIndex((h) => h.isDay === false);
    if (start < 0) return [];
    const rest = list.slice(start);
    const end = rest.findIndex((h) => h.isDay !== false);
    const dark = end < 0 ? rest : rest.slice(0, end);
    const step = Math.max(1, Math.ceil(dark.length / 7));
    return dark.filter((h, i) => i % step === 0 && h.tempC !== null);
  })();
  const pointsPreview = burnWin ? planBurnPoints({ ring, windFromDeg: burnWin.windFromDeg, windKmh: burnWin.windKmh }).length : null;
  const short = !sensitive
    ? range && !range.observed
      ? `Tahmini çiçek ${shortDay(range.earliest)} – ${shortDay(range.latest)}`
      : month >= 6 && month <= 10 ? 'Don dönemi geçti · şu an gerek yok' : 'Kış dinlenmesi · şu an gerek yok'
    : !hours ? (error ? 'Tahmin alınamadı' : 'Gece tahmini okunuyor…')
      : burnWin ? `${hhmm(burnWin.startTime)}–${hhmm(burnWin.endTime)} yak · ${pointsPreview} nokta`
        : 'Önümüzdeki 36 saatte don yok';

  return (
    <div className="tp-field-status-summary-grid tp-burn-plan is-tone-teal">
      <button type="button" style={{ gridColumn: '1 / -1' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Flame size={18} />
        <span><TileArt name="don" /><small>Don gecesi planı</small><TileText text={short} /></span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
      {open ? (
        <Visual tone={burnWin ? (eff?.level === 'poor' ? 'bad' : 'watch') : undefined} label="Don gecesi planı">
          {burnWin ? (
            <>
              <Tiles items={[
                { label: `En düşük · ${dayLabel(burnWin.minTime)}`, value: `${burnWin.minTempC.toLocaleString('tr-TR', { maximumFractionDigits: 1 }).replace('-', '−')} °C`, sub: `saat ${hhmm(burnWin.minTime)}`, big: true },
                { label: 'Yakma saati', value: `${hhmm(burnWin.startTime)}–${hhmm(burnWin.endTime)}`, sub: 'güneş ısıtana dek sürdür', big: true },
                { label: 'Ateş noktası', value: `${pointsPreview}` },
                { label: 'Balya', value: `~${estimateBales(pointsPreview ?? 0, burnWin.hours)}` },
                { label: 'Rüzgâr', value: `${directionName(burnWin.windFromDeg) ?? 'sakin'}${burnWin.windKmh !== null ? ` · ${burnWin.windKmh} km/sa` : ''}` },
              ]} />
              <Tips items={eff?.notes ?? []} />
              <button type="button" className="tp-v-btn is-primary is-wide" disabled={busy} onClick={() => void showOnMap(burnWin, false)}>
                {busy ? 'Hazırlanıyor…' : 'Yakma noktalarını haritada göster'}
              </button>
            </>
          ) : (
            <p>{sensitive ? '36 saat içinde çiçeğe zarar verecek don beklenmiyor.' : month >= 6 && month <= 10 ? 'Bu yılın don dönemi geçti. Plan, gelecek çiçek döneminde yeniden çıkar.' : 'Ağaçlar kış dinlenmesinde. Plan, çiçek dönemindeki don gecelerinde çıkar.'}</p>
          )}
          <Strip title="Gece sıcaklığı (°C)" items={night.map((h) => ({
            key: h.time, top: hhmm(h.time), value: `${Math.round(h.tempC as number)}`.replace('-', '−'), tone: (h.tempC as number) <= critical ? 'bad' as const : (h.tempC as number) <= 1 ? 'watch' as const : undefined,
          }))} />
          {insight ? (
            <FrostInsightPanel fieldId={fieldId} insight={insight} today={todayIso} onSaved={refreshInsight} />
          ) : (
            <p role="status">{insightError || 'Arazi, çiçek tahmini ve kritik sıcaklıklar okunuyor…'}</p>
          )}
          {insight && insightError ? <p>{insightError}</p> : null}
          {burnWin ? null : (
            <button type="button" className="tp-v-btn is-wide" disabled={busy || !hours} onClick={() => void showOnMap(null, true)}>
              {busy ? 'Hazırlanıyor…' : !hours ? 'Tahmin okunuyor…' : 'Örnek planı haritada gör'}
            </button>
          )}
          <h4>Güvenlik</h4>
          <Tips items={[
            'Lastik ve plastik yakma: zehirli ve yasak',
            'Ateşi gövdeden ve kuru ottan uzak tut',
            'Yanında su bulundur, başından ayrılma',
            'Yerel yasak ve izinlere uy',
          ]} />
          <More title="Yöntem ve sınırları">
            <p>Rüzgârsız, açık gecelerde 1–1,5 °C kazandırabilir; şiddetli ya da rüzgârlı donda yetersiz kalabilir.</p>
            <p>Kenar noktaları rüzgârın geldiği tarafa {DEFAULT_BURN_SETTINGS.edgeSpacingM} m, iç noktalar {DEFAULT_BURN_SETTINGS.interiorSpacingM} m arayla; soğuk hava biriken çukurlara ek nokta konur. Çok sayıda küçük ateş, az sayıda büyük ateşten iyidir. Yakmaya hava +1 °C'ye inince başlanır.</p>
          </More>
        </Visual>
      ) : null}
    </div>
  );
}
