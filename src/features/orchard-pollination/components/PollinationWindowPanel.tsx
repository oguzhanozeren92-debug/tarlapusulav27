import type { Field } from '../../../types';
import { useOrchardTreeContext } from '../../orchard/hooks/useOrchardTreeContext';
import { formatPollinationHour, resolvePollinationMode } from '../services/pollinationWindow.service';
import { usePollinationWindow } from '../hooks/usePollinationWindow';
import { More, Strip, Tiles, Tips, Visual, VisualHead, weekday } from '../../../components/visual/VisualKit';

type Props = { field: Field };

function simpleStatus(status: 'good' | 'watch' | 'poor') {
  if (status === 'good') return 'Hava uygun';
  if (status === 'watch') return 'Hava sınırlı';
  return 'Hava uygun değil';
}

export default function PollinationWindowPanel({ field }: Props) {
  const mode = resolvePollinationMode(field.crop);
  const orchard = useOrchardTreeContext(field.id, field.crop, mode !== 'unsupported' && !field.demo);
  const floweringCount = orchard.snapshot.floweringTreeCount;
  const pollination = usePollinationWindow(field, floweringCount);
  const snapshot = pollination.snapshot;

  if (field.demo || mode === 'unsupported' || (field.cropCycle ?? 'annual') !== 'perennial') return null;

  const today = snapshot?.today ?? null;
  const hasFloweringRecord = floweringCount > 0;
  const bestWindow = snapshot?.windows
    .filter((window) => window.to >= Date.now())
    .sort((a, b) => b.averageScore - a.averageScore)[0] ?? null;

  return (
    <Visual label="Çiçeklenme hava penceresi">
      <VisualHead kicker={hasFloweringRecord ? `${floweringCount} ağaçta çiçek kaydı var` : 'Çiçek kaydı yok'} title="Çiçeklenmede hava uygun mu?"
        onRefresh={() => void pollination.refresh()} busy={pollination.loading} />
      {!snapshot ? (
        <p>{pollination.error ?? 'Sıcaklık, yağış ve rüzgâr kontrol ediliyor…'}</p>
      ) : (
        <>
          <Tiles items={[
            { label: 'Bugün', value: today ? simpleStatus(today.bestStatus) : 'Veri yok', sub: today?.limitingFactor || 'belirgin hava engeli yok', big: true },
            hasFloweringRecord && bestWindow !== null && {
              label: 'En yakın elverişli saat', value: `${formatPollinationHour(bestWindow.from, snapshot.timezone)}–${formatPollinationHour(bestWindow.to, snapshot.timezone)}`,
            },
          ]} />
          <Strip title="5 günlük hava · koyu: uygun" items={snapshot.days.slice(0, 5).map((day) => ({
            key: day.date, top: weekday(day.date), value: day.bestStatus === 'good' ? 'Uygun' : day.bestStatus === 'watch' ? 'Sınırlı' : 'Değil',
            sub: day.bestWindow ? `${formatPollinationHour(day.bestWindow.from, snapshot.timezone)}–${formatPollinationHour(day.bestWindow.to, snapshot.timezone)}` : null,
            tone: day.bestStatus === 'good' ? 'ok' as const : day.bestStatus === 'watch' ? 'watch' as const : 'bad' as const,
          }))} />
          <Tips items={[hasFloweringRecord ? 'Bu kart yalnız havayı gösterir, döllenmeyi değil' : 'Çiçek açınca saha gözlemi kaydet; hava ona göre yorumlanır']} />
          <More title="Neye göre?">
            {snapshot.evidence.map((item) => <p key={item}>{item}</p>)}
            {snapshot.warnings.map((item) => <p key={item}>{item}</p>)}
          </More>
        </>
      )}
    </Visual>
  );
}
