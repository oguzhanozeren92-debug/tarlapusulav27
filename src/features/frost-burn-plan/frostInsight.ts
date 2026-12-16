// Don kartı: arazi etkisi + ürün/evre kritik sıcaklığı + çiçeklenme aralığı (saf hesap, ağ yok).
// Çiçeklenme modeli (Utah soğuklama + GDH) yerel gözlemlerle sınandı (Aralık 2026):
//   kayısı (Malatya 2009–2011, Bingöl 2012) ortalama hata ~3 gün, en çok 7 gün;
//   badem (Malatya 2017–2018, Elazığ 1999–2001, Gaziantep 2019–2020) ortalama hata ~11 gün.
//   kiraz için yerel gözlemle sınama yapılmadı.
// Model geç kaldığında "henüz çiçek yok" denmesin diye aralık bu paylarla genişletilir ve
// evre kararı aralık içindeki EN HASSAS evreye göre verilir.
export type FrostPhase = 'pre' | 'bloom' | 'post';
export type FrostThreshold = { crop_key?: string; stage_key?: string; stage_label: string; kill10_c: number | null; kill90_c: number | null; phase: FrostPhase };
export type BloomRange = { earliest: string; latest: string; observed: boolean };

const MARGIN_DAYS: Record<string, number> = { kayisi: 7, badem: 14, kiraz: 14 };

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Sunucunun tahminini güven payıyla genişletir; tahmin yoksa null. */
export function bloomRange(bloom: any): BloomRange | null {
  const b = bloom?.bloom;
  if (!b?.earliest || !b?.latest || !['forecast', 'observed', 'bloomed_model'].includes(bloom?.status)) return null;
  if (bloom.status === 'observed') return { earliest: b.earliest, latest: b.latest, observed: true };
  const m = MARGIN_DAYS[String(bloom.crop_key)] ?? 14;
  return { earliest: addDays(b.earliest, -m), latest: addDays(b.latest, m), observed: false };
}

/** O tarihte ağacın içinde olabileceği dönemler (belirsizlik nedeniyle birden fazla olabilir). */
export function possiblePhases(date: string, range: BloomRange | null): FrostPhase[] {
  if (!range) {
    const month = Number(date.slice(5, 7));
    return month >= 2 && month <= 5 ? ['pre', 'bloom', 'post'] : [];
  }
  const out: FrostPhase[] = [];
  if (date >= addDays(range.earliest, -45) && date < range.latest) out.push('pre');
  if (date >= addDays(range.earliest, -5) && date <= addDays(range.latest, 5)) out.push('bloom');
  if (date > addDays(range.earliest, 5) && date <= addDays(range.latest, 30)) out.push('post');
  return out;
}

export type FrostVerdict = {
  level: 'dormant' | 'safe' | 'near' | 'loss' | 'heavy';
  criticalC: number | null;
  stageLabel: string | null;
};

/** Beklenen sıcaklığı, o tarihte olası en hassas evrenin %10 kayıp sınırıyla karşılaştırır. */
export function assessNight(tempC: number, date: string, thresholds: FrostThreshold[], range: BloomRange | null): FrostVerdict {
  const phases = possiblePhases(date, range);
  if (!phases.length) return { level: 'dormant', criticalC: null, stageLabel: null };
  let stages = thresholds.filter((t) => phases.includes(t.phase) && t.kill10_c !== null);
  // Kiraz ve elmada çiçek sonrası için ayrı evre yok; çiçek evresi geçerli sayılır.
  if (!stages.length) stages = thresholds.filter((t) => t.phase === 'bloom' && t.kill10_c !== null);
  if (!stages.length) return { level: 'dormant', criticalC: null, stageLabel: null };
  const worst = stages.reduce((a, b) => (Number(b.kill10_c) > Number(a.kill10_c) ? b : a));
  const criticalC = Number(worst.kill10_c);
  const heavy = stages.some((t) => t.kill90_c !== null && tempC <= Number(t.kill90_c));
  const level = heavy ? 'heavy' : tempC <= criticalC ? 'loss' : tempC <= criticalC + 1.5 ? 'near' : 'safe';
  return { level, criticalC, stageLabel: worst.stage_label };
}

type Hour = { tempC: number | null; windKmh: number | null; cloudPct: number | null; isDay: boolean | null };

/** Açık ve sakin gece saatlerinde çukur tarlanın ek soğumasını uygular. Isıtıcı yöndeki düzeltme
 *  uyarıyı zayıflatacağı için bilerek uygulanmaz. */
export function applyColdPool<T extends Hour>(hours: T[], adjustC: number | null | undefined): T[] {
  const adj = Number(adjustC ?? 0);
  if (!(adj < 0)) return hours;
  return hours.map((h) => (
    h.tempC !== null && h.isDay === false && h.windKmh !== null && h.windKmh <= 15 && h.cloudPct !== null && h.cloudPct <= 40
      ? { ...h, tempC: Math.round((h.tempC + adj) * 10) / 10 }
      : h
  ));
}

/** Beş günün tarla için en soğuk gecesi (bölge tahmini ile tarla düzeltmesinin düşüğü). */
export function coldestNight(days: any[]): { date: string; regionC: number; fieldC: number } | null {
  let best: { date: string; regionC: number; fieldC: number } | null = null;
  for (const d of days ?? []) {
    if (d?.temperature_min_c === null || d?.temperature_min_c === undefined) continue;
    const regionC = Number(d.temperature_min_c);
    const fieldC = Math.min(regionC, Number(d.terrain_adjusted_min_c ?? regionC));
    if (Number.isFinite(fieldC) && (!best || fieldC < best.fieldC)) best = { date: String(d.date), regionC, fieldC };
  }
  return best;
}
