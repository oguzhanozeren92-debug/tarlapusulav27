// Sulama kararı: "Bugün sulamalı mıyım, ne kadar?"
// Kök bölgesinin güncel nemi (Open-Meteo 9–81 cm model nemi) + toprak dokusuna göre tarla kapasitesi
// ve solma noktası (SoilGrids tahmini) + ürünün bu 10 günlük dönemdeki bitki katsayısı (Kc = ETc/ETo,
// TAGEM/DSİ rehberinin en yakın istasyonu) + önümüzdeki günlerin gerçek buharlaşma (ET₀) ve yağış
// tahmini → kök bölgesindeki su açığı ve sulama günü. FAO-56 su dengesi mantığı (p ≈ 0,5).

export type DayWeather = { date: string; et0: number | null; rain: number | null };

const TEXTURE: Record<string, { fc: number; wp: number }> = {
  Kumlu: { fc: 0.15, wp: 0.06 }, 'Kumlu tın': { fc: 0.22, wp: 0.1 }, Tınlı: { fc: 0.28, wp: 0.13 },
  Siltli: { fc: 0.32, wp: 0.15 }, 'Killi tın': { fc: 0.34, wp: 0.18 }, Killi: { fc: 0.4, wp: 0.24 },
};

export type IrrigationDecision = {
  tone: 'ok' | 'watch' | 'act' | 'info';
  short: string;
  text: string;
  facts: Array<{ label: string; value: string }>;
  /** Ekrandaki çubuk, kutular ve gün şeridi için sayılar. */
  visual: {
    availPct: number | null;
    limitPct: number;
    /** Dekara verilecek su (mm = m³/da); sulama gerekmiyorsa null. */
    amountMm: number | null;
    amountIsNet: boolean;
    dueInDays: number | null;
    days: Array<{ date: string; rain: number | null; use: number | null }>;
  };
  tip: string | null;
};

const dec = (v: number, d = 0) => v.toLocaleString('tr-TR', { maximumFractionDigits: d, minimumFractionDigits: d });

