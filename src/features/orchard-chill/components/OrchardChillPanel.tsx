import type { Field } from '../../../types';
import { useOrchardChill } from '../hooks/useOrchardChill';
import PollinationWindowPanel from '../../orchard-pollination/components/PollinationWindowPanel';
import FruitLoadRadarPanel from '../../orchard-fruit-load/components/FruitLoadRadarPanel';
import HarvestReadinessPanel from '../../orchard-harvest-readiness/components/HarvestReadinessPanel';
import OrchardQualityPanel from '../../orchard-quality/components/OrchardQualityPanel';
import OrchardTrackingZonesPanel from '../../orchard-tracking-zones/components/OrchardTrackingZonesPanel';
import { Chips, Facts, Gauge, More, Tiles, Visual, VisualHead, dayMonthYear } from '../../../components/visual/VisualKit';

type Props = {
  field: Field | null | undefined;
  /** Yalnız soğuklama kartı; tozlaşma, takip alanı, meyve yükü ve hasat kartları ayrı başlıklarda gösterilir. */
  chillOnly?: boolean;
};

function metric(value: number | null | undefined, suffix: string) {
  return value === null || value === undefined ? '—' : `${value.toLocaleString('tr-TR')} ${suffix}`;
}

export default function OrchardChillPanel({ field, chillOnly = false }: Props) {
  const eligibleField =
    field &&
    !field.demo &&
    (field.cropCycle ?? 'annual') === 'perennial'
      ? field
      : null;

  const chill = useOrchardChill(eligibleField);
  const snapshot = chill.snapshot;

  if (!field) return null;
  if (field.demo) return null;
  if ((field.cropCycle ?? 'annual') !== 'perennial') return null;

  if (snapshot && snapshot.status === 'not_applicable') return null;

  const classicHours = snapshot?.localMetrics?.classicHours ?? null;
  const required = snapshot?.officialReference?.officialRequirementHours ?? null;

  return (
    <div style={{ display: 'contents' }}>
      <Visual label="Meyve soğuklama durumu">
        <VisualHead kicker="Kış dinlenmesi" title="Ağaç yeterince soğuk gördü mü?" onRefresh={() => void chill.refresh()} busy={chill.loading} />
        {!snapshot ? (
          <p>{chill.error && !chill.loading ? chill.error : 'Kış sıcaklıkları kontrol ediliyor…'}</p>
        ) : (
          <>
            {classicHours !== null && required ? (
              <Gauge label="Biriken soğuk" value={`${metric(classicHours, '')}/ ${metric(required, 'saat')}`} percent={(classicHours / required) * 100} />
            ) : (
              <Tiles items={[
                { label: 'Bu kış biriken soğuk', value: metric(classicHours, 'saat'), sub: '0–7,2 °C arası saatler', big: true },
                { label: 'Gereken', value: 'Bilinmiyor', sub: snapshot.variety ? 'bu çeşit için resmî değer yok' : 'çeşidi girersen karşılaştırılır' },
              ]} />
            )}
            <Chips items={[
              `${snapshot.crop}${snapshot.variety ? ` · ${snapshot.variety}` : ''}`,
              `${dayMonthYear(snapshot.windowStart)} – ${dayMonthYear(snapshot.windowEnd)}`,
              snapshot.coveragePct === null ? null : `Veri %${snapshot.coveragePct}`,
            ]} />
            <More title="Ayrıntılar ve kaynak">
              <p>Meyve ağaçları ilkbaharda düzenli uyanmak için kışın belli süre serin havaya ihtiyaç duyar. Değer, tarlanın saatlik sıcaklıklarından hesaplanır; resmî MGM istasyon gözlemi değildir.</p>
              <Facts items={[
                { label: 'Klasik 0–7,2 °C', value: metric(classicHours, 'saat') },
                { label: 'Utah', value: metric(snapshot.localMetrics?.utahUnits, 'CU') },
                { label: 'Dynamic Model', value: metric(snapshot.localMetrics?.chillPortions, 'CP') },
                { label: 'Karşılaştırma istasyonu', value: [snapshot.officialReference.stationName || 'MGM BİSİP', snapshot.officialReference.city].filter(Boolean).join(' · ') },
              ]} />
              {snapshot.evidence.map((item) => <p key={item}>{item}</p>)}
              {snapshot.warnings.map((item) => <p key={`warning-${item}`}>{item}</p>)}
              <a className="tp-v-btn" href={snapshot.officialReference.officialUrl} target="_blank" rel="noreferrer">MGM BİSİP’i aç</a>
            </More>
          </>
        )}
      </Visual>
      {chillOnly ? null : (
        <>
          <PollinationWindowPanel field={field} />
          <OrchardTrackingZonesPanel field={field} />
          <FruitLoadRadarPanel field={field} />
          <HarvestReadinessPanel field={field} />
          <OrchardQualityPanel field={field} />
        </>
      )}
    </div>
  );
}
