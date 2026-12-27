// İlaçlama saati penceresi: sonuç → saat saat neden → günün koşulları → sonraki günler.
import { DELTA_T_IDEAL_MAX, DELTA_T_LIMIT, deltaT } from '../../spray-decision/deltaT';
import { useState } from 'react';
import { CalendarPlus, Check, CloudRain, Droplets, Hourglass, RefreshCw, Snowflake, Sun, ThermometerSun, TriangleAlert, Wind, X, type LucideIcon } from 'lucide-react';
import type { WeatherForecastDay } from '../../../types';
import { screenSprayWeather } from '../services/sprayWeatherScreening';
import { formatForecastHour, localForecastDay, type HourlySprayState } from '../services/hourlySprayForecast';
import { dayName, sprayDay, sprayTask, type SprayBlock } from '../services/fieldWeatherView';
import './SprayWeatherGuide.css';

type Props = {
  fieldName: string;
  forecast: WeatherForecastDay[];
  hourly?: HourlySprayState;
  onRefreshHourly?: () => void;
  onPlanWindow?: (date: string, time: string, until: string) => void;
};

const BLOCK: Record<SprayBlock, { icon: LucideIcon; text: string }> = {
  missing: { icon: TriangleAlert, text: 'Veri yok' }, rain: { icon: CloudRain, text: 'Yağış' }, rainSoon: { icon: CloudRain, text: 'Yağış yakın' },
  wind: { icon: Wind, text: 'Sert rüzgâr' }, calm: { icon: Wind, text: 'Rüzgâr az' }, cold: { icon: Snowflake, text: 'Soğuk' }, hot: { icon: Sun, text: 'Sıcak' },
  dry: { icon: Droplets, text: 'Nem az' }, short: { icon: Hourglass, text: 'Çok kısa' },
};

type Limit = { key: string; icon: LucideIcon; label: string; value: string; want: string; ok: boolean };

