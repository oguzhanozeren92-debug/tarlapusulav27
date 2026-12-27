import { More, Tiles, Tips, Visual } from '../../components/visual/VisualKit';
import type { AnnualTopic } from './annualResults';

/** Tek yıllık ürün başlığının açılan ayrıntısı. */
export default function AnnualTopicPanel({ topic }: { topic: AnnualTopic }) {
  return (
    <Visual label={topic.title}>
      <Tiles items={topic.tiles.map((tile, i) => ({ ...tile, big: i === 0 }))} />
      {topic.tips.length ? <Tips items={topic.tips} /> : null}
      <More title="Neye göre?"><p>{topic.source}</p></More>
    </Visual>
  );
}
