import type { LongTermClimate, RecentClimateMonth } from '../../services/fieldCropSuitability.service';

export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const n1 = (v: number) => v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const deg = (v: number) => `${n1(v)} °C`;

/** Yağış farkı: 10 mm'den az normalde yüzde yanıltıcı olur, mm yazılır. */
export function rainDiff(mm: number, normal: number): { text: string; tone: 'less' | 'more' | 'same' } {
  const diff = mm - normal;
  if (Math.abs(diff) < 5 || (normal >= 10 && Math.abs(diff) / normal < 0.1)) return { text: 'normale yakın', tone: 'same' };
  const size = normal >= 10 && Math.abs(diff) / normal <= 1 ? `%${Math.round((Math.abs(diff) / normal) * 100)}` : `${Math.abs(diff)} mm`;
  return { text: `normalden ${size} ${diff < 0 ? 'az' : 'fazla'}`, tone: diff < 0 ? 'less' : 'more' };
}

export function monthSentence(m: RecentClimateMonth, long: LongTermClimate) {
  const i = Number(m.month.slice(5)) - 1;
  const normal = long.monthlyRainMm[i];
  const day = Number(m.until.slice(8));
  const rain = m.complete
    ? `${MONTHS[i]} normalde ${normal} mm yağış alır, bu yıl ${m.rainMm} mm aldı: ${rainDiff(m.rainMm, normal).text}.`
    : `${MONTHS[i]} ayında ${day}'e kadar ${m.rainMm} mm yağdı; ayın normali ${normal} mm.`.replace(/(\d+)'e kadar/, 'ilk $1 günde');
  if (!m.complete || m.meanC === null) return rain;
  const d = Math.round((m.meanC - long.monthlyC[i]) * 10) / 10;
  return `${rain} Sıcaklık ${deg(m.meanC)}, ${Math.abs(d) < 0.5 ? 'normal seviyede' : `normalden ${n1(Math.abs(d))} derece ${d > 0 ? 'sıcak' : 'soğuk'}`}.`;
}

/** Biten ayın yağışı kayıtlı yıllar içinde ilk üçteyse söylenir. */
export function rankSentence(m: RecentClimateMonth, long: LongTermClimate): string | null {
  if (!m.complete) return null;
  const i = Number(m.month.slice(5)) - 1;
  const own = m.month.slice(0, 4);
  const past = Object.entries(long.rainByYear).filter(([y]) => y !== own).map(([, v]) => v[i]);
  if (past.length < 20 || long.monthlyRainMm[i] < 10) return null;
  const dry = past.filter((x) => x <= m.rainMm).length + 1;
  const wet = past.filter((x) => x >= m.rainMm).length + 1;
  const place = Math.min(dry, wet);
  if (place > 3) return null;
  return `${past.length + 1} yılın en ${dry <= wet ? 'kurak' : 'yağışlı'} ${place === 1 ? '' : `${place}. `}${MONTHS[i].toLocaleLowerCase('tr-TR')} ayı.`;
}

export function yearSoFar(recent: RecentClimateMonth[], long: LongTermClimate) {
  const done = recent.filter((m) => m.complete);
  if (done.length < 3) return null;
  const mm = done.reduce((a, m) => a + m.rainMm, 0);
  const normal = done.reduce((a, m) => a + long.monthlyRainMm[Number(m.month.slice(5)) - 1], 0);
  return { months: done.length, mm, normal, ...rainDiff(mm, normal) };
}
