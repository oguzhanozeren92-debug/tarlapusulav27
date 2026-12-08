// Ekim zamanı tespiti: "Toprak şu an seçilen ürünün ekimine hazır mı?"
// Girdiler: NASA POWER toprak nemi (bölgesel, iklim ortalamasına göre), Open-Meteo 6 cm toprak sıcaklığı
// ve 3–9 cm toprak nemi, 7 günlük don/yağış tahmini, SoilGrids tahmini toprak dokusu (tarla kapasitesi).
import { supabase } from '../../supabaseClient';

export type SoilReadinessData = {
  success: boolean;
  nasa: null | {
    date: string;
    surfaceWetness: number | null;
    rootWetness: number | null;
    surface: { ratio: number; level: 'dry' | 'normal' | 'wet' } | null;
    root: { ratio: number; level: 'dry' | 'normal' | 'wet' } | null;
    rainLast14Mm: number | null;
  };
  meteo: null | {
    soilTemp6cmC: number | null;
    soilMoisture3to9: number | null;
    next7: Array<{ date: string; tminC: number | null; rainMm: number | null }>;
  };
  message?: string;
};

export async function fetchSoilReadiness(fieldId: string): Promise<SoilReadinessData> {
  const { data, error } = await supabase.functions.invoke('satellite-ndvi-timeseries', {
    body: { action: 'soil', field_id: fieldId },
  });
  if (error) throw new Error('Toprak verisi şu an alınamadı.');
  if (!data?.success) throw new Error(String(data?.message ?? 'Toprak verisi şu an alınamadı.'));
  return data as SoilReadinessData;
}

export type PlantingCrop = {
  key: string;
  label: string;
  /** Çimlenme için en düşük toprak sıcaklığı (6 cm, °C) */
  minSoilC: number;
  /** Fide/çıkış dönemi dona hassas mı */
  frostSensitive: boolean;
  /** Türkiye'de olağan ekim ayları (1–12) */
  months: number[];
};

export const PLANTING_CROPS: PlantingCrop[] = [
  { key: 'bugday', label: 'Buğday', minSoilC: 4, frostSensitive: false, months: [9, 10, 11, 12] },
  { key: 'arpa', label: 'Arpa', minSoilC: 4, frostSensitive: false, months: [9, 10, 11, 12] },
  { key: 'nohut', label: 'Nohut', minSoilC: 5, frostSensitive: false, months: [11, 12, 1, 2, 3, 4] },
  { key: 'mercimek', label: 'Mercimek', minSoilC: 5, frostSensitive: false, months: [10, 11, 12, 2, 3] },
  { key: 'seker-pancari', label: 'Şeker pancarı', minSoilC: 5, frostSensitive: true, months: [3, 4] },
  { key: 'patates', label: 'Patates', minSoilC: 7, frostSensitive: true, months: [3, 4, 5] },
  { key: 'aycicegi', label: 'Ayçiçeği', minSoilC: 8, frostSensitive: true, months: [3, 4, 5] },
  { key: 'misir', label: 'Mısır', minSoilC: 10, frostSensitive: true, months: [4, 5, 6] },
  { key: 'fasulye', label: 'Fasulye', minSoilC: 12, frostSensitive: true, months: [4, 5, 6] },
  { key: 'pamuk', label: 'Pamuk', minSoilC: 15, frostSensitive: true, months: [4, 5] },
];

// Toprak dokusuna göre yaklaşık tarla kapasitesi ve solma noktası (m³/m³).
const TEXTURE_WATER: Record<string, { fc: number; wp: number; note: string | null }> = {
  Kumlu: { fc: 0.15, wp: 0.06, note: 'Kumlu toprak çabuk ısınır ama çabuk kurur; ekimden sonra nem kaybına dikkat.' },
  'Kumlu tın': { fc: 0.22, wp: 0.1, note: null },
  Tınlı: { fc: 0.28, wp: 0.13, note: null },
  Siltli: { fc: 0.32, wp: 0.15, note: 'Siltli toprak yağıştan sonra kaymak bağlayabilir; sağanaktan hemen önce ekme.' },
  'Killi tın': { fc: 0.34, wp: 0.18, note: 'Killi tın toprak yavaş ısınır ve geç tavlanır.' },
  Killi: { fc: 0.4, wp: 0.24, note: 'Killi toprak yavaş ısınır, ıslakken işlenirse sıkışır ve kesek yapar.' },
};

