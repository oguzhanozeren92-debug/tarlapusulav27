import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, ChevronRight, Info, MapPin, RefreshCw, Search, Trash2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { collectPusulaContext } from '../services/pusulaContextRegistry';
import { getOrCreatePusulaDailyBrief, getPusulaDailySection } from '../services/pusulaDailyBrief';
import type { Field, Screen } from '../types';
import { fetchMarketData, type MarketData, type MarketLocation } from '../services/marketPricesService';
import {
  buildCropCards, buildFertilizers, buildFuel, familyIdOfCrop, fold, GROUP_LABELS, reachedAlarms,
  type CropCard, type CropGroup, type Point, type PriceAlarm,
} from '../features/market/marketView';
import { MARKET_PHOTOS } from '../features/market/marketPhotos';
import ClassicBottomNav from './ClassicBottomNav';
import './MarketPricesScreen.css';

type Props = {
  fields: Field[];
  selectedFieldId?: string;
  screen?: Screen | string;
  setScreen?: (screen: Screen) => void;
};
type Tab = 'crop' | 'fuel' | 'fertilizer';
const ALARM_KEY = 'tp_market_price_alarms_v3';
const DAY = 86_400_000;

const cropNameOf = (field: Field) =>
  String(
    (field as any).crop ??
      (field as any).cropName ??
      (field as any).product ??
      '',
  ).trim();

const fieldLocation = (field?: Field | null): MarketLocation => {
  if (!field) {
    return {
      label: 'Türkiye Geneli',
    };
  }

  const city = String((field as any).city ?? '').trim();
  const district = String((field as any).district ?? '').trim();

  const latitude = Number(
    (field as any).parcelCentroidLat ??
      (field as any).latitude ??
      (field as any).lat ??
      NaN,
  );

  const longitude = Number(
    (field as any).parcelCentroidLng ??
      (field as any).longitude ??
      (field as any).lng ??
      NaN,
  );

  return {
    city: city || undefined,
    district: district || undefined,
    latitude: Number.isFinite(latitude) ? latitude : undefined,
    longitude: Number.isFinite(longitude) ? longitude : undefined,
    label:
      [city, district].filter(Boolean).join(' / ') ||
      String((field as any).name ?? 'Türkiye Geneli'),
  };
};

const tl = (value?: number | null, digits = 2) => (Number.isFinite(Number(value)) && value != null
  ? new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(Number(value)) : '—');
/** Büyük fiyatta kuruş okunmaz: 610 TL, 14,5 TL. */
const price = (value: number) => tl(value, value >= 100 ? 0 : 2);
const day = (value: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(value));
const isOld = (value: string) => Date.now() - new Date(value).getTime() > 45 * DAY;
const dated = (value: string) => (isOld(value)
  ? new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(new Date(value)) : day(value));
