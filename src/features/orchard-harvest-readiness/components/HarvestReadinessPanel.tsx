import type { Field } from '../../../types';
import { useHarvestReadiness } from '../hooks/useHarvestReadiness';
import QuickCalendarButton from '../../calendar/components/QuickCalendarButton';
import { More, Strip, Tiles, Visual, VisualHead, weekday } from '../../../components/visual/VisualKit';

type Props = { field: Field | null | undefined };

/** Gün ay yıl: 8 Aralık 2027 */
function fullDate(value: string | null) {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00`);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

const STAGE_TR: Record<string, string> = {
  dormancy: 'Kış dinlenmesi', dormant: 'Kış dinlenmesi', post_harvest: 'Hasat sonrası', 'post-harvest': 'Hasat sonrası',
  bud_break: 'Göz uyanması', budbreak: 'Göz uyanması', flowering: 'Çiçeklenme', bloom: 'Çiçeklenme',
  fruit_set: 'Meyve tutumu', fruit_growth: 'Meyve büyümesi', hull_split: 'Kabuk çatlaması', maturation: 'Olgunlaşma',
  harvest: 'Hasat', harvest_window: 'Hasat dönemi', leaf_fall: 'Yaprak dökümü', vegetative: 'Vejetatif gelişim',
};
function stageTr(value: string | null) {
  if (!value) return null;
  const key = value.trim().toLowerCase().replace(/\s+/g, '_');
  return STAGE_TR[key] ?? value;
}

export default function HarvestReadinessPanel({ field }: Props) {
  const state = useHarvestReadiness(field);
  const data = state.snapshot;

  if (!field || field.demo || (field.cropCycle ?? 'annual') !== 'perennial') return null;

  return (
    <Visual label="Hasat olgunluk penceresi">
      <VisualHead kicker="Hasat zamanı" title={data?.headline ?? 'Hasada ne kadar yakınız?'} onRefresh={() => void state.refresh()} busy={state.loading} />
      {!data ? (
        <p>{state.error && !state.loading ? state.error : 'Dönem, hasat geçmişi ve hava kontrol ediliyor…'}</p>
      ) : (
        <>
          <Tiles items={[
            {
              label: 'Hasada kalan', big: true,
              value: data.daysToExpectedHarvest === null ? 'Net değil' : data.daysToExpectedHarvest > 60 ? `~${Math.round(data.daysToExpectedHarvest / 30)} ay` : data.daysToExpectedHarvest >= 0 ? `~${data.daysToExpectedHarvest} gün` : 'Tarih geçti',
              sub: data.expectedWindowLabel ?? fullDate(data.expectedHarvestDate),
            },
            { label: 'Saha gözlemi', value: stageTr(data.orchardStage ?? data.phenologyStage) ?? 'Kayıt yok' },
          ]} />
          <Strip title="Hasat için hava · koyu: uygun" items={data.workWeather.days.map((day) => ({
            key: day.date, top: weekday(day.date), value: day.label === 'uygun' ? 'Uygun' : day.label === 'temkinli' ? 'Dikkat' : 'Değil',
            sub: day.precipitationMm === null ? null : `${day.precipitationMm} mm`,
            tone: day.label === 'uygun' ? 'ok' as const : day.label === 'temkinli' ? 'watch' as const : 'bad' as const,
          }))} />
          {data.expectedHarvestDate && (data.daysToExpectedHarvest == null || data.daysToExpectedHarvest >= 0) ? (
            <QuickCalendarButton
              className="tp-v-btn is-primary is-wide"
              fieldId={String(field.id)}
              reminderType="Hasat"
              title="Hasat planı"
              reminderDate={data.expectedHarvestDate}
              notes={`${data.headline} · ${data.meaning}`}
              label="Hasadı takvime ekle"
            />
          ) : null}
          <More title="Neye göre?">
            <p>{data.meaning}</p>
            <p>{data.workWeather.note}</p>
            {data.evidence.map((item) => <p key={item}>{item}</p>)}
            {data.warnings.map((item) => <p key={`w-${item}`}>{item}</p>)}
          </More>
        </>
      )}
    </Visual>
  );
}
