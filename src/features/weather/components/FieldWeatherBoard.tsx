// Hava ekranı: şu an → bugün tarlada ne yapılır → saat saat → 5 gün → toprak ve su.
import { useState } from 'react';
import {
  ArrowUp, ChevronDown, ChevronRight, Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Droplets, Moon,
  RefreshCw, Snowflake, SprayCan, Sun, Thermometer, Umbrella, Wind, type LucideIcon,
} from 'lucide-react';
import type { WeatherForecastDay } from '../../../types';
import { formatForecastHour, localForecastDay, type HourlySprayForecast } from '../services/hourlySprayForecast';
import {
  coldestModel, dayName, frostTask, hourAt, nextHours, nightLow, rainTask, sprayFlags, sprayTask, weatherCodeText, windFrom, windTask, type WeatherTask,
} from '../services/fieldWeatherView';
import './FieldWeatherBoard.css';

const ART = import.meta.glob<string>('../../../assets/weather/*.webp', { eager: true, query: '?url', import: 'default' });
const artFor = (kind: string) => ART[`../../../assets/weather/${kind}.webp`];

type Kind = 'sunny' | 'partly-cloudy' | 'cloudy' | 'light-rain' | 'heavy-rain' | 'storm' | 'snow' | 'fog' | 'night';
function kindOf(condition: string | null | undefined, night = false): Kind {
  const v = String(condition ?? '').toLocaleLowerCase('tr-TR');
  if (/gürült|fırt|şimş|storm|thunder/.test(v)) return 'storm';
  if (/kar|snow/.test(v)) return 'snow';
  if (/sis|fog|mist/.test(v)) return 'fog';
  if (/sağanak|kuvvetli yağ|shower|heavy/.test(v)) return 'heavy-rain';
  if (/yağ|çise|rain|drizzle/.test(v)) return 'light-rain';
  if (/parçalı|az bulut|partly/.test(v)) return night ? 'night' : 'partly-cloudy';
  if (/bulut|kapalı|cloud|overcast/.test(v)) return 'cloudy';
  if (/açık|güneş|clear|sun/.test(v)) return night ? 'night' : 'sunny';
  return 'cloudy';
}
const ICONS: Record<Kind, LucideIcon> = {
  sunny: Sun, 'partly-cloudy': CloudSun, cloudy: Cloud, 'light-rain': CloudRain, 'heavy-rain': CloudRain,
  storm: CloudLightning, snow: Snowflake, fog: CloudFog, night: Moon,
};
function SkyIcon({ kind, size = 20 }: { kind: Kind; size?: number }) {
  const I = ICONS[kind];
  return <I size={size} strokeWidth={2} aria-hidden="true" />;
}

