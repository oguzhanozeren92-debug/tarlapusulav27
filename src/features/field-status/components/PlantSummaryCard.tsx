// Özet · Bitki kararı
// Bitki sekmesindeki ayrı ayrı göstergeleri (gelişim dönemi, kış soğuklanması, uydu bitki ölçümü)
// tek cümlelik bir karara bağlar. Kapalıyken tek satır; dokununca kısa gerekçe açılır.
import { TileArt } from '../../../components/visual/TileArt';
import { TileText } from '../../../components/visual/TileText';
import { useMemo, useState } from 'react';
import { ChevronRight, Leaf } from 'lucide-react';
import { Chips, Facts, Gauge, More, Tiles, Tips, Visual } from '../../../components/visual/VisualKit';
import { useOrchardChill } from '../../orchard-chill/hooks/useOrchardChill';
import type { FieldBiophysicsInsight } from '../../../services/fieldBiophysicsInsight.service';

type Props = {
  field: any;
  perennial: boolean;
  stageKey: string | null;
  stageLabel: string | null;
  insight: FieldBiophysicsInsight;
  latestDate: string | null;
  onOpenDetail: () => void;
};

const DORMANT = /dorman|kış dinlen|kis dinlen|post_harvest|hasat sonrası/i;

const shortDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(iso)) : null;

export default function PlantSummaryCard({ field, perennial, stageKey, stageLabel, insight, latestDate, onOpenDetail }: Props) {
  const [open, setOpen] = useState(false);
  // Aynı önbelleği Bitki sekmesi de kullanır; ek istek doğurmaz.
  const chill = useOrchardChill(perennial ? field : null);
  const chillHours = chill.snapshot?.localMetrics?.classicHours ?? null;
  const required = chill.snapshot?.officialReference?.officialRequirementHours ?? null;

  const decision = useMemo(() => {
    const dormant = DORMANT.test(`${stageKey ?? ''} ${stageLabel ?? ''}`);
    const falling = Object.values(insight.trends ?? {}).some((t: any) => t?.direction === 'falling' && !insight.expectedSeasonalDecline);
    const facts: Array<{ label: string; value: string }> = [];
    if (stageLabel) facts.push({ label: 'Dönem', value: stageLabel });
    if (perennial && chillHours !== null) {
      facts.push({
        label: 'Kış soğuğu',
        value: required ? `${Math.round(chillHours)} / ${Math.round(required)} saat` : `${Math.round(chillHours)} saat birikti`,
      });
    }
    if (latestDate) {
      facts.push({
        label: 'Uydu ölçümü',
        value: `${shortDate(latestDate)} · ${insight.comparisonReady ? insight.comparisonLabel || insight.monitoringLabel : insight.monitoringLabel || 'ilk ölçüm'}`,
      });
    }
    if (insight.topChanges?.[0]) facts.push({ label: 'Öne çıkan değişim', value: insight.topChanges[0] });

    let tone: 'ok' | 'watch' | 'info' = 'ok';
    let short: string;
    let text: string;
    let tip: string | null = null;
    if (dormant && perennial) {
      short = 'Kış dinlenmesi · yapılacak acil iş yok';
      text = `Ağaçlar kış dinlenmesinde${chillHours !== null ? `, bu kış ${Math.round(chillHours)} saat soğuk birikti` : ''}. Uydudaki düşük değerler bu dönem için normal. Budama ve kış bakımı dönemi; çiçeklenme yaklaşınca soğuk birikimi ve don riski burada izlenecek.`;
      tip = 'Budama ve kış bakımı zamanı';
    } else if (dormant) {
      short = 'Dinlenme dönemi';
      text = 'Tarla hasat sonrası / dinlenme döneminde. Uydu değerlerinin düşük olması beklenen bir durum.';
      tone = 'info';
    } else if (falling) {
      tone = 'watch';
      short = 'Bitki gelişimi geriliyor · sahaya bak';
      text = `${insight.headline}. Mevsime göre beklenmeyen bir düşüş var; su, besin ya da hastalık açısından sahada kontrol et.`;
      tip = 'Su, besin ve hastalık için sahada kontrol et';
    } else if (latestDate) {
      short = insight.headline || 'Gelişim normal';
      text = insight.summary || 'Uydu ölçümlerinde dikkat isteyen bir değişim yok.';
    } else {
      tone = 'info';
      short = 'Uydu ölçümü bekleniyor';
      text = 'İlk bulutsuz uydu geçişinden sonra bitki durumu burada özetlenecek.';
    }
    return { tone, short, text, facts, tip };
  }, [stageKey, stageLabel, insight, perennial, chillHours, required, latestDate]);

  return (
    <div className="tp-field-status-summary-grid tp-plant-summary is-tone-green">
      <button type="button" style={{ gridColumn: '1 / -1' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Leaf size={18} />
        <span>
          <TileArt name="bitki" /><small>Bitki</small>
          <TileText text={decision.short} />
        </span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
      {open ? (
        <Visual tone={decision.tone} label="Bitki kararı">
          <Chips items={[stageLabel, insight.confidenceLabel]} />
          {perennial && chillHours !== null && required ? (
            <Gauge label="Kış soğuğu" value={`${Math.round(chillHours)} / ${Math.round(required)} saat`} percent={(chillHours / required) * 100} />
          ) : null}
          <Tiles items={[
            perennial && chillHours !== null && !required && { label: 'Bu kış biriken soğuk', value: `${Math.round(chillHours)} saat`, big: true },
            insight.monitoringScore !== null && { label: 'Bitki gidişatı', value: `${insight.monitoringScore}/100`, sub: insight.monitoringLabel, big: true },
            !!latestDate && { label: 'Son uydu ölçümü', value: shortDate(latestDate) ?? '—' },
            !!insight.topChanges?.[0] && { label: 'Öne çıkan değişim', value: insight.topChanges[0], tone: decision.tone === 'watch' ? 'watch' as const : undefined },
          ]} />
          <Tips items={[decision.tip]} />
          <More title="Ayrıntılar">
            <p>{decision.text}</p>
            <Facts items={decision.facts} />
            <button type="button" className="tp-v-btn" onClick={onOpenDetail}>Bitki ayrıntıları</button>
          </More>
        </Visual>
      ) : null}
    </div>
  );
}