export default function SprayWeatherGuide({ fieldName, forecast, hourly, onRefreshHourly, onPlanWindow }: Props) {
  const now = Date.now();
  const data = hourly?.data ?? null;
  const zone = data?.timezone ?? 'Europe/Istanbul';
  const days = [sprayDay(data, now, 0), sprayDay(data, now, 1)] as const;
  const [picked, setPicked] = useState<0 | 1 | null>(null);
  const tab = picked ?? (days[0]?.windows.length ? 0 : days[1]?.windows.length || !days[0]?.hours.length ? 1 : 0);
  const day = days[tab];
  const task = sprayTask(data, now);
  const today = localForecastDay(now, zone);
  const loading = hourly?.status === 'loading';
  const at = (time: number) => formatForecastHour(time, zone);

  const range = (pick: (h: NonNullable<typeof day>['hours'][number]) => number | null) => {
    const v = (day?.hours ?? []).map(pick).filter((n): n is number => n !== null);
    return v.length ? { min: Math.round(Math.min(...v)), max: Math.round(Math.max(...v)) } : null;
  };
  const span = (r: { min: number; max: number }) => (r.min === r.max ? `${r.min}` : `${r.min} – ${r.max}`);
  const wind = range((h) => h.windKmh); const gust = range((h) => h.gustKmh); const temp = range((h) => h.temperatureC);
  const dry = Math.max(-1, ...(day?.hours ?? []).map((h) => deltaT(h.temperatureC, h.humidity) ?? -1)); const rain = range((h) => h.rainChance);
  const limits: Limit[] = [
    wind && { key: 'wind', icon: Wind, label: 'Rüzgâr', value: `${span(wind)} km/sa`, want: '5–15 olmalı', ok: wind.min >= 5 && wind.max <= 15 },
    gust && { key: 'gust', icon: Wind, label: 'Ani rüzgâr', value: `en çok ${gust.max} km/sa`, want: 'En çok 20', ok: gust.max <= 20 },
    temp && { key: 'temp', icon: ThermometerSun, label: 'Sıcaklık', value: `${span(temp)}°C`, want: '10–28 olmalı', ok: temp.min >= 10 && temp.max <= 28 },
    dry >= 0 && { key: 'dry', icon: Droplets, label: 'Damla kuruması', value: dry > DELTA_T_LIMIT ? 'Hava çok kuru' : dry > DELTA_T_IDEAL_MAX ? 'Çabuk kurur' : 'Sorun yok', want: `Delta T ${Math.round(dry)}, en çok ${DELTA_T_LIMIT}`, ok: dry <= DELTA_T_LIMIT },
    rain && { key: 'rain', icon: CloudRain, label: 'Yağış ihtimali', value: `en çok %${rain.max}`, want: '%25 altı olmalı', ok: rain.max < 25 },
  ].filter((x): x is Limit => Boolean(x));

  const later = forecast.filter((d) => ![today, days[1]?.key].includes(d.date.slice(0, 10)) && d.date.slice(0, 10) > today).slice(0, 3);
  const Big = task.tone === 'ok' ? Check : task.tone === 'watch' ? Hourglass : task.tone === 'bad' ? X : TriangleAlert;

  return (
    <section className="tp-sg" aria-label={`${fieldName} ilaçlama saati`}>
      <div className={`tp-sg-now is-${task.tone}`} role="status">
        <span><Big size={24} strokeWidth={2.6} aria-hidden="true" /></span>
        <div><small>{fieldName}</small><strong>{task.value}</strong><em>{hourly?.status === 'error' ? 'Saatlik tahmin alınamadı' : task.sub}</em></div>
        {onRefreshHourly ? <button type="button" onClick={onRefreshHourly} disabled={loading} aria-label="Saatlik tahmini yenile"><RefreshCw size={18} className={loading ? 'is-busy' : ''} aria-hidden="true" /></button> : null}
      </div>

      {days[0] || days[1] ? (
        <>
          <div className="tp-sg-tabs" role="group" aria-label="Gün seç">
            {([0, 1] as const).map((i) => (
              <button type="button" key={i} aria-pressed={tab === i} className={tab === i ? 'is-on' : undefined} onClick={() => setPicked(i)}>
                {i === 0 ? 'Bugün' : 'Yarın'}<i className={days[i]?.windows.length ? 'is-ok' : 'is-bad'} />
              </button>
            ))}
          </div>

          {day?.hours.length ? (
            <>
              <ol className="tp-sg-hours">
                {day.hours.map((h) => {
                  const b = h.block ? BLOCK[h.block] : null;
                  const I = b?.icon ?? Check;
                  return <li key={h.time} className={b ? `is-${h.block}` : 'is-ok'}><b>{at(h.time)}</b><I size={20} aria-hidden="true" /><small>{b?.text ?? 'Uygun'}</small></li>;
                })}
              </ol>
              {onPlanWindow ? day.windows.map((w) => (
                <button type="button" key={w.from} className="tp-sg-plan" onClick={() => onPlanWindow(localForecastDay(w.from, zone), at(w.from), at(w.to))}>
                  <CalendarPlus size={19} aria-hidden="true" />{tab === 0 ? 'Bugün' : 'Yarın'} {at(w.from)}–{at(w.to)} takvime ekle
                </button>
              )) : null}
              <h3>Gün boyu hava</h3>
              <ul className="tp-sg-limits">
                {limits.map(({ key, icon: I, label, value, want, ok }) => (
                  <li key={key} className={`is-${key}`}>
                    <span><I size={18} aria-hidden="true" /></span>
                    <div><small>{label}</small><b>{value}</b></div>
                    <em className={ok ? 'is-ok' : 'is-bad'}>{ok ? 'Uygun' : want}</em>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="tp-sg-empty">{tab === 0 ? 'Bugün gündüz saati kalmadı.' : 'Yarının saatlik tahmini henüz gelmedi.'}</p>}
        </>
      ) : null}

      {later.length ? (
        <>
          <h3>Sonraki günler</h3>
          <ul className="tp-sg-later">
            {later.map((d) => {
              const r = screenSprayWeather(d);
              const I = r.status === 'rain' ? CloudRain : r.status === 'wind' ? Wind : r.status === 'check' ? Check : TriangleAlert;
              return (
                <li key={d.date} className={`is-${r.status}`}>
                  <I size={20} aria-hidden="true" />
                  <b>{dayName(d.date, today)}</b>
                  <small>{r.title}</small>
                  <span>{d.precipitation === null ? '—' : `${d.precipitation.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mm`}</span>
                  <span>{d.windSpeed === null ? '—' : `${Math.round(d.windSpeed)} km/sa`}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      <p className="tp-sg-note"><TriangleAlert size={18} aria-hidden="true" /><span>Bu yalnız hava ön kontrolüdür, ilaçlama onayı değildir. Başlamadan önce tarladaki rüzgârı, sıcaklığı, yaklaşan yağışı ve ürünün etiketini kontrol et.</span></p>
      {data ? <p className="tp-sg-src">Open-Meteo · {at(data.updatedAt)} güncellendi</p> : null}
    </section>
  );
}
