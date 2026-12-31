import { useEffect, useMemo, useState } from 'react';
import { Bug, ChevronDown, ExternalLink } from 'lucide-react';
import type { Field } from '../../../types';
import { calendarForCrop, entryMonths, splitByMonth, type PestEntry } from '../data/pestCalendar';
import { PEST_SOURCES } from '../data/sources';
import {
  EST_BASE, MILDIYO, dayReachingTarget, effectiveTemperatureSum, isMildiyoDay, isoDay, loadPestWeather, type TempDay,
} from '../services/pestWeather.service';
import { dryDays } from '../services/pestReminder';
import { More, Strip, Tiles, Tips, weekday } from '../../../components/visual/VisualKit';
import { pestImageFor } from '../data/pestImages';
import NearbySurveys from './NearbySurveys';
import { nearbySurveys } from '../data/pestSurveys';
import './FieldPestCalendarCard.css';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MONTH_SHORT = ['O', 'Ş', 'M', 'N', 'M', 'H', 'T', 'A', 'E', 'E', 'K', 'A'];
const KIND_LABEL = { zararli: 'Zararlı', hastalik: 'Hastalık', yabanciot: 'Yabancı ot' } as const;
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(`${iso}T00:00:00`));
const fmt = (v: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(v);

const biofixKey = (fieldId: string | number, entryId: string) => `tp-pest-biofix:${fieldId}:${entryId}`;
const readBiofix = (fieldId: string | number, entryId: string) => {
  try { return window.localStorage.getItem(biofixKey(fieldId, entryId)) || ''; } catch { return ''; }
};

function EntryRow({ entry, open, onToggle }: { entry: PestEntry; open: boolean; onToggle: () => void }) {
  const src = PEST_SOURCES[entry.kaynak];
  const photo = pestImageFor(entry.latince);
  return (
    <li className={`tp-pest-entry tp-pest-${entry.tur}${open ? ' is-open' : ''}`}>
      <button type="button" onClick={onToggle} aria-expanded={open}>
        <span className="tp-pest-kind">{KIND_LABEL[entry.tur]}</span>
        <b>{entry.ad}</b>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="tp-pest-entry-body">
          {photo && (
            <figure className="tp-pest-photo">
              <img src={`/pest-images/${photo.file}`} alt={`${entry.ad} görseli`} loading="lazy" decoding="async" />
              <figcaption>
                <a href={photo.page} target="_blank" rel="noreferrer">Foto: {photo.artist || 'Wikimedia Commons'} · {photo.license}</a>
              </figcaption>
            </figure>
          )}
          {entry.latince && <i>{entry.latince}</i>}
          {entry.esik && <p className="tp-pest-box is-key"><strong>Ekonomik zarar eşiği</strong>{entry.esik}</p>}
          <p className="tp-pest-box"><strong>Ne zaman</strong>{entry.zaman}</p>
          {entry.izleme && <p className="tp-pest-box"><strong>Nasıl izlenir</strong>{entry.izleme}</p>}
          {entry.not && <p className="tp-pest-note">{entry.not}</p>}
          {src && (
            <a href={src.url} target="_blank" rel="noreferrer">
              <ExternalLink size={13} aria-hidden="true" />
              {src.kurum} · {src.baslik}{entry.sayfa ? ` · s. ${entry.sayfa}` : ''}
            </a>
          )}
        </div>
      )}
    </li>
  );
}