const deg = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v) === 0 ? 0 : Math.round(v)}°`);
const mm = (v: number) => `${v.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mm`;

const SOIL_ICONS: Record<string, LucideIcon> = { rain: CloudRain, et0: Sun, temp: Thermometer, moist: Droplets };
function SoilIcon({ id }: { id: string }) {
  const I = SOIL_ICONS[id] ?? Droplets;
  return <span className="tp-wb-soil-ic"><I size={18} aria-hidden="true" /></span>;
}

export type SoilTile = { key: string; label: string; value: string; sub: string; onOpen: () => void };
export type WeatherSource = { name: string; forecast: WeatherForecastDay[] };
type Props = {
  fields: Array<{ id: string; name: string }>;
  fieldId: string;
  crop: string;
  onField: (id: string) => void;
  days: WeatherForecastDay[];
  sources: WeatherSource[];
  hourly: HourlySprayForecast | null;
  now: number;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSpray: () => void;
  soil: SoilTile[];
};

const TONE_TEXT = { ok: 'İyi', watch: 'Dikkat', bad: 'Riskli', info: '' } as const;
function Task({ icon: I, label, topic, task, onOpen }: { icon: LucideIcon; label: string; topic: 'spray' | 'frost' | 'rain' | 'wind'; task: WeatherTask; onOpen?: () => void }) {
  const body = (
    <>
      <span className="tp-wb-task-ic"><I size={20} aria-hidden="true" /></span>
      <span className="tp-wb-task-tx"><small>{label}</small><b>{task.value}</b><em>{task.sub}</em></span>
      <span className="tp-wb-tone">{TONE_TEXT[task.tone] ? <i>{TONE_TEXT[task.tone]}</i> : null}{onOpen ? <ChevronRight size={18} aria-hidden="true" /> : null}</span>
    </>
  );
  return onOpen
    ? <button type="button" className={`tp-wb-task is-${task.tone} is-${topic}`} onClick={onOpen}>{body}</button>
    : <div className={`tp-wb-task is-${task.tone} is-${topic}`}>{body}</div>;
}

const STEP = 58;
const tempColor = (t: number) => (t >= 32 ? '#d93a2b' : t >= 24 ? '#f0731a' : t >= 16 ? '#f2a516' : t >= 8 ? '#2fa36b' : t > 0 ? '#2b8bd6' : '#4a5fd0');
export default function FieldWeatherBoard({ fields, fieldId, crop, onField, days, sources, hourly, now, loading, error, onRefresh, onSpray, soil }: Props) {
  const [openDay, setOpenDay] = useState<string | null>(null);
  const zone = hourly?.timezone ?? 'Europe/Istanbul';
  const today = localForecastDay(now, zone);
  const current = hourAt(hourly, now);
  const todayDay = days.find((d) => d.date.slice(0, 10) === today) ?? null;
  const condition = weatherCodeText(current?.weatherCode) ?? todayDay?.condition ?? null;
  const kind = kindOf(condition, current?.isDay === false);
  // Gün batımı/doğumu: içinde bulunulan saat ile komşusu arasında gündüz-gece değişiyorsa.
  const near = nextHours(hourly, now, 2)[1];
  const twilight = !!current && !!near && current.isDay !== null && near.isDay !== null && current.isDay !== near.isDay;
  const sky = twilight && ['sunny', 'partly-cloudy', 'cloudy', 'night'].includes(kind) ? 'twilight'
    : current?.isDay === false && kind === 'cloudy' ? 'night' : kind;
  const direction = windFrom(current?.windFromDeg);

  const night = nightLow(hourly, now);
  const modelMin = coldestModel(sources, night ? localForecastDay(night.time, zone) : today);

  const hours = nextHours(hourly, now, 24);
  const flags = sprayFlags(hourly, hours);
  const temps = hours.map((h) => h.temperatureC).filter((t): t is number => t !== null);
  const low = Math.min(...temps); const high = Math.max(...temps);
  const y = (t: number) => 34 - ((t - low) / Math.max(1, high - low)) * 26;
  const line = hours.map((h, i) => (h.temperatureC === null ? null : `${i * STEP + STEP / 2},${y(h.temperatureC).toFixed(1)}`)).filter(Boolean).join(' ');

  const weekLow = Math.min(...days.map((d) => d.tempMin ?? Infinity));
  const weekHigh = Math.max(...days.map((d) => d.tempMax ?? -Infinity));
  const place = (t: number) => ((t - weekLow) / Math.max(1, weekHigh - weekLow)) * 100;
  const empty = !hours.length && !days.length;

  return (
    <div className="tp-wb">
      <div className="tp-wb-field">
        <label>
          <select value={fieldId} onChange={(e) => onField(e.target.value)} aria-label="Tarla seçimi">
            {fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <ChevronDown size={18} aria-hidden="true" />
        </label>
        {crop ? <span>{crop}</span> : null}
        <button type="button" onClick={onRefresh} disabled={loading} aria-label="Tahmini yenile"><RefreshCw size={18} className={loading ? 'is-busy' : ''} aria-hidden="true" /></button>
      </div>

      {empty ? (
        <section className="tp-wb-card tp-wb-empty" role="status">
          <b>{loading ? 'Hava tahmini geliyor…' : error ?? 'Hava tahmini henüz gelmedi.'}</b>
          {loading ? null : <button type="button" onClick={onRefresh}>Tekrar dene</button>}
        </section>
      ) : (
        <>
          <section className={`tp-wb-now is-${sky}`} aria-label="Şu anki hava">
            <div className="tp-wb-now-top">
              <div>
                <small>{current ? 'Şu an tarlada' : 'Bugün tarlada'}</small>
                <strong>{current ? deg(current.temperatureC) : `${deg(todayDay?.tempMax)}`}</strong>
                <b>{condition ?? 'Hava bilgisi bekleniyor'}</b>
                {current?.feelsLikeC !== null && current?.feelsLikeC !== undefined ? <em>Hissedilen {deg(current.feelsLikeC)}</em> : null}
              </div>
              <img src={artFor(kind)} alt="" draggable={false} />
            </div>
            <dl>
              <div><dt>En yüksek / düşük</dt><dd>{deg(todayDay?.tempMax)} / {deg(todayDay?.tempMin)}</dd></div>
              <div>
                <dt>{direction ?? 'Rüzgâr'}</dt>
                <dd>
                  {current?.windFromDeg !== null && current?.windFromDeg !== undefined ? <ArrowUp size={15} style={{ transform: `rotate(${current.windFromDeg + 180}deg)` }} aria-hidden="true" /> : null}
                  {current?.windKmh !== null && current?.windKmh !== undefined ? Math.round(current.windKmh) : '—'}<i>km/sa</i>
                </dd>
              </div>
              <div><dt>Nem</dt><dd>{current?.humidity !== null && current?.humidity !== undefined ? `%${Math.round(current.humidity)}` : '—'}</dd></div>
            </dl>
          </section>

          <section className="tp-wb-tasks" aria-label="Bugün tarlada">
            <Task icon={SprayCan} label="İlaçlama saati" topic="spray" task={sprayTask(hourly, now)} onOpen={onSpray} />
            <Task icon={Snowflake} label="Gece don" topic="frost" task={frostTask(hourly, now, todayDay?.tempMin ?? null, modelMin)} />
            <Task icon={Umbrella} label="Yağış" topic="rain" task={rainTask(days, today)} />
            <Task icon={Wind} label="Rüzgâr · 12 saat" topic="wind" task={windTask(hourly, now)} />
          </section>

          {hours.length ? (
            <section className="tp-wb-card">
              <header><h2>Saat saat</h2><span><i className="tp-wb-key" /> İlaçlamaya uygun</span></header>
              <div className="tp-wb-hours" tabIndex={0} aria-label="Önümüzdeki 24 saat">
                <div style={{ width: hours.length * STEP }}>
                  <ol style={{ gridTemplateColumns: `repeat(${hours.length}, ${STEP}px)` }}>
                    {hours.map((h, i) => {
                      const time = formatForecastHour(h.time, zone);
                      return (
                        <li key={h.time} className={flags[i] ? 'is-spray' : undefined}>
                          <small>{i === 0 ? 'Şimdi' : time === '00:00' ? 'Yarın' : time}</small>
                          <span className={`tp-wb-sky is-${kindOf(weatherCodeText(h.weatherCode), h.isDay === false)}`}><SkyIcon kind={kindOf(weatherCodeText(h.weatherCode), h.isDay === false)} size={22} /></span>
                          <b>{deg(h.temperatureC)}</b>
                          <span className="tp-wb-gap" />
                          <em className={(h.rainChance ?? 0) >= 25 ? 'is-wet' : undefined}>{h.rainChance === null ? '—' : `%${Math.round(h.rainChance)}`}</em>
                          <em>{h.windKmh === null ? '—' : Math.round(h.windKmh)}</em>
                          <u />
                        </li>
                      );
                    })}
                  </ol>
                  {temps.length > 1 ? <svg width={hours.length * STEP} height={42} aria-hidden="true"><defs><linearGradient id="tpWbTemp" gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="36"><stop offset="0" stopColor={tempColor(high)} /><stop offset="1" stopColor={tempColor(low)} /></linearGradient></defs><polygon points={`${STEP / 2},42 ${line} ${hours.length * STEP - STEP / 2},42`} /><polyline points={line} /></svg> : null}
                </div>
              </div>
              <p className="tp-wb-legend"><span>% yağış ihtimali</span><span>Altındaki sayı rüzgâr, km/sa</span></p>
            </section>
          ) : null}

          {days.length ? (
            <section className="tp-wb-card">
              <header><h2>{days.length} günlük tahmin</h2><span>{sources.length > 1 ? `${sources.length} hava modeli` : ''}</span></header>
              <ul className="tp-wb-days">
                {days.map((d) => {
                  const open = openDay === d.date;
                  const name = dayName(d.date, today);
                  const rows = sources.map((s) => ({ name: s.name, day: s.forecast.find((x) => x.date.slice(0, 10) === d.date.slice(0, 10)) })).filter((r) => r.day);
                  const wet = (d.precipitation ?? 0) >= 0.2;
                  return (
                    <li key={d.date}>
                      <button type="button" aria-expanded={open} onClick={() => setOpenDay(open ? null : d.date)}>
                        <b>{name}</b>
                        <SkyIcon kind={kindOf(d.condition)} />
                        <em className={wet || (d.precipitationProbability ?? 0) >= 25 ? 'is-wet' : undefined}>{wet ? mm(d.precipitation as number) : d.precipitationProbability === null ? '—' : `%${Math.round(d.precipitationProbability)}`}</em>
                        <span className="tp-wb-range">
                          <small>{deg(d.tempMin)}</small>
                          <span>{d.tempMin !== null && d.tempMax !== null ? <i style={{ left: `${place(d.tempMin)}%`, right: `${100 - place(d.tempMax)}%` }} /> : null}</span>
                          <strong>{deg(d.tempMax)}</strong>
                        </span>
                        <ChevronDown size={16} className={open ? 'is-open' : ''} aria-hidden="true" />
                      </button>
                      {open ? (
                        <div className="tp-wb-models">
                          <p>{d.condition}{d.windSpeed !== null ? ` · rüzgâr en çok ${Math.round(d.windSpeed)} km/sa` : ''}</p>
                          {rows.length ? (
                            <table>
                              <thead><tr><th>Model</th><th>Sıcaklık</th><th>Yağış</th><th>Rüzgâr</th></tr></thead>
                              <tbody>
                                {rows.map((r) => (
                                  <tr key={r.name}>
                                    <td>{r.name}</td>
                                    <td>{deg(r.day!.tempMax)} / {deg(r.day!.tempMin)}</td>
                                    <td>{r.day!.precipitation === null ? '—' : mm(r.day!.precipitation)}</td>
                                    <td>{r.day!.windSpeed === null ? '—' : Math.round(r.day!.windSpeed)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <p className="tp-wb-legend"><span>Güne dokun, modelleri karşılaştır</span></p>
            </section>
          ) : null}
        </>
      )}

      {soil.length ? (
        <section className="tp-wb-card">
          <header><h2>Toprak ve su</h2></header>
          <div className="tp-wb-soil">
            {soil.map((t) => (
              <button type="button" key={t.key} className={`is-${t.key}`} onClick={t.onOpen}>
                <SoilIcon id={t.key} /><small>{t.label}</small><b>{t.value}</b><em>{t.sub}</em>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {hourly ? <p className="tp-wb-src">Open-Meteo · {formatForecastHour(hourly.updatedAt, zone)} güncellendi</p> : null}
    </div>
  );
}
