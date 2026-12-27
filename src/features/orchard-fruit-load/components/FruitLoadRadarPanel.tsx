import type { Field } from '../../../types';
import { useFruitLoadRadar } from '../hooks/useFruitLoadRadar';
import type { FruitLoadRadarLevel } from '../types/fruitLoadRadar';
import { Gauge, More, Strip, Tiles, Tips, Visual, VisualHead } from '../../../components/visual/VisualKit';

type Props = { field: Field };

const LABEL: Record<FruitLoadRadarLevel, string> = {
  none: 'Meyve yükü yok',
  low: 'Düşük meyve yükü',
  medium: 'Orta meyve yükü',
  high: 'Yüksek meyve yükü',
  very_high: 'Çok yüksek meyve yükü',
  unknown: 'Meyve yükü henüz bilinmiyor',
};

function whole(value: number | null) {
  return value === null ? '—' : Math.round(value).toLocaleString('tr-TR');
}

export default function FruitLoadRadarPanel({ field }: Props) {
  const radar = useFruitLoadRadar(field);
  const data = radar.snapshot;

  if (data.status === 'not_applicable') return null;

  return (
    <Visual label="Meyve sayımı ve hasat yükü">
      <VisualHead kicker="Meyve yükü" title={LABEL[data.level]} onRefresh={() => void radar.refresh()} busy={radar.loading} />
      {data.status === 'empty' ? (
        <Tips items={['Önce bahçene ağaç ekle; yük ağaç kayıtlarından hesaplanır']} />
      ) : data.status === 'insufficient' ? (
        <Tips items={['Ağaç gözleminde meyve yükünü seç ya da saydığın adedi gir', 'Uydudan meyve sayısı tahmin edilmez']} />
      ) : (
        <>
          <Gauge label="Gözlenen ağaç" value={`${data.fruitContextTreeCount} / ${data.treeCount}`} percent={data.treeCount ? (data.fruitContextTreeCount / data.treeCount) * 100 : 0} />
          <Strip title="Ağaçların meyve yükü (adet)" items={([['Yok', 'none'], ['Düşük', 'low'], ['Orta', 'medium'], ['Yüksek', 'high'], ['Çok', 'very_high']] as const).map(([top, key]) => ({
            key, top, value: String(data.distribution[key]), tone: data.distribution[key] ? 'ok' as const : undefined,
          }))} />
          <Tiles items={[
            { label: 'Ağaç başına ortalama', value: whole(data.measuredFruitCountMean), sub: `${data.measuredFruitCountTreeCount} ağaçta sayıldı` },
            { label: 'Kaba bahçe toplamı', value: data.projectionEligible ? `≈ ${whole(data.projectedFruitCount)}` : '—', sub: data.projectionReason },
          ]} />
          <Tips items={[
            data.stressTreeCount ? `${data.stressTreeCount} ağaçta stres kaydı var` : null,
            data.waterStressTreeCount ? `${data.waterStressTreeCount} ağaçta su stresi kaydı var` : null,
            data.alternancePossible ? 'Var–yok yılı (alternans) görülebilir' : null,
          ]} />
          <More title="Neye göre?">
            {data.evidence.map((item) => <p key={item}>{item}</p>)}
            {data.warnings.map((item) => <p key={item}>{item}</p>)}
          </More>
        </>
      )}
      {radar.error ? <p>{radar.error}</p> : null}
    </Visual>
  );
}
