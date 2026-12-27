// Pusula logosundaki özet için azot maddesi. Hesap gübre kararıyla aynı fonksiyonlardan gelir.
import { calculateAlmondNitrogen, isAlmond, type AlmondYieldInput } from './almondNitrogen';
import { calculateWalnutNitrogen, isWalnut } from './walnutNitrogen';
import { buildRegionalNitrogen, regionalCropOf, type Irrigation } from './regionalNitrogen';
import { nitrogenTiming } from './fertilizerDecision';

export type NitrogenBrief = { id: string; title: string; action: string; when: string };

const PLACE = 'Ayrıntı: Tarla durumu > Gübre.';

export function buildNitrogenBrief(input: {
  crop: string; today: Date; lat: number | null; lon: number | null;
  plantingYear: number | null; bearing: boolean | null;
  almondYield: AlmondYieldInput | null; walnutYield: number | null;
  city?: string | null; irrigation?: Irrigation; organicMatter?: number | null; pistachioYield?: number | null;
}): NitrogenBrief | null {
  const almondCrop = isAlmond(input.crop);
  const regionalCrop = regionalCropOf(input.crop);
  if (!almondCrop && !regionalCrop && !isWalnut(input.crop)) return null;
  const month = input.today.getMonth() + 1;
  const timing = nitrogenTiming(input.crop, month, input.lat, input.lon, input.irrigation === 'rainfed');
  // Pusula'da yalnız azot dönemi geldiğinde görünür.
  if (!timing || timing.monthsUntil !== 0) return null;
  const common = { plantingYear: input.plantingYear, year: input.today.getFullYear(), month, bearing: input.bearing };
  const name = regionalCrop === 'uzum' ? 'Bağ' : regionalCrop === 'antep' ? 'Antep fıstığı' : regionalCrop ? input.crop.trim() : almondCrop ? 'Badem' : 'Ceviz';
  const make = (key: string, title: string, action: string): NitrogenBrief => ({
    id: `nitrogen-${key}`, title, action: `${action} ${PLACE}`, when: `${timing.step}: ${timing.label}`,
  });
  const askYear = () => make('year', `${name} azot zamanı: miktarı hesaplayabilirim`, 'Dikim yılını ekle.');
  const split = 'Hepsini bir kerede verme.';
  const refine = 'Kendi verimini girersen netleşir.';

  if (regionalCrop) {
    const g = buildRegionalNitrogen({
      ...common, crop: input.crop, city: input.city ?? null, irrigation: input.irrigation ?? null,
      organicMatter: input.organicMatter ?? null, area: null, pistachioYield: input.pistachioYield ?? null,
    });
    if (!g) return null;
    if (g.brief) return make(`${regionalCrop}-${g.brief.replace(/[^0-9]+/g, '_')}`, `${name} azot zamanı: ${g.brief}`, `${g.oneShot ? 'Kuruda tamamını ekimle ver.' : split}${g.assumption ? ` ${g.assumption}yla.` : ''}`);
    if (g.ask === 'year') return askYear();
    if (g.ask === 'pistachio-yield') return make('yield', `${name} azot zamanı: miktarı hesaplayabilirim`, 'Beklediğin verimi gir.');
    return null;
  }
  if (almondCrop) {
    const r = calculateAlmondNitrogen({ ...common, yieldInput: input.almondYield });
    if (r.status === 'no-age') return askYear();
    if (r.status === 'too-young') return null;
    const n = Math.round(r.applyKgDa);
    const basis = r.yieldSource === 'user' ? `Dekara ${Math.round(r.kernelYield)} kg iç verime göre.`
      : r.yieldSource === 'default' ? `Dekara 100 kg iç verim varsayıldı. ${refine}` : `Yalnız ağacın büyümesi için. ${refine}`;
    return make(`${n}-${r.yieldSource}`, `Badem azot zamanı: yıllık toplam ~${n} kg/da (~${Math.round(r.ureaKgDa)} kg üre)`, `${split} ${basis}`);
  }
  const r = calculateWalnutNitrogen({ ...common, yieldKgDa: input.walnutYield });
  if (r.status === 'no-age') return askYear();
  if (r.status === 'needs-yield') return make('yield', 'Ceviz azot zamanı: miktarı hesaplayabilirim', 'Beklediğin verimi gir.');
  if (r.status === 'young') return make(`young-${r.age}`, `Ceviz azot zamanı: yıllık toplam ${r.minG}–${r.maxG} g/ağaç saf azot`, split);
  const basis = r.yieldSource === 'user' ? `Dekara ${Math.round(r.yieldKgDa)} kg kabuklu verime göre.` : `Dekara ${Math.round(r.yieldKgDa)} kg kabuklu verim varsayıldı. ${refine}`;
  return make(`${Math.round(r.drip.nKgDa)}-${r.yieldSource}`,
    `Ceviz azot zamanı: yıllık toplam damlada ~${Math.round(r.drip.nKgDa)}, serpmede ~${Math.round(r.broadcast.nKgDa)} kg/da`, `${split} ${basis}`);
}
