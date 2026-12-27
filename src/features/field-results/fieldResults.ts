// Bahçe verilerinin net sonuçları. Kış soğuğu, çiçek, meyve yükü, hasat ve kalite tek yerde
// birbirine bağlanır; aynı sonuç hem Tarla Durumu başlıklarında hem Pusula logosunda görünür.
// Sayı yalnız gerçek kayıttan ya da hesaptan gelir; veri yoksa sonuç üretilmez.

import type { CropRisk } from '../disease-risk/cropRisk';
import { cropRiskItems } from '../disease-risk/cropRiskView';
import { annualItems, type AnnualFacts } from './annualResults';
import type { ResultDay, ResultItem } from './resultTypes';

export type FieldFacts = {
  /** Tek yıllık ürün; doluysa aşağıdaki bahçe alanları boştur. */
  annual?: AnnualFacts | null;
  chill: { hours: number; required: number | null } | null;
  /** Yalnız son haftalarda girilmiş ağaç gözlemleri sayılır; eski sezonun kaydı bugünü anlatmaz. */
  trees: {
    count: number; flowering: number; waterStress: number; stress: number;
    fruitLevel: 'none' | 'low' | 'medium' | 'high' | 'very_high' | null; fruitMean: number | null;
  } | null;
  pollination: { mode: 'insect' | 'wind'; today: 'good' | 'watch' | 'poor' | null; from: string | null; to: string | null; limiting: string | null } | null;
  harvest: { status: 'harvested' | 'window' | 'approaching' | 'early' | 'insufficient'; days: number | null; label: string | null; dormant: boolean } | null;
  quality: Array<{ label: string; value: string }> | null;
  zoneCount: number | null;
  /** Badem, üzüm, zeytin, fıstık, kiraz ve kayısıda: havaya göre hastalık ve zararlı uygunluğu. */
  cropRisk?: CropRisk | null;
};

export type TopicKey = 'chill' | 'bloom' | 'zones' | 'fruit' | 'harvest' | 'quality';
export type { ResultDay, ResultItem } from './resultTypes';

const LOAD = { none: 'Meyve yok', low: 'Yük düşük', medium: 'Yük orta', high: 'Yük yüksek', very_high: 'Yük çok yüksek' } as const;
const WEATHER = { good: 'hava uygun', watch: 'hava sınırlı', poor: 'hava uygun değil' } as const;
const num = (v: number) => Math.round(v).toLocaleString('tr-TR');
const left = (days: number) => (days > 60 ? `yaklaşık ${Math.round(days / 30)} ay` : `yaklaşık ${days} gün`);

function chillState(f: FieldFacts) {
  if (!f.chill) return null;
  const { hours, required } = f.chill;
  return { hours, required, missing: required ? Math.max(0, required - hours) : null };
}

/** Kapalı başlığın altında görünen tek satırlık sonuçlar. */
export function topicResults(f: FieldFacts): Partial<Record<TopicKey, string>> {
  const out: Partial<Record<TopicKey, string>> = {};
  const c = chillState(f);
  if (c) out.chill = c.missing === null ? `${num(c.hours)} saat soğuk birikti`
    : c.missing === 0 ? `Tamam: ${num(c.hours)} / ${num(c.required!)} saat` : `${num(c.hours)} saat birikti, ${num(c.missing)} saat kaldı`;

  if (f.trees && f.trees.flowering > 0) {
    const p = f.pollination;
    out.bloom = p?.today ? `${f.trees.flowering} ağaç çiçekte, bugün ${WEATHER[p.today]}${p.from && p.to ? ` (${p.from}–${p.to})` : ''}` : `${f.trees.flowering} ağaç çiçekte`;
  } else if (f.harvest?.dormant) out.bloom = 'Ağaçlar dinlenmede, zamanı gelmedi';
  else if (f.trees) out.bloom = 'Yeni çiçek kaydı yok';

  if (f.zoneCount !== null) out.zones = f.zoneCount > 0 ? `${f.zoneCount} bölge takipte` : 'Henüz bölge çizilmedi';

  if (f.trees) {
    out.fruit = f.trees.fruitLevel ? `${LOAD[f.trees.fruitLevel]}${f.trees.fruitMean ? `, ağaç başına ${num(f.trees.fruitMean)} meyve` : ''}`
      : f.harvest?.dormant ? 'Dinlenme dönemi, sayım zamanı değil' : 'Henüz sayım girilmedi';
  }

  const h = f.harvest;
  if (h?.status === 'harvested') out.harvest = 'Bu sezon hasat edildi';
  else if (h && h.days !== null && h.days >= 0) out.harvest = `${left(h.days)[0].toLocaleUpperCase('tr-TR')}${left(h.days).slice(1)} var${h.label ? ` · ${h.label}` : ''}`;
  else if (h?.status === 'window') out.harvest = 'Hasat dönemindesin';

  if (f.quality) out.quality = f.quality.length ? f.quality.slice(0, 2).map((m) => `${m.label}: ${m.value}`).join(' · ') : 'Henüz ölçüm girilmedi';
  return out;
}