export function buildIrrigationDecision(input: {
  perennial: boolean;
  inSeason: boolean;
  kc: number | null;
  thetaRoot: number | null; // m³/m³
  texture: string | null;
  next: DayWeather[]; // bugünden itibaren
  lastIrrigationDaysAgo: number | null;
  efficiency: number | null; // sistem randımanı (0–1), bilinmiyorsa null
  dormant: boolean;
}): IrrigationDecision {
  const tw = (input.texture && TEXTURE[input.texture]) || TEXTURE['Tınlı'];
  const rootMm = input.perennial ? 1000 : 600;
  const taw = (tw.fc - tw.wp) * rootMm; // toplam yarayışlı su (mm)
  const p = input.perennial ? 0.5 : 0.45;
  const facts: IrrigationDecision['facts'] = [];
  const theta = input.thetaRoot;
  const depNow = theta === null ? null : Math.max(0, Math.min(taw * 1.2, (tw.fc - theta) * rootMm));
  const availPct = depNow === null ? null : Math.round(Math.max(0, 100 - (depNow / taw) * 100));
  if (availPct !== null) facts.push({ label: 'Kök bölgesinde su', value: `%${availPct} (yarayışlı suyun)` });
  facts.push({ label: 'Toprak', value: `${input.texture ?? 'Tınlı (varsayılan)'} · kök bölgesi ~${dec(taw)} mm su tutar` });
  const rain3 = input.next.slice(0, 3).reduce((s, d) => s + (d.rain ?? 0), 0);
  const rain5 = input.next.slice(0, 5).reduce((s, d) => s + (d.rain ?? 0), 0);
  facts.push({ label: 'Yağış (5 gün)', value: `~${dec(rain5)} mm` });
  if (input.kc !== null) {
    const et0 = input.next.slice(0, 5).map((d) => d.et0 ?? 0);
    const etc = (et0.reduce((a, b) => a + b, 0) / Math.max(1, et0.length)) * input.kc;
    facts.push({ label: 'Bitki su tüketimi', value: `~${dec(etc, 1)} mm/gün (Kc ${dec(input.kc, 2)})` });
  }
  facts.push({ label: 'Son sulama', value: input.lastIrrigationDaysAgo === null ? 'Kayıt yok' : `${input.lastIrrigationDaysAgo} gün önce` });

  const visual: IrrigationDecision['visual'] = {
    availPct, limitPct: Math.round((1 - p) * 100), amountMm: null, amountIsNet: true, dueInDays: null,
    days: input.next.slice(0, 5).map((d) => ({ date: d.date, rain: d.rain, use: input.kc !== null && d.et0 !== null ? d.et0 * input.kc : null })),
  };

  if (input.dormant || !input.inSeason || input.kc === null || input.kc <= 0.05) {
    return {
      tone: 'ok',
      short: input.dormant ? 'Kış dinlenmesi · sulama gerekmiyor' : 'Sulama sezonu dışında',
      text: input.dormant
        ? 'Ağaçlar kış dinlenmesinde, su tüketimi çok düşük. Kış yağışları kök bölgesini dolduruyor; sulama gerekmiyor. Kurak geçen kışlarda göz uyanmasından önce bir can suyu düşünülebilir.'
        : 'Bu dönem için rehberde ürünün su tüketimi yok (sezon dışı). Ekim/dikim yapıldıysa ürünü ve tarihi kayıtlara ekle.',
      facts, visual,
      tip: input.dormant ? 'Kurak geçen kışta göz uyanmadan önce bir can suyu düşün' : 'Ekim yaptıysan ürünü ve tarihi kaydet',
    };
  }
  if (depNow === null) {
    return { tone: 'info', short: 'Toprak nemi okunamadı', text: 'Kök bölgesi nem verisi alınamadı; sulama kararı için biraz sonra tekrar dene.', facts, visual, tip: 'Biraz sonra tekrar dene' };
  }

  // 5 günlük su dengesi
  let dep = depNow;
  let dayHit: number | null = dep >= p * taw ? 0 : null;
  for (let i = 0; i < Math.min(5, input.next.length) && dayHit === null; i++) {
    const d = input.next[i];
    dep = Math.max(0, dep + (d.et0 ?? 0) * input.kc - 0.8 * (d.rain ?? 0));
    if (dep >= p * taw) dayHit = i + 1;
  }
  const netMm = Math.round(Math.max(depNow, p * taw)); // tarla kapasitesine getirmek için
  const gross = input.efficiency ? Math.round(netMm / input.efficiency) : null;
  const need = { ...visual, amountMm: gross ?? netMm, amountIsNet: gross === null };
  const amount = `~${netMm} mm net${gross ? ` (sistem kaybıyla ~${gross} mm)` : ''}; dekara ~${gross ?? netMm} m³`;

  if (input.lastIrrigationDaysAgo !== null && input.lastIrrigationDaysAgo <= 2 && dayHit === 0) {
    return { tone: 'watch', short: 'Yeni sulandı · 2 gün sonra tekrar bak', text: `Son sulama ${input.lastIrrigationDaysAgo} gün önce kaydedilmiş; model nemi suyu henüz yansıtmamış olabilir. Sahada toprağı elle kontrol et.`, facts, visual, tip: 'Model suyu henüz görmemiş olabilir; toprağı elle kontrol et' };
  }
  if (dayHit === 0) {
    if (rain3 >= 15) {
      return { tone: 'watch', short: `Su azaldı · ${dec(rain3)} mm yağış bekleniyor, bekle`, text: `Kök bölgesindeki yarayışlı su %${availPct}'e indi ama 3 gün içinde ~${dec(rain3)} mm yağış bekleniyor. Yağış gelmezse ${amount} sula.`, facts, visual: need, tip: 'Önce yağışı bekle; gelmezse bu miktarı ver' };
    }
    return { tone: 'act', short: `Sula · ${amount.split(';')[0]}`, text: `Kök bölgesindeki yarayışlı su %${availPct}'e indi; bitki strese girmeden sula: ${amount}. Damla sulamada bu miktarı 2–3 güne bölebilirsin.`, facts, visual: { ...need, dueInDays: 0 }, tip: 'Damlada bu miktarı 2–3 güne bölebilirsin' };
  }
  if (dayHit !== null) {
    return { tone: 'watch', short: `${dayHit} gün sonra sulama zamanı`, text: `Bugün su yeterli (%${availPct}). Mevcut buharlaşma ve yağış tahminiyle ~${dayHit} gün sonra sulama gerekecek: ${amount}.`, facts, visual: { ...need, dueInDays: dayHit }, tip: null };
  }
  return { tone: 'ok', short: 'Su yeterli · 5 gün sulama gerekmiyor', text: `Kök bölgesinde yarayışlı su %${availPct}. Önümüzdeki 5 günde buharlaşma ve yağışla birlikte eşik aşılmıyor.`, facts, visual, tip: null };
}