export default function FieldPestCalendarCard({ field }: { field: Field }) {
  const calendar = useMemo(() => calendarForCrop(field.crop), [field.crop]);
  const today = useMemo(() => new Date(), []);
  const month = today.getMonth() + 1;
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const ddEntries = useMemo(() => calendar?.girdiler.filter((e) => e.gunDerece) ?? [], [calendar]);
  const [biofix, setBiofix] = useState<Record<string, string>>({});
  const [weather, setWeather] = useState<{ past: TempDay[]; forecast: TempDay[] } | null>(null);
  const [weatherError, setWeatherError] = useState('');

  useEffect(() => {
    setOpen(null); setShowAll(false);
    setBiofix(Object.fromEntries(ddEntries.map((e) => [e.id, readBiofix(field.id, e.id)])));
  }, [field.id, ddEntries]);

  const lat = field.parcelCentroidLat ?? field.latitude ?? null;
  const lng = field.parcelCentroidLng ?? field.longitude ?? null;
  const hasMildiyo = !!calendar?.girdiler.some((e) => e.kural === 'mildiyo');
  const earliestBiofix = Object.values(biofix).filter(Boolean).sort()[0] ?? '';
  const needsWeather = !!calendar && lat !== null && lng !== null;

  useEffect(() => {
    if (!needsWeather || lat === null || lng === null) { setWeather(null); return; }
    let cancelled = false;
    const week = new Date(today); week.setDate(week.getDate() - 7);
    const start = earliestBiofix && new Date(`${earliestBiofix}T00:00:00`) < week ? new Date(`${earliestBiofix}T00:00:00`) : week;
    setWeatherError('');
    loadPestWeather(lat, lng, start, today)
      .then((w) => { if (!cancelled) setWeather(w); })
      .catch(() => { if (!cancelled) setWeatherError('Hava verisi şu an alınamadı.'); });
    return () => { cancelled = true; };
  }, [needsWeather, lat, lng, earliestBiofix, today]);

  // Takvimi olmayan ürünlerde (nohut, mercimek) yalnız makale taramaları gösterilir.
  if (!calendar) {
    if (!nearbySurveys(field.crop, lat, lng).liste.length) return null;
    return (
      <section className="tp-pest-card" aria-label="Zararlı ve hastalıklar">
        <div className="tp-pest-head">
          <span aria-hidden="true"><Bug size={20} /></span>
          <div><small>ZARARLI VE HASTALIKLAR</small><strong>{field.crop}</strong></div>
        </div>
        <NearbySurveys crop={field.crop} lat={lat} lng={lng} />
        <p className="tp-pest-foot">İlaç adı ve doz burada yer almaz; reçeteyi yetkili ziraat mühendisi yazar.</p>
      </section>
    );
  }
  const { thisMonth, phenology, other } = splitByMonth(calendar, month);
  const timeline = calendar.girdiler.filter((e) => entryMonths(e).length > 0);
  const todayIso = isoDay(today);

  const mildiyo = (() => {
    if (!hasMildiyo || !weather) return null;
    const weekAgo = new Date(today); weekAgo.setDate(weekAgo.getDate() - 7);
    const last7 = weather.past.filter((d) => d.date > isoDay(weekAgo) && d.date <= todayIso);
    return { past: last7.filter(isMildiyoDay).length, of: last7.length, next: weather.forecast.filter(isMildiyoDay).map((d) => d.date) };
  })();

  const saveBiofix = (entryId: string, value: string) => {
    setBiofix((prev) => ({ ...prev, [entryId]: value }));
    try {
      if (value) window.localStorage.setItem(biofixKey(field.id, entryId), value);
      else window.localStorage.removeItem(biofixKey(field.id, entryId));
    } catch { /* depolama kapalı */ }
  };
  const toggle = (id: string) => setOpen((cur) => (cur === id ? null : id));

  return (
    <section className="tp-pest-card" aria-label="Zararlı ve hastalık takvimi">
      <div className="tp-pest-head">
        <span aria-hidden="true"><Bug size={20} /></span>
        <div>
          <small>ZARARLI VE HASTALIK TAKVİMİ</small>
          <strong>{calendar.ad}</strong>
        </div>
      </div>

      {timeline.length > 0 && (
        <div className="tp-pest-timeline" role="img" aria-label="Aylara göre izleme takvimi">
          <div className="tp-pest-tl-row tp-pest-tl-months">
            <span />
            {MONTH_SHORT.map((m, i) => <em key={i} className={i + 1 === month ? 'is-now' : ''}>{m}</em>)}
          </div>
          {timeline.map((e) => {
            const months = entryMonths(e);
            return (
              <div key={e.id} className={`tp-pest-tl-row tp-pest-${e.tur}`}>
                <span title={e.ad}>{e.ad}</span>
                {MONTH_SHORT.map((_, i) => (
                  <i key={i} className={`${months.includes(i + 1) ? 'on' : ''}${i + 1 === month ? ' is-now' : ''}`} />
                ))}
              </div>
            );
          })}
        </div>
      )}

      <h4>{MONTHS[month - 1]} ayında izlenecekler</h4>
      {thisMonth.length ? (
        <ul className="tp-pest-list">{thisMonth.map((e) => <EntryRow key={e.id} entry={e} open={open === e.id} onToggle={() => toggle(e.id)} />)}</ul>
      ) : <p className="tp-pest-empty">Kaynaklarda bu ay için adı geçen bir izleme yok.</p>}

      {/* Ayı değil bitki dönemini (sürgün boyu, çiçeklenme, ben düşme) esas alan kayıtlar:
          külleme, mildiyö, ölükol gibi hastalıklar çoğunlukla burada. Gizli listede kalmasın. */}
      {phenology.length > 0 && (<>
        <h4>Bitki dönemine ve havaya bağlı</h4>
        <ul className="tp-pest-list">{phenology.map((e) => <EntryRow key={e.id} entry={e} open={open === e.id} onToggle={() => toggle(e.id)} />)}</ul>
      </>)}

      {weather && (() => {
        const dry = new Set(dryDays(weather.forecast.map((d) => ({ date: d.date, rain: d.rain ?? null })), todayIso));
        const risky = new Set(mildiyo?.next ?? []);
        return (
          <Strip title={`7 günlük yağış (mm)${mildiyo ? ' ve mildiyö' : ''} · koyu: yağışsız`} items={weather.forecast.filter((d) => d.date >= todayIso).slice(0, 7).map((d) => ({
            key: d.date, top: weekday(d.date), value: d.rain == null ? '–' : fmt(d.rain), sub: risky.has(d.date) ? 'mildiyö' : null,
            tone: risky.has(d.date) ? 'bad' as const : dry.has(d.date) ? 'ok' as const : 'wet' as const,
          }))} />
        );
      })()}

      {mildiyo && (
        <div className="tp-pest-mildiyo">
          <Tiles items={[
            { label: 'Mildiyö koşulu · geçen hafta', value: `${mildiyo.past} / ${mildiyo.of} gün`, tone: mildiyo.past ? 'bad' as const : undefined },
            { label: 'Mildiyö koşulu · gelecek hafta', value: mildiyo.next.length ? `${mildiyo.next.length} gün` : 'Yok', tone: mildiyo.next.length ? 'bad' as const : undefined },
          ]} />
          {mildiyo.past || mildiyo.next.length ? <Tips items={['Koşul oluşunca bekleme, hemen harekete geç', 'Yaprak altını sahada kontrol et']} /> : null}
        </div>
      )}

      {ddEntries.map((e) => {
        const fix = biofix[e.id] || '';
        const target = e.gunDerece!.hedef;
        const sum = fix && weather ? effectiveTemperatureSum(weather.past, fix, todayIso) : null;
        const reach = fix && weather ? dayReachingTarget([...weather.past, ...weather.forecast], fix, target) : null;
        const pct = sum ? Math.min(100, (sum.total / target) * 100) : 0;
        return (
          <div key={e.id} className="tp-pest-dd">
            <strong>{e.ad} · gün-derece sayacı</strong>
            <label>
              Tuzakta ilk ergin yakalandığı gün
              <input type="date" value={fix} max={todayIso} onChange={(ev) => saveBiofix(e.id, ev.target.value)} />
            </label>
            {!fix && <p>Tarihi girince {EST_BASE} °C üstü etkili sıcaklıklar toplanır; {fmt(target)} gün-derece {e.gunDerece!.anlam}.</p>}
            {fix && lat === null && <p>Tarlanın konumu olmadığı için sıcaklık alınamıyor.</p>}
            {fix && sum && (
              <>
                <div className="tp-pest-dd-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
                <p>
                  <b>{fmt(sum.total)}</b> / {fmt(target)} gün-derece ({e.gunDerece!.anlam}).
                  {sum.total >= target ? ' Hedefe ulaşıldı.'
                    : reach ? ` Tahmine göre ${dayLabel(reach)} civarı.` : ' 7 günlük tahmin içinde ulaşılmıyor.'}
                  {sum.missing ? ` ${sum.missing} günün verisi eksik.` : ''}
                </p>
              </>
            )}
          </div>
        );
      })}
      {weatherError && <p className="tp-pest-empty">{weatherError}</p>}

      <NearbySurveys key={field.id} crop={field.crop} lat={lat} lng={lng} />

      {other.length > 0 && (
        <button type="button" className="tp-pest-more" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
          {showAll ? 'Listeyi kapat' : `Diğer aylarda izlenecekler (${other.length})`}
        </button>
      )}
      {showAll && (
        <>
          {other.length > 0 && (<>
            <h4>Diğer aylarda</h4>
            <ul className="tp-pest-list">{other.map((e) => <EntryRow key={e.id} entry={e} open={open === e.id} onToggle={() => toggle(e.id)} />)}</ul>
          </>)}
        </>
      )}

      <p className="tp-pest-foot">İlaç adı ve doz burada yer almaz; reçeteyi yetkili ziraat mühendisi yazar.</p>
      <More title="Kaynak ve sınırlar">
        <p>İzleme zamanı, örnekleme ve ekonomik zarar eşikleri Bakanlık talimatlarından alınır.{calendar.kapsam === 'kismi' ? ' Bu ürün için resmî talimatın yalnızca erişilebilen bölümleri eklendi.' : ''}</p>
        {mildiyo ? <p>Mildiyö koşulu: günlük ortalama sıcaklık {MILDIYO.tMin}–{MILDIYO.tMax} °C ve nem %{MILDIYO.rhMin} üstü. Model verisidir.</p> : null}
        <p>Yağışsız gün: günlük yağış 0,5 mm altı; tahmin modelidir. Bölgendeki tahmin-uyarı duyuruları için il/ilçe tarım müdürlüğünü takip et.</p>
      </More>
    </section>
  );
}
