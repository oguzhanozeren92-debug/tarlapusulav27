import type { Field } from '../../../types';
import { useFieldYieldHarvestQuality } from '../../yield-quality/hooks/useFieldYieldHarvestQuality';
import { buildOrchardQualitySummary } from '../services/orchardQualitySummary.service';
import { More, Tiles, Tips, Visual, VisualHead } from '../../../components/visual/VisualKit';

type Props = { field: Field | null | undefined };

export default function OrchardQualityPanel({ field }: Props) {
  const qualityState = useFieldYieldHarvestQuality(field);
  const summary = buildOrchardQualitySummary(qualityState.snapshot);

  if (!field || field.demo || (field.cropCycle ?? 'annual') !== 'perennial') return null;

  return (
    <Visual label="Hasat kalite kaydı">
      <VisualHead kicker="Hasat kalitesi" title={summary.headline} onRefresh={() => void qualityState.refresh()} busy={qualityState.loading} />
      {!qualityState.snapshot && (qualityState.error || qualityState.loading) ? (
        <p>{qualityState.error ?? 'Hasat ve kalite kayıtları kontrol ediliyor…'}</p>
      ) : (
        <>
          <Tiles items={summary.metrics.map((metric) => ({ label: metric.label, value: metric.value, sub: metric.explanation }))} />
          {summary.metrics.length ? null : <Tips items={['Kalite ölçümünü girince burada görünür; tahmin gösterilmez']} />}
          <More title="Kayıt ayrıntıları">
            <p>{summary.meaning}</p>
            {summary.harvestDate ? <p>Hasat tarihi: {summary.harvestDate}</p> : null}
            {summary.evidence.map((item) => <p key={item}>{item}</p>)}
            {summary.warnings.map((item) => <p key={`w-${item}`}>{item}</p>)}
          </More>
        </>
      )}
    </Visual>
  );
}
