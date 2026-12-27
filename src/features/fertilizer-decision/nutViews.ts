// Badem ve ceviz hesaplarının ekran modeli.
import type { AlmondNitrogen } from './almondNitrogen';
import type { WalnutNitrogen } from './walnutNitrogen';
import { doseTable, type NitrogenView } from './nitrogenView';

const kg = (v: number) => Math.round(v).toLocaleString('tr-TR');
const MANURE = 'Ahır gübresi ya da kompost veriyorsan azalt';
const empty = (message: string, source: string | null = null): NitrogenView => ({ chips: [], message, table: null, tips: [], details: [], source });

export function almondView(r: AlmondNitrogen, area: number | null): NitrogenView {
  if (r.status === 'no-age') return empty('Azot miktarını hesaplamak için dikim yılı gerekli.');
  if (r.status === 'too-young') return { ...empty('3 yaşından küçük fidanda dekara hesap yapılmaz.'), chips: [`${r.season}`, `${r.age} yaş`], tips: ['Fazla azot kökü yakabilir', 'Az miktarda ve bölerek ver'] };
  const basis = r.yieldSource === 'user' ? `${kg(r.kernelYield)} kg/da iç verim` : r.yieldSource === 'default' ? '100 kg/da iç verim (varsayım)' : 'Yalnız büyüme için';
  return {
    chips: [`${r.season}`, `${r.age} yaş`, basis], message: null,
    table: doseTable([{ name: 'Dekara', n: r.applyKgDa }], area),
    tips: ['Hepsini bir kerede verme', MANURE],
    details: ['Ağacın yaşına göre büyüme azotu ile beklenen iç verimin azotu toplanır. Verilen azotun %70’inin ağaca ulaştığı varsayıldı.'],
    source: 'Kaynak: Kaliforniya Üniversitesi badem azot bütçesi.',
  };
}

export function walnutView(r: WalnutNitrogen, area: number | null): NitrogenView {
  const source = 'Kaynak: Kaliforniya (CDFA/UC Davis) ceviz gübreleme rehberi.';
  if (r.status === 'no-age') return empty('Azot miktarını hesaplamak için dikim yılı gerekli.');
  const chips = [`${r.season}`, `${r.age} yaş`];
  if (r.status === 'needs-yield') return { ...empty('Cevizde azot verime göre hesaplanır. Beklediğin verimi gir.', source), chips };
  if (r.status === 'young') {
    const urea = (g: number) => `${(Math.round(g / 4.6) * 10).toLocaleString('tr-TR')} g`;
    return {
      chips, message: null,
      table: { unit: 'ağaç başına, yıllık', columns: ['En az', 'En çok'], rows: [
        { label: 'Saf azot', values: [`${r.minG} g`, `${r.maxG.toLocaleString('tr-TR')} g`], main: true },
        { label: 'Üre olarak', values: [urea(r.minG), urea(r.maxG)] },
      ] },
      tips: ['Hepsini bir kerede verme', 'Gövde dibine ve dikim çukuruna koyma'],
      details: ['Genç cevizde azot ağaç başına hesaplanır. Verimli toprakta ilk yıl azaltılabilir ya da hiç verilmeyebilir.'], source,
    };
  }
  return {
    chips: [...chips, `${kg(r.yieldKgDa)} kg/da kabuklu${r.yieldSource === 'default' ? ' (varsayım)' : ''}`], message: null,
    table: doseTable([{ name: 'Damla', n: r.drip.nKgDa }, { name: 'Serpme', n: r.broadcast.nKgDa }], area),
    tips: ['Hepsini bir kerede verme', MANURE, 'Kuyu suyun nitratlıysa azalt'],
    details: ['Miktar, beklenen kabuklu verime ve gübreyi verme şekline göre hesaplanır.'], source,
  };
}