export type CheckState = 'ok' | 'warn' | 'bad' | 'unknown';
export type PlantingVerdict = {
  status: 'ready' | 'wait' | 'off-season' | 'unknown';
  headline: string;
  checks: Array<{ key: string; label: string; state: CheckState; text: string; short?: string }>;
  /** Kutucukta görünen kısa sonuç */
  short: string;
  notes: string[];
};

const dec = (v: number, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

export function evaluatePlanting(
  crop: PlantingCrop,
  data: SoilReadinessData,
  texture: string | null,
  now = new Date(),
): PlantingVerdict {
  const checks: PlantingVerdict['checks'] = [];
  const notes: string[] = [];
  const tw = texture && TEXTURE_WATER[texture] ? TEXTURE_WATER[texture] : null;

  // 1) Mevsim
  const month = now.getMonth() + 1;
  const inSeason = crop.months.includes(month);

  // 2) Toprak sıcaklığı
  const t = data.meteo?.soilTemp6cmC ?? null;
  if (t === null) checks.push({ key: 'temp', label: 'Toprak sıcaklığı', state: 'unknown', text: 'Ölçüm alınamadı.' });
  else if (t >= crop.minSoilC + 2) checks.push({ key: 'temp', label: 'Toprak sıcaklığı', state: 'ok', text: `${dec(t)} °C · ${crop.label} için en az ${crop.minSoilC} °C yeterli.` });
  else if (t >= crop.minSoilC) checks.push({ key: 'temp', label: 'Toprak sıcaklığı', state: 'warn', text: `${dec(t)} °C · eşikte (${crop.minSoilC} °C), çıkış yavaş olur.` });
  else checks.push({ key: 'temp', label: 'Toprak sıcaklığı', state: 'bad', text: `${dec(t)} °C · ${crop.label} için en az ${crop.minSoilC} °C gerekir, tohum çimlenmez.`, short: 'toprak soğuk' });

  // 3) Toprak nemi: dokuya göre bitkiye yarayışlı su oranı + NASA bölgesel karşılaştırma
  const theta = data.meteo?.soilMoisture3to9 ?? null;
  const fc = tw?.fc ?? 0.28;
  const wp = tw?.wp ?? 0.13;
  const nasaLevel = data.nasa?.surface?.level ?? null;
  const nasaText = nasaLevel === 'dry' ? 'bölge bu aya göre kurak' : nasaLevel === 'wet' ? 'bölge bu aya göre nemli' : nasaLevel === 'normal' ? 'bölge bu ay için normal' : null;
  if (theta === null && !nasaLevel) {
    checks.push({ key: 'moisture', label: 'Toprak nemi', state: 'unknown', text: 'Nem verisi alınamadı.' });
  } else {
    const avail = theta === null ? null : (theta - wp) / Math.max(0.05, fc - wp);
    const pct = avail === null ? null : Math.round(Math.max(0, Math.min(1.3, avail)) * 100);
    const suffix = nasaText ? ` (NASA: ${nasaText})` : '';
    if (avail !== null && avail > 0.95) {
      checks.push({ key: 'moisture', label: 'Toprak nemi', state: 'bad', text: `Çok ıslak, toprak doygun${suffix}. Makine sıkıştırır, tav gelmesini bekle.`, short: 'toprak çok ıslak' });
    } else if ((avail !== null && avail < 0.35) || (avail === null && nasaLevel === 'dry')) {
      checks.push({ key: 'moisture', label: 'Toprak nemi', state: 'bad', text: `Kuru${pct !== null ? ` (yarayışlı suyun ~%${pct}'i)` : ''}${suffix}. Tohum çimlenecek nemi bulamaz; yağış ya da sulama sonrası ek.`, short: 'toprak kuru' });
    } else if (avail !== null && avail < 0.5) {
      checks.push({ key: 'moisture', label: 'Toprak nemi', state: 'warn', text: `Sınırda (~%${pct})${suffix}. Tohumu nemli katmana, biraz derine yerleştir.` });
    } else {
      checks.push({ key: 'moisture', label: 'Toprak nemi', state: 'ok', text: `Tavda${pct !== null ? ` (~%${pct})` : ''}${suffix}.` });
    }
  }

  // 4) Önümüzdeki 7 gün: don ve sağanak
  const next = data.meteo?.next7 ?? [];
  const frostDay = next.find((d) => d.tminC !== null && d.tminC <= 0);
  const heavyRain = next.slice(0, 3).find((d) => (d.rainMm ?? 0) >= 20);
  const rain7 = next.reduce((s, d) => s + (d.rainMm ?? 0), 0);
  if (!next.length) checks.push({ key: 'forecast', label: 'Önümüzdeki 7 gün', state: 'unknown', text: 'Tahmin alınamadı.' });
  else if (crop.frostSensitive && frostDay) {
    checks.push({ key: 'forecast', label: 'Önümüzdeki 7 gün', state: 'bad', text: `${new Date(`${frostDay.date}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} için ${dec(frostDay.tminC!)} °C don bekleniyor; çıkan fide zarar görür.`, short: 'don geliyor' });
  } else if (heavyRain) {
    checks.push({ key: 'forecast', label: 'Önümüzdeki 7 gün', state: 'warn', text: `3 gün içinde ${dec(heavyRain.rainMm!, 0)} mm sağanak var; tohum yıkanabilir, kaymak bağlayabilir.` });
  } else {
    checks.push({ key: 'forecast', label: 'Önümüzdeki 7 gün', state: 'ok', text: `${frostDay && !crop.frostSensitive ? 'Hafif don var ama bu ürün için sorun değil. ' : 'Don yok. '}Toplam yağış ~${dec(rain7, 0)} mm.` });
  }

  // 5) Toprak tipi (SoilGrids tahmini)
  if (texture && tw) {
    checks.push({ key: 'texture', label: 'Toprak tipi', state: 'ok', text: `${texture} (uydu tahmini, 250 m). Nem eşikleri bu dokuya göre ayarlandı.` });
    if (tw.note) notes.push(tw.note);
  } else {
    checks.push({ key: 'texture', label: 'Toprak tipi', state: 'unknown', text: 'Toprak dokusu tahmini yok; tınlı toprak varsayıldı.' });
  }

  const bad = checks.filter((c) => c.state === 'bad');
  const warn = checks.filter((c) => c.state === 'warn');
  let status: PlantingVerdict['status'];
  let headline: string;
  if (!inSeason) {
    status = 'off-season';
    headline = `${crop.label} için olağan ekim dönemi değil`;
    notes.unshift(`${crop.label} genelde ${crop.months.map((m) => new Date(2026, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long' })).join(', ')} aylarında ekilir. Bölgene göre değişebilir.`);
  } else if (checks.every((c) => c.state === 'unknown')) {
    status = 'unknown';
    headline = 'Veri alınamadı, biraz sonra tekrar dene';
  } else if (bad.length) {
    status = 'wait';
    headline = `Bekle: ${bad.map((c) => c.label.toLocaleLowerCase('tr-TR')).join(' ve ')} uygun değil`;
  } else if (warn.length) {
    status = 'ready';
    headline = `${crop.label} ekilebilir, dikkat: ${warn.map((c) => c.label.toLocaleLowerCase('tr-TR')).join(', ')}`;
  } else {
    status = 'ready';
    headline = `${crop.label} ekimi için toprak hazır`;
  }
  const short = status === 'off-season'
    ? 'Mevsimi değil'
    : status === 'unknown'
      ? 'Veri bekleniyor'
      : bad.length
        ? `Bekle · ${bad.map((c) => c.short ?? c.label.toLocaleLowerCase('tr-TR')).join(', ')}`
        : warn.length ? 'Ekilebilir, dikkat' : 'Ekime hazır';
  return { status, headline, checks, notes, short };
}

const KEY = (fieldId: string) => `tp_planting_crop_v1:${fieldId}`;
export function savedPlantingCrop(fieldId: string): string | null {
  try { return window.localStorage.getItem(KEY(fieldId)); } catch { return null; }
}
export function savePlantingCrop(fieldId: string, crop: string | null) {
  try {
    if (crop) window.localStorage.setItem(KEY(fieldId), crop);
    else window.localStorage.removeItem(KEY(fieldId));
  } catch { /* tarayıcı depolaması isteğe bağlı */ }
}

/** SoilGrids kil/kum/silt yüzdelerinden basit doku sınıfı (USDA üçgenine yaklaşık). */
export function textureFromPercents(clay: number | null, sand: number | null, silt: number | null): string | null {
  if (clay === null || sand === null || silt === null) return null;
  if (clay >= 40) return 'Killi';
  if (sand >= 70) return 'Kumlu';
  if (silt >= 50) return 'Siltli';
  if (clay >= 27 && sand <= 52) return 'Killi tın';
  if (sand >= 43) return 'Kumlu tın';
  return 'Tınlı';
}
