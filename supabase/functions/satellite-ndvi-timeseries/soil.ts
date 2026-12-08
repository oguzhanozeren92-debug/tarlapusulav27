// TarlaPusula · Ekim zamanı için toprak durumu
// - NASA POWER (MERRA-2/GEOS-IT): yüzey ve kök bölgesi toprak nemi (0 kuru – 1 doygun), anahtar gerekmez.
//   Aynı ay için 2001–2020 iklim ortalamasıyla karşılaştırılır (göreli: kuru / normal / nemli).
// - Open-Meteo: 6 cm toprak sıcaklığı, 3–9 cm toprak nemi ve 7 günlük don / yağış tahmini.
// Ürün seçimi ve eşik kararı istemcide yapılır; bu rota yalnız ham göstergeleri döndürür.

const POWER = 'https://power.larc.nasa.gov/api';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > -900 ? n : null;
};
const r = (v: number | null, d = 2) => (v === null ? null : Number(v.toFixed(d)));

async function powerDaily(lat: number, lon: number) {
  const end = new Date();
  const start = new Date(end.getTime() - 30 * 86_400_000);
  const url = `${POWER}/temporal/daily/point?parameters=GWETTOP,GWETROOT,PRECTOTCORR&community=AG` +
    `&latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&start=${ymd(start)}&end=${ymd(end)}&format=JSON`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`NASA POWER HTTP ${res.status}`);
  const p = (await res.json())?.properties?.parameter ?? {};
  const days = Object.keys(p.GWETTOP ?? {}).sort();
  const series = days
    .map((d) => ({
      date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
      top: num(p.GWETTOP?.[d]),
      root: num(p.GWETROOT?.[d]),
      rainMm: num(p.PRECTOTCORR?.[d]),
    }))
    .filter((x) => x.top !== null || x.root !== null);
  return series;
}

async function powerClimatology(lat: number, lon: number) {
  const url = `${POWER}/temporal/climatology/point?parameters=GWETTOP,GWETROOT&community=AG` +
    `&latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&format=JSON`;
  const res = await fetch(url);
  if (!res.ok) return null;
  return (await res.json())?.properties?.parameter ?? null;
}

async function openMeteo(lat: number, lon: number) {
  const url = 'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&hourly=soil_temperature_6cm,soil_moisture_3_to_9cm' +
    '&daily=temperature_2m_min,precipitation_sum&forecast_days=7&past_days=2&timezone=Europe%2FIstanbul';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const j = await res.json();
  const times: string[] = j?.hourly?.time ?? [];
  const nowIso = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 13).replace(' ', 'T');
  // Son 48 saatin ortalaması: tek saatlik okumadan daha kararlı.
  const pastIdx = times.map((t, i) => (t.slice(0, 13) <= nowIso ? i : -1)).filter((i) => i >= 0).slice(-48);
  const avg = (arr: unknown[] | undefined) => {
    const vals = pastIdx.map((i) => num(arr?.[i])).filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  };
  const dDates: string[] = j?.daily?.time ?? [];
  const today = nowIso.slice(0, 10);
  const next = dDates
    .map((d, i) => ({ date: d, tminC: num(j?.daily?.temperature_2m_min?.[i]), rainMm: num(j?.daily?.precipitation_sum?.[i]) }))
    .filter((d) => d.date >= today);
  return {
    soilTemp6cmC: r(avg(j?.hourly?.soil_temperature_6cm), 1),
    soilMoisture3to9: r(avg(j?.hourly?.soil_moisture_3_to_9cm), 3),
    next7: next,
  };
}

export async function soilLayers(lat: number, lon: number) {
  const [daily, clim, meteo] = await Promise.allSettled([powerDaily(lat, lon), powerClimatology(lat, lon), openMeteo(lat, lon)]);
  const series = daily.status === 'fulfilled' ? daily.value : [];
  const latest = series.at(-1) ?? null;
  const month = MONTHS[new Date().getUTCMonth()];
  const climP = clim.status === 'fulfilled' ? clim.value : null;
  const normalTop = num(climP?.GWETTOP?.[month]);
  const normalRoot = num(climP?.GWETROOT?.[month]);
  const relative = (v: number | null, n: number | null) => {
    if (v === null || n === null || n <= 0) return null;
    const ratio = v / n;
    return { ratio: r(ratio, 2), level: ratio < 0.85 ? 'dry' : ratio > 1.15 ? 'wet' : 'normal' };
  };
  const rain14 = series.slice(-14).reduce((s, x) => s + (x.rainMm ?? 0), 0);
  return {
    success: true,
    source: 'NASA POWER (MERRA-2 / GEOS-IT) · Open-Meteo',
    nasa: latest
      ? {
        date: latest.date,
        surfaceWetness: r(latest.top),
        rootWetness: r(latest.root),
        normalSurface: r(normalTop),
        normalRoot: r(normalRoot),
        surface: relative(latest.top, normalTop),
        root: relative(latest.root, normalRoot),
        rainLast14Mm: r(rain14, 1),
        series: series.slice(-30).map((x) => ({ date: x.date, top: r(x.top), root: r(x.root) })),
      }
      : null,
    nasaError: daily.status === 'rejected' ? String((daily.reason as Error)?.message ?? daily.reason) : null,
    meteo: meteo.status === 'fulfilled' ? meteo.value : null,
    meteoError: meteo.status === 'rejected' ? String((meteo.reason as Error)?.message ?? meteo.reason) : null,
    generatedAt: new Date().toISOString(),
  };
}