/** Verileri birbirine bağlayıp Pusula'nın söyleyeceği net sonuçları üretir (önem sırasıyla). */
export function resultItems(f: FieldFacts, days: ResultDay[], today: Date, dayName: (iso: string) => string): ResultItem[] {
  if (f.annual) {
    const start = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return annualItems(f.annual, days.filter((d) => d.date >= start).slice(0, 7), today, dayName);
  }
  const out: ResultItem[] = [];
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const month = today.getMonth() + 1;
  const next = days.filter((d) => d.date >= iso).slice(0, 7);
  const past = days.filter((d) => d.date < iso).slice(-14);
  const workable = next.filter((d) => d.workable).map((d) => dayName(d.date));
  const when = workable.length ? `Uygun günler: ${workable.slice(0, 3).join(', ')}` : undefined;

  if (f.cropRisk) out.push(...cropRiskItems(f.cropRisk, iso, dayName));

  // Çiçek kaydı + tozlaşma havası + don tahmini
  if (f.trees && f.trees.flowering > 0) {
    const cold = next.filter((d) => d.tmin !== null && d.tmin <= -1).sort((a, b) => a.tmin! - b.tmin!)[0];
    const p = f.pollination;
    if (cold) out.push({
      id: 'resultbloom-frost', priority: 97, tone: 'danger',
      title: `${f.trees.flowering} ağacın çiçekte ve ${dayName(cold.date)} gecesi ${cold.tmin!.toLocaleString('tr-TR')} °C bekleniyor.`,
      action: 'Çiçek bu soğukta zarar görebilir; don önlemini o geceden önce hazırla.',
    });
    else if (p?.today) out.push({
      id: `resultbloom-${p.today}`, priority: 86, tone: p.today === 'poor' ? 'warning' : 'info',
      title: `${f.trees.flowering} ağacın çiçekte; bugün tozlaşma için ${WEATHER[p.today]}${p.from && p.to ? ` (${p.from}–${p.to})` : ''}.`,
      action: p.mode === 'insect' ? 'Arıların çalıştığı saatlerde ilaçlama yapma.' : 'Bu ürün rüzgârla tozlaşır; yağışsız ve hafif rüzgârlı saatler iyidir.',
    });
  }

  // Ağaçtaki su stresi kaydı + yağış
  if (f.trees && f.trees.waterStress > 0) {
    const rainPast = past.reduce((s, d) => s + (d.rain ?? 0), 0);
    const rainNext = next.reduce((s, d) => s + (d.rain ?? 0), 0);
    out.push({
      id: 'resultwater-stress', priority: 85, tone: 'warning',
      title: `${f.trees.waterStress} ağaçta su stresi kaydın var${past.length >= 10 ? `; son 14 günde ${num(rainPast)} mm yağdı, 7 günde ${num(rainNext)} mm bekleniyor` : ''}.`,
      action: rainNext >= 15 ? 'Yağış yeterli olabilir; yağıştan sonra bu ağaçları tekrar kontrol et.' : 'Önce bu ağaçların toprağına ve damlatıcılarına bak.',
    });
  }

  // Hasat zamanı + çalışma havası + meyve yükü
  const h = f.harvest;
  if (h && h.status !== 'harvested' && !h.dormant && (h.status === 'window' || (h.days !== null && h.days >= 0 && h.days <= 35))) {
    const load = f.trees?.fruitLevel && f.trees.fruitLevel !== 'none' ? ` ${LOAD[f.trees.fruitLevel]}.` : '';
    out.push({
      id: `resultharvest-${h.status}`, priority: h.status === 'window' ? 87 : 74, tone: h.status === 'window' ? 'warning' : 'info',
      title: h.days !== null && h.days > 0 ? `Hasada ${left(h.days)} kaldı.${load}` : `Hasat dönemindesin.${load}`,
      action: 'Olgunluğu birkaç ağaçta kontrol et; işçi ve kasayı uygun güne ayarla.', when,
    });
  }

  // Kış soğuğu + mevsim + budama için uygun günler (yalnız kış ve erken ilkbahar)
  const c = chillState(f);
  if (c && c.hours > 0 && (month >= 11 || month <= 3)) {
    const done = c.missing === 0;
    out.push({
      id: `resultchill-${done ? 'done' : 'on'}`, priority: 72, tone: 'info',
      title: c.missing === null ? `Bu kış ${num(c.hours)} saat soğuk birikti.`
        : done ? `Ağaçların kış soğuğu tamamlandı (${num(c.hours)} / ${num(c.required!)} saat).`
          : `Bu kış ${num(c.hours)} saat soğuk birikti, ${num(c.missing)} saat daha gerekiyor.`,
      action: done ? 'Ilık günlerde gözler uyanabilir; bundan sonra don tahminini yakından izle.'
        : c.missing !== null && month >= 2 && month <= 3 ? 'Soğuk eksik kalırsa uyanma düzensiz olabilir; gözleri takip et.'
          : 'Ağaçlar dinlenmede; budama ve kış bakımı için zamanın var.',
      when: done ? undefined : when,
    });
  }
  return out.sort((a, b) => b.priority - a.priority);
}
