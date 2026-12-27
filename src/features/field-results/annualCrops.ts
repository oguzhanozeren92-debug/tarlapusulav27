// Tek yıllık ürün tanıma, bölgeye göre olağan tahıl takvimi ve hasat dönemi.
import { PLANTING_CROPS } from '../planting-readiness/plantingReadiness';
import { regionOfCity } from '../fertilizer-decision/regionalNitrogen';
import { STAGE_LABEL, type AnnualKind, type CerealStage } from './annualResults';

const lower = (v: string | null | undefined) => String(v ?? '').trim().toLocaleLowerCase('tr-TR');
const CEREAL = /buğday|bugday|^arpa(?!c)|yulaf|çavdar|cavdar|tritikale/;
const VEGETABLE = /domates|biber|hıyar|salatalık|bamya|patlıcan|kabak|karpuz|kavun/;
const OTHER = /çörek otu|corek otu|kimyon|soğan|sarımsak|kanola|kolza|aspir|yonca|fiğ|susam|soya|bezelye|bakla/;

export function plantingCropOf(crop: string | null | undefined) {
  const c = lower(crop);
  if (/kara\s?bu/.test(c)) return null;
  if (/yulaf|çavdar|tritikale/.test(c)) return PLANTING_CROPS.find((p) => p.key === 'arpa') ?? null;
  return PLANTING_CROPS.find((p) => c.startsWith(lower(p.label))) ?? null;
}

export function annualKindOf(crop: string | null | undefined): AnnualKind | null {
  const c = lower(crop);
  if (!c || /kara\s?bu/.test(c)) return null;
  if (CEREAL.test(c)) return 'cereal';
  if (plantingCropOf(c)) return 'summer';
  if (VEGETABLE.test(c)) return 'vegetable';
  return OTHER.test(c) ? 'other' : null;
}

/** Doğu Anadolu yaklaşık bir ay geç, Akdeniz bir ay erken gelişir. */
const SHIFT: Partial<Record<string, number>> = { dogu: 1, akdeniz: -1 };
export const stageLabelOf = (key: CerealStage) => STAGE_LABEL[key];

export function cerealStageByCalendar(city: string | null | undefined, today: Date): CerealStage {
  const m = ((today.getMonth() + 1 - (SHIFT[regionOfCity(city) ?? ''] ?? 0) + 11) % 12) + 1;
  if (m === 10 || m === 11) return 'sowing';
  if (m === 12 || m <= 3) return 'tillering';
  if (m === 4) return 'jointing';
  if (m === 5) return 'heading';
  if (m === 6) return 'filling';
  return m === 7 ? 'harvest' : 'fallow';
}

/** [başlangıç ay, gün, etiket] */
const HARVEST: Record<string, [number, number, string]> = {
  akdeniz: [5, 15, 'Mayıs ortası – Haziran ortası'], guneydogu: [6, 1, 'Haziran'], ege: [6, 10, 'Haziran ortası – Temmuz ortası'],
  marmara: [6, 15, 'Haziran ortası – Temmuz ortası'], trakya: [6, 15, 'Haziran ortası – Temmuz ortası'], orta: [7, 1, 'Temmuz'],
  karadeniz: [7, 1, 'Temmuz'], dogu: [7, 10, 'Temmuz ortası – Ağustos ortası'],
};
export function cerealHarvest(city: string | null | undefined, today: Date) {
  const region = regionOfCity(city);
  const w = region ? HARVEST[region] : null;
  if (!w) return null;
  let start = new Date(today.getFullYear(), w[0] - 1, w[1]);
  if (today.getTime() - start.getTime() > 35 * 86_400_000) start = new Date(today.getFullYear() + 1, w[0] - 1, w[1]);
  return { label: `${w[2]} ${start.getFullYear()}`, days: Math.round((start.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000) };
}
