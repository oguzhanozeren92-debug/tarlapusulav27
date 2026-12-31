// Hava ekranı: şu an → bugün tarlada ne yapılır → saat saat → 5 gün → toprak ve su.
import {
  ArrowUp, ChevronDown, ChevronRight, Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Droplets, Moon,
  RefreshCw, Snowflake, SprayCan, Sun, Thermometer, Umbrella, Wind, type LucideIcon,
} from 'lucide-react';
import type { WeatherForecastDay } from '../../../types';
import { formatForecastHour, localForecastDay, type HourlySprayForecast } from '../services/hourlySprayForecast';
import {
  coldestModel, dayName, frostTask, hourAt, nextHours, nightLow, rainTask, sprayFlags, sprayTask, weatherCodeText, windFrom, windTask, type WeatherTask,
} from '../services/fieldWeatherView';
import WeatherScene from '../../../components/weather-scene/WeatherScene';
import { skyKind, skyPhase } from '../../../components/weather-scene/skyScene';
import FieldLongTermClimate from '../../climate-normals/FieldLongTermClimate';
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
  center: { latitude: number; longitude: number } | null;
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
export default function FieldWeatherBoard({ fields, fieldId, crop, onField, days, sources, hourly, now, loading, error, onRefresh, onSpray, soil, center }: Props) {
  const zone = hourly?.timezone ?? 'Europe/Istanbul';
  const today = localForecastDay(now, zone);
  const current = hourAt(hourly, now);
  const todayDay = days.find((d) => d.date.slice(0, 10) === today) ?? null;
  const condition = weatherCodeText(current?.weatherCode) ?? todayDay?.condition ?? null;
  const phase = skyPhase(center, new Date(now));
  const kind = kindOf(condition, phase === 'night');
  const direction = windFrom(current?.windFromDeg);

  const night = nightLow(hourly, now);
  const modelMin = coldestModel(sources, night ? localForecastDay(night.time, zone) : today);

  const hours = nextHours(hourly, now, 24);
  const flags = sprayFlags(hourly, hours);
  const temps = hours.map((h) => h.temperatureC).filter((t): t is number => t !== null);
  const low = Math.min(...temps); const high = Math.max(...temps);
  // Sıcaklık neredeyse sabitse çizgi abartılmaz: en az 6 derecelik ölçek kullanılır.
  const y = (t: number) => 56 - ((t - low) / Math.max(6, high - low)) * 30;
  const cols = { gridTemplateColumns: `repeat(${hours.length}, ${STEP}px)` };
  const line = hours.map((h, i) => (h.temperatureC === null ? null : `${i * STEP + STEP / 2},${y(h.temperatureC).toFixed(1)}`)).filter(Boolean).join(' ');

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
          <section className="tp-wb-now" aria-label="Şu anki hava">
            <WeatherScene kind={skyKind(condition)} phase={phase} sun={false} />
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
              <header><h2>Saat saat</h2></header>
              <div className="tp-wb-hours" tabIndex={0} role="group" aria-label="Önümüzdeki 24 saat">
                <div style={{ width: hours.length * STEP }}>
                  <ol className="tp-wb-row" style={cols}>
                    {hours.map((h, i) => {
                      const time = formatForecastHour(h.time, zone);
                      const sky = kindOf(weatherCodeText(h.weatherCode), h.isDay === false);
                      return (
                        <li key={h.time}>
                          <small>{i === 0 ? 'Şimdi' : time === '00:00' ? 'Yarın' : time}</small>
                          <span className={`tp-wb-sky is-${sky}`}><SkyIcon kind={sky} size={24} /></span>
                        </li>
                      );
                    })}
                  </ol>

                  <h3><Thermometer size={16} aria-hidden="true" />Sıcaklık</h3>
                  <div className="tp-wb-temp">
                    {temps.length > 1 ? <svg width={hours.length * STEP} height={64} aria-hidden="true"><defs><linearGradient id="tpWbTemp" gradientUnits="userSpaceOnUse" x1="0" y1="26" x2="0" y2="56"><stop offset="0" stopColor={tempColor(high)} /><stop offset="1" stopColor={tempColor(low)} /></linearGradient></defs><polyline points={line} />{hours.map((h, i) => (h.temperatureC === null ? null : <circle key={h.time} cx={i * STEP + STEP / 2} cy={y(h.temperatureC)} r={4} fill={tempColor(h.temperatureC)} />))}</svg> : null}
                    <ol className="tp-wb-row" style={cols}>
                      {hours.map((h) => <li key={h.time}><b style={{ marginTop: h.temperatureC === null ? 20 : y(h.temperatureC) - 26 }}>{deg(h.temperatureC)}</b></li>)}
                    </ol>
                  </div>

                  <h3><Umbrella size={16} aria-hidden="true" />Yağmur ihtimali</h3>
                  <ol className="tp-wb-row tp-wb-rain" style={cols}>
                    {hours.map((h) => (
                      <li key={h.time} className={(h.rainChance ?? 0) >= 25 ? 'is-wet' : undefined}>
                        <b>{h.rainChance === null ? '—' : `%${Math.round(h.rainChance)}`}</b>
                        <i><u style={{ height: `${Math.max(0, Math.min(100, h.rainChance ?? 0))}%` }} /></i>
                      </li>
                    ))}
                  </ol>

                  <h3><Wind size={16} aria-hidden="true" />Rüzgâr <span>km/sa</span></h3>
                  <ol className="tp-wb-row tp-wb-wind" style={cols}>
                    {hours.map((h) => <li key={h.time}><b className={(h.windKmh ?? 0) >= 30 ? 'is-hard' : (h.windKmh ?? 0) > 15 ? 'is-mid' : undefined}>{h.windKmh === null ? '—' : Math.round(h.windKmh)}</b></li>)}
                  </ol>

                  <h3><SprayCan size={16} aria-hidden="true" />İlaçlama</h3>
                  <ol className="tp-wb-row tp-wb-spray" style={cols}>
                    {hours.map((h, i) => <li key={h.time} className={flags[i] ? 'is-spray' : undefined}>{flags[i] ? 'Uygun' : h.windKmh === null || h.rainChance === null ? '—' : 'Olmaz'}</li>)}
                  </ol>
                </div>
              </div>
            </section>
          ) : null}

          {days.length ? (
            <section className="tp-wb-five" aria-label="5 günlük tahmin">
              <h2>{days.length} Günlük Tahmin</h2>
              <div className="tp-wb-five-box">
                <table>
                  <thead><tr><th><span>Kaynak</span></th>{days.map((d) => <th key={d.date}>{dayName(d.date, today)}</th>)}</tr></thead>
                  <tbody>
                    {(sources.length ? sources : [{ name: 'Tahmin', forecast: days }]).map((source, row) => (
                      <tr key={source.name}>
                        <th scope="row"><i className={`source-${row}`} /><span>{source.name}</span></th>
                        {days.map((d) => {
                          const day = source.forecast.find((x) => x.date.slice(0, 10) === d.date.slice(0, 10));
                          return (
                            <td key={d.date}>
                              {day ? (
                                <>
                                  <b>{deg(day.tempMax)} / {deg(day.tempMin)}</b>
                                  <img src={artFor(kindOf(day.condition))} alt={day.condition} draggable={false} />
                                  <small>💧 {day.precipitationProbability === null ? '—' : `${Math.round(day.precipitationProbability)}%`}</small>
                                </>
                              ) : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <footer><button type="button" onClick={onRefresh} disabled={loading}>Güncelle <RefreshCw size={15} aria-hidden="true" /></button></footer>
              </div>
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

      {center && /^[0-9a-f-]{36}$/i.test(fieldId) ? <FieldLongTermClimate fieldId={fieldId} latitude={center.latitude} longitude={center.longitude} /> : null}

      {hourly ? <p className="tp-wb-src">Open-Meteo · {formatForecastHour(hourly.updatedAt, zone)} güncellendi</p> : null}
    </div>
  );
}