const readAlarms = (): PriceAlarm[] => {
  try { const list = JSON.parse(window.localStorage.getItem(ALARM_KEY) ?? '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
};
const toNumber = (text: string) => Number(text.replace(/\./g, '').replace(',', '.'));

/** `cost`: mazot ve gübrede artış çiftçinin aleyhinedir, kırmızı görünür. */
function Change({ value, label, cost = false }: { value: number | null; label?: string; cost?: boolean }) {
  if (value == null) return null;
  const flat = Math.abs(value) < 0.5;
  return (
    <span className={`tp-mk-change ${flat ? 'is-flat' : (value > 0) !== cost ? 'is-up' : 'is-down'}`}>
      {flat ? null : value > 0 ? <TrendingUp size={13} strokeWidth={2.6} /> : <TrendingDown size={13} strokeWidth={2.6} />}
      {flat ? 'Değişmedi' : `%${tl(Math.abs(value), 1)}${label ? ` ${label}` : ''}`}
    </span>
  );
}

function Trend({ points, unit }: { points: Point[]; unit: string }) {
  if (points.length < 3) return null;
  const W = 320; const H = 96; const values = points.map((p) => p.price); const min = Math.min(...values); const max = Math.max(...values);
  const xy = points.map((p, i) => [6 + (i / (points.length - 1)) * (W - 12), H - 10 - ((p.price - min) / (max - min || 1)) * (H - 22)] as const);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const [lx, ly] = xy[xy.length - 1];
  return (
    <div className="tp-mk-trend">
      <div><b>Fiyatın seyri</b><span>En düşük {price(min)} · en yüksek {price(max)} {unit}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Fiyat grafiği">
        <path d={`${line}L${lx} ${H}L6 ${H}Z`} className="is-area" /><path d={line} className="is-line" /><circle cx={lx} cy={ly} r="4.5" />
      </svg>
      <div className="tp-mk-trend-days"><span>{day(points[0].date)}</span><span>{day(points[points.length - 1].date)}</span></div>
    </div>
  );
}

/** Miktar yaz, tutarı gör. */
function Calculator({ label, unit, value }: { label: string; unit: string; value: number }) {
  const [amount, setAmount] = useState('');
  const n = toNumber(amount); const ok = Number.isFinite(n) && n > 0;
  return (
    <div className="tp-mk-calc">
      <label><span>{label}</span><span className="tp-mk-input"><input inputMode="decimal" value={amount} placeholder="0" onChange={(e) => setAmount(e.target.value)} /><i>{unit}</i></span></label>
      <p>{ok ? <><small>Yaklaşık tutar</small><b>{tl(n * value, 0)} TL</b></> : <small>Miktarı yaz, bu fiyattan tutarını göstereyim.</small>}</p>
    </div>
  );
}

function CropSheet({ card, alarms, onAlarm, onRemoveAlarm, onClose }: {
  card: CropCard; alarms: PriceAlarm[]; onAlarm: (product: string, target: number) => boolean; onRemoveAlarm: (id: string) => void; onClose: () => void;
}) {
  const [key, setKey] = useState(card.main.key);
  const [target, setTarget] = useState('');
  const [note, setNote] = useState('');
  const v = card.varieties.find((x) => x.key === key) ?? card.main;
  const mine = alarms.filter((a) => fold(a.product) === v.key);
  const top = Math.max(...v.exchanges.map((e) => e.price));
  const save = () => {
    const n = toNumber(target);
    if (!Number.isFinite(n) || n <= 0) { setNote('Hedef fiyatı yaz.'); return; }
    if (n <= v.price) { setNote(`Şu anki fiyat ${price(v.price)} TL/kg. Bundan yüksek bir hedef yaz.`); return; }
    if (onAlarm(v.name, n)) { setTarget(''); setNote('Kaydedildi. Piyasa ekranını her açtığında kontrol edip haber veririm.'); } else setNote('Kaydedilemedi, tekrar dene.');
  };
  return createPortal(
    <div className="tp-mk-layer" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="tp-mk-sheet" role="dialog" aria-modal="true" aria-label={`${card.label} fiyatı`}>
        <header className="tp-mk-cover">
          <img src={MARKET_PHOTOS[card.photo]} alt="" />
          <div><h2>{card.label}</h2><span>{v.label === 'Genel' ? 'Borsa fiyatı' : v.label}</span></div>
          <button type="button" onClick={onClose} aria-label="Kapat"><X size={20} /></button>
        </header>
        <div className="tp-mk-sheet-body">
          {card.varieties.length > 1 ? (
            <div className="tp-mk-chips is-kinds" aria-label="Çeşit">
              {card.varieties.map((x) => <button key={x.key} type="button" className={x.key === v.key ? 'active' : ''} onClick={() => { setKey(x.key); setNote(''); }}>{x.label}</button>)}
            </div>
          ) : null}
          <div className={`tp-mk-now${isOld(v.date) ? ' is-old' : ''}`}>
            <small>{isOld(v.date) ? 'Son kayıt eski' : 'Son borsa fiyatı'}</small>
            <strong>{price(v.price)} <i>TL/kg</i></strong>
            <p><Change value={v.change} label="son bir ayda" /><span>{dated(v.date)}</span></p>
          </div>
          <Trend points={v.trend} unit="TL" />
          <h3>Hangi borsada kaça?</h3>
          <ul className="tp-mk-places">
            {v.exchanges.slice(0, 6).map((e) => (
              <li key={e.name} className={isOld(e.date) ? 'is-old' : ''}>
                <div><b>{e.name}</b><span>{e.km != null ? `${tl(e.km, 0)} km · ` : ''}{dated(e.date)}</span></div>
                <div className="tp-mk-bar" aria-hidden="true"><i style={{ width: `${Math.max(12, (e.price / top) * 100)}%` }} /></div>
                <strong>{price(e.price)} TL</strong>
              </li>
            ))}
          </ul>
          <Calculator key={v.key} label="Ne kadar satacaksın?" unit="kg" value={v.price} />
          <div className="tp-mk-alarm">
            <h3><Bell size={18} /> Fiyat alarmı</h3>
            {mine.map((a) => (
              <p key={a.id}><span>{a.triggeredAt ? 'Hedefe ulaştı: ' : 'Hedef: '}<b>{tl(a.targetPrice)} TL/kg</b></span>
                <button type="button" onClick={() => onRemoveAlarm(a.id)} aria-label="Alarmı sil"><Trash2 size={16} /></button></p>
            ))}
            <div><span className="tp-mk-input"><input inputMode="decimal" value={target} placeholder="Hedef fiyat" onChange={(e) => setTarget(e.target.value)} /><i>TL/kg</i></span>
              <button type="button" className="tp-mk-go" onClick={save}>Kur</button></div>
            {note ? <small role="status">{note}</small> : null}
          </div>
        </div>
      </section>
    </div>, document.body);
}

function CropTile({ card, own, alarm, onOpen }: { card: CropCard; own: boolean; alarm: boolean; onOpen: () => void }) {
  const v = card.main; const old = isOld(v.date);
  return (
    <button type="button" className={`tp-mk-tile${old ? ' is-old' : ''}${own ? ' is-own' : ''}`} onClick={onOpen}>
      <span className="tp-mk-photo"><img src={MARKET_PHOTOS[card.photo]} alt="" loading="lazy" />{own ? <em>Senin ürünün</em> : null}{alarm ? <i><Bell size={13} /></i> : null}</span>
      <b>{card.label}</b>
      <small>{v.label === 'Genel' ? 'Borsa fiyatı' : v.label}</small>
      <strong>{price(v.price)} <i>TL/kg</i></strong>
      <span className="tp-mk-foot">{old ? <span>Son kayıt {dated(v.date)}</span> : <><Change value={v.change} /><span>{day(v.date)}</span></>}</span>
    </button>
  );
}

export default function MarketPricesScreen({ fields, selectedFieldId = '', screen = 'marketHub', setScreen }: Props) {
  const realFields = useMemo(() => fields.filter((field) => !(field as any).demo), [fields]);
  const selectedField = useMemo(
    () => realFields.find((field) => String(field.id) === String(selectedFieldId)) ?? realFields[0] ?? null,
    [realFields, selectedFieldId],
  );
  const location = useMemo(() => fieldLocation(selectedField), [selectedField]);

  const [data, setData] = useState<MarketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('crop');
  const [group, setGroup] = useState<CropGroup | 'all'>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState('');
  const [city, setCity] = useState('');
  const [alarms, setAlarms] = useState<PriceAlarm[]>(readAlarms);
  const [reached, setReached] = useState<string[]>([]);

  const load = async () => {
    setLoading(true);
    try { setData(await fetchMarketData(location)); } catch { setData(null); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [location.city, location.district, location.latitude, location.longitude]);

  const cards = useMemo(() => buildCropCards(data?.cropPrices ?? [], { lat: location.latitude, lng: location.longitude }), [data, location]);
  const ownNames = useMemo(() => [...new Set(realFields.map(cropNameOf).filter(Boolean))], [realFields]);
  const ownIds = useMemo(() => new Set(ownNames.map(familyIdOfCrop).filter((id): id is string => Boolean(id))), [ownNames]);
  const ownCards = useMemo(() => {
    const first = familyIdOfCrop(selectedField ? cropNameOf(selectedField) : '');
    return cards.filter((c) => ownIds.has(c.id)).sort((a, b) => Number(b.id === first) - Number(a.id === first));
  }, [cards, ownIds, selectedField]);
  const missing = data?.cropPrices.length ? ownNames.filter((n) => !cards.some((c) => c.id === familyIdOfCrop(n))) : [];
  const shown = useMemo(() => {
    const q = fold(query);
    return cards.filter((c) => (group === 'all' || c.group === group) && (!q || fold(`${c.label} ${c.varieties.map((v) => v.name).join(' ')}`).includes(q)))
      .sort((a, b) => Number(ownIds.has(b.id)) - Number(ownIds.has(a.id)) || Number(isOld(a.main.date)) - Number(isOld(b.main.date))
        || (group === 'all' ? Object.keys(GROUP_LABELS).indexOf(a.group) - Object.keys(GROUP_LABELS).indexOf(b.group) : 0)
        || b.varieties.reduce((n, v) => n + v.count, 0) - a.varieties.reduce((n, v) => n + v.count, 0));
  }, [cards, group, query, ownIds]);
  const groups = (Object.keys(GROUP_LABELS) as CropGroup[]).filter((g) => cards.some((c) => c.group === g));

  const fuels = useMemo(() => buildFuel(data?.fuelPrices ?? []), [data]);
  const localFuel = fuels.find((f) => fold(f.city) === fold(location.city)) ?? null;
  const fuel = fuels.find((f) => f.city === city) ?? localFuel ?? fuels[0] ?? null;
  const fertilizers = useMemo(() => buildFertilizers(data?.fertilizerPrices ?? []), [data]);
  const nitrogen = fertilizers.filter((f) => f.nitrogenKg != null).sort((a, b) => a.nitrogenKg! - b.nitrogenKg!);
  const open = cards.find((c) => c.id === openId) ?? null;

  const storeAlarms = (next: PriceAlarm[]) => {
    try { window.localStorage.setItem(ALARM_KEY, JSON.stringify(next)); setAlarms(next); return true; } catch { return false; }
  };

  useEffect(() => {
    if (loading || !data || !selectedField?.id) return;

    let cancelled = false;

    const runPusula = async () => {
      const localDate =
        new Date().toLocaleDateString('en-CA');

      try {
        const own = ownCards[0] ?? null;
        const marketSnapshot = {
          selectedCrop: own?.main.name ?? '',
          crop: {
            latestRecordedDate: own?.main.date ?? null,
            averagePrice: own?.main.price ?? null,
            unit: 'TL/kg',
            changePercent: own?.main.change ?? null,
            featuredMarkets: own?.main.exchanges.slice(0, 3) ?? [],
            sources: ['TOBB'],
          },
          fuel: { location: location.label, latest: localFuel ? { city: localFuel.city, price: localFuel.price, date: localFuel.date, changePercent: localFuel.change } : null },
          fertilizer: { rows: fertilizers },
        };

        const context =
          await collectPusulaContext({
            focus: {
              module: 'market',
              screen: 'marketHub',
              title: 'Piyasa Fiyatları',
              data: marketSnapshot,
            },
            field: {
              id: String(selectedField.id),
              name: String(
                (selectedField as any).name ?? '',
              ),
              crop:
                cropNameOf(selectedField) || null,
              city:
                String(
                  (selectedField as any).city ?? '',
                ) || null,
              district:
                String(
                  (selectedField as any).district ?? '',
                ) || null,
            },
          });

        const supporting =
          (context as any)?.supportingContext ?? {};

        const response =
          await getOrCreatePusulaDailyBrief({
            field: {
              id: String(selectedField.id),
              name: String(
                (selectedField as any).name ?? '',
              ),
              crop:
                cropNameOf(selectedField) || null,
              city:
                String(
                  (selectedField as any).city ?? '',
                ) || null,
              district:
                String(
                  (selectedField as any).district ?? '',
                ) || null,
            },
            snapshot: {
              appDate: localDate,
              market: marketSnapshot,
              weather:
                supporting.weather ?? null,
              soil:
                supporting.soil ?? null,
              inventory:
                supporting.inventory ?? null,
              calendar:
                supporting.calendar ?? null,
              satellite:
                supporting.satellite ??
                supporting.map ??
                null,
            },
            forceRefresh: false,
            triggerReason: 'daily',
          });

        if (cancelled) return;

        // Pending/fallback/error durumunda Piyasa ekranı hiçbir ekstra
        // Pusula mesajı üretmez. GlobalPusulaBand bütün ekranlarda
        // aynı tek-seferlik yükleme/rehber davranışını yönetir.
        if (
          response.pending ||
          response.usedFallback ||
          response.brief?.status === 'fallback' ||
          response.brief?.status === 'generating'
        ) {
          return;
        }

        const section =
          getPusulaDailySection(
            response.brief,
            'market',
          );

        if (
          !section ||
          !section.headline ||
          !section.summary
        ) {
          return;
        }

        const confidence =
          section.confidence === 'yuksek'
            ? 'Yüksek'
            : section.confidence === 'dusuk'
              ? 'Düşük'
              : 'Orta';

        const guideText = [
          section.headline,
          section.summary,
        ]
          .filter(Boolean)
          .join('. ')
          .replace(/\.\s*\./g, '.');

        const reasonText =
          Array.isArray(section.reasons)
            ? section.reasons
                .slice(0, 2)
                .filter(Boolean)
                .join(' · ')
            : '';

        const globalDetail = {
          screen: String(
            screen || 'marketHub',
          ),
          fieldName: String(
            (selectedField as any).name ?? '',
          ),
          fieldId:
            String(selectedField.id),
          crop:
            cropNameOf(selectedField),
          autoEligible: true,
          insight: {
            id: `daily-market-${
              response.brief?.id || localDate
            }`,
            gozlem: guideText,
            yonlendirme:
              reasonText || undefined,
            guven_skoru: confidence,
          },
        };

        try {
          window.sessionStorage.setItem(
            `tp_pusula_screen_insight_${String(
              screen || 'marketHub',
            )}`,
            JSON.stringify(globalDetail),
          );
        } catch {
          // Canlı event yeterli.
        }

        // Sadece gerçek günlük yorum hazır olduğunda event gönder.
        window.dispatchEvent(
          new CustomEvent(
            'tp-pusula-insight',
            {
              detail: globalDetail,
            },
          ),
        );
      } catch (error) {
        console.error(
          'Pusula günlük piyasa brief hatası:',
          error,
        );
        // Kullanıcıya modüle özel hata/rehber mesajı gönderme.
      }
    };

    void runPusula();

    return () => {
      cancelled = true;
    };
  }, [
    data,
    loading,
    selectedField?.id,
    screen,
  ]);

  // Hedefe ulaşan alarm: ekranda yazar, izin varsa bildirim de gönderir.
  useEffect(() => {
    if (loading || !cards.length) return;
    const hits = reachedAlarms(alarms, cards);
    if (!hits.length) return;
    const lines = hits.map((h) => `${h.name} ${tl(h.price)} TL/kg oldu, hedefin ${tl(h.alarm.targetPrice)} TL idi.`);
    setReached((current) => [...current, ...lines]);
    storeAlarms(alarms.map((a) => { const h = hits.find((x) => x.alarm.id === a.id); return h ? { ...a, triggeredAt: new Date().toISOString(), currentPrice: h.price } : a; }));
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        lines.forEach((body, i) => {
          const options = { body, tag: `market-alarm-${hits[i].alarm.id}` };
          if ('serviceWorker' in navigator) void navigator.serviceWorker.getRegistration().then((reg) => { if (reg) void reg.showNotification('TarlaPusula fiyat alarmı', options); else new Notification('TarlaPusula fiyat alarmı', options); });
          else new Notification('TarlaPusula fiyat alarmı', options);
        });
      }
    } catch { /* ekrandaki yazı yeterli */ }
  }, [alarms, cards, loading]);

  const tabs: Array<[Tab, string]> = [['crop', 'Ürün'], ['fuel', 'Mazot'], ['fertilizer', 'Gübre']];
  const empty = (text: string) => <div className="tp-mk-empty">{loading ? 'Fiyatlar geliyor…' : text}</div>;

  return (
    <div className="tp-market-ref-page tp-mk">
      <main className="tp-market-ref-main">
        <header className="tp-mk-head">
          <div><h1>Piyasa Fiyatları</h1><p><MapPin size={14} /> {location.label}</p></div>
          <button type="button" onClick={() => void load()} disabled={loading} aria-label="Fiyatları yenile"><RefreshCw size={18} className={loading ? 'is-spin' : ''} /></button>
        </header>

        <nav className="tp-mk-tabs" aria-label="Fiyat türü">
          {tabs.map(([id, label]) => <button key={id} type="button" className={activeTab === id ? 'active' : ''} onClick={() => setActiveTab(id)}>{label}</button>)}
        </nav>

        {reached.length ? <div className="tp-mk-hit" role="status"><Bell size={18} /><div>{reached.map((t) => <p key={t}>{t}</p>)}</div><button type="button" onClick={() => setReached([])} aria-label="Kapat"><X size={16} /></button></div> : null}

        {activeTab === 'crop' ? (
          <>
            <label className="tp-mk-search"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ürün ara: badem, arpa, nohut" /></label>
            <div className="tp-mk-chips" aria-label="Ürün grubu">
              <button type="button" className={group === 'all' ? 'active' : ''} onClick={() => setGroup('all')}>Hepsi</button>
              {groups.map((g) => <button key={g} type="button" className={group === g ? 'active' : ''} onClick={() => setGroup(g)}>{GROUP_LABELS[g]}</button>)}
            </div>
            {missing.length && group === 'all' && !query ? <p className="tp-mk-miss"><Info size={15} /> {missing.join(', ')} için borsada fiyat kaydı yok.</p> : null}
            {shown.length ? (
              <div className="tp-mk-grid">{shown.map((c) => <CropTile key={c.id} card={c} own={ownIds.has(c.id)} alarm={alarms.some((a) => !a.triggeredAt && c.varieties.some((v) => v.key === fold(a.product)))} onOpen={() => setOpenId(c.id)} />)}</div>
            ) : empty(query ? 'Bu isimde ürün bulamadım.' : 'Fiyat kaydı alınamadı. Yenile düğmesine bas.')}
          </>
        ) : null}

        {activeTab === 'fuel' ? (fuel ? (
          <>
            <section className="tp-mk-hero"><img src={MARKET_PHOTOS.mazot} alt="" />
              <div><span>{fuel.city} · motorin</span><strong>{tl(fuel.price)} <i>TL/litre</i></strong><p><Change cost value={fuel.change} label="son bir ayda" /><span>{day(fuel.date)}</span></p></div></section>
            {location.city && !localFuel ? <p className="tp-mk-miss"><Info size={15} /> {location.city} için kayıt yok, {fuel.city} gösteriliyor.</p> : null}
            <Trend points={fuel.trend} unit="TL" />
            <Calculator key={fuel.city} label="Kaç litre alacaksın?" unit="litre" value={fuel.price} />
            <h2 className="tp-mk-title">En uygun markalar</h2>
            <ul className="tp-mk-list">{fuel.brands.slice(0, 5).map((b, i) => <li key={b.name} className={i === 0 ? 'is-best' : ''}><b>{b.name}</b><span>{fuel.price - b.price >= 0.05 ? `Ortalamadan ${tl(fuel.price - b.price)} TL ucuz` : 'Ortalama fiyat'}</span><strong>{tl(b.price)} TL</strong></li>)}</ul>
            <h2 className="tp-mk-title">Diğer iller</h2>
            <div className="tp-mk-cities">{fuels.filter((f) => f.city !== fuel.city).map((f) => <button key={f.city} type="button" onClick={() => { setCity(f.city); document.querySelector('.tp-mk-head')?.scrollIntoView({ behavior: 'smooth' }); }}><b>{f.city}</b><strong>{tl(f.price)}</strong><small>{day(f.date)}</small></button>)}</div>
          </>
        ) : empty('Mazot fiyatı alınamadı. Yenile düğmesine bas.')) : null}

        {activeTab === 'fertilizer' ? (fertilizers.length ? (
          <>
            <section className="tp-mk-hero"><img src={MARKET_PHOTOS.gubre} alt="" />
              <div><span>50 kiloluk çuval</span><strong className="is-text">Türkiye ortalaması</strong><p><span>{new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(new Date(fertilizers[0].date))} fiyatları</span></p></div></section>
            <ul className="tp-mk-list is-bags">{fertilizers.map((f) => <li key={f.id}><b>{f.name}</b><span>Tonu {tl(f.ton, 0)} TL</span><strong>{tl(f.bag, 0)} TL</strong><Change cost value={f.change} label="önceki aya göre" /></li>)}</ul>
            {nitrogen.length > 1 ? (
              <section className="tp-mk-nitro"><h2>Azotun kilosu kaça geliyor?</h2>
                {nitrogen.map((f, i) => <div key={f.id} className={i === 0 ? 'is-best' : ''}><b>{f.name}</b><i><u style={{ width: `${(f.nitrogenKg! / nitrogen[nitrogen.length - 1].nitrogenKg!) * 100}%` }} /></i><strong>{tl(f.nitrogenKg, 0)} TL</strong></div>)}
                <p>Çuval fiyatı yanıltabilir. En ucuz azot şu an {nitrogen[0].name}. Hangisini atacağına toprak analizi ve dönem karar verir.</p></section>
            ) : null}
          </>
        ) : empty('Gübre fiyatı alınamadı. Yenile düğmesine bas.')) : null}

        <p className="tp-mk-source"><ChevronRight size={14} /> {activeTab === 'crop' ? 'Kaynak: TOBB ticaret borsaları. Son kayıtlı işlemlerdir, anlık fiyat değildir. Kaliteye göre değişir.'
          : activeTab === 'fuel' ? 'Kaynak: EPDK. Markaların bildirdiği son fiyattır, pompada küçük fark olabilir.'
            : 'Kaynak: TZOB aylık ortalaması. Çuval fiyatı ton fiyatından hesaplanır, bayide değişebilir.'}</p>
      </main>

      <ClassicBottomNav activeScreen="marketHub" setScreen={setScreen} />
      {open ? <CropSheet key={open.id} card={open} alarms={alarms} onClose={() => setOpenId('')} onRemoveAlarm={(id) => storeAlarms(alarms.filter((a) => a.id !== id))}
        onAlarm={(product, targetPrice) => storeAlarms([{ id: `market-alarm-${Date.now()}`, product, targetPrice, triggeredAt: null }, ...alarms])} /> : null}
    </div>
  );
}
