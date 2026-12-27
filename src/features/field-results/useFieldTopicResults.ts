import { useEffect, useState } from 'react';
import { annualTopics, type AnnualTopic } from './annualResults';
import { topicResults, type TopicKey } from './fieldResults';
import { hasFieldResults, loadFieldFacts, watchFieldFacts } from './fieldResults.service';

type Results = { loading: boolean; lines: Partial<Record<TopicKey, string>>; annual: AnnualTopic[] };

const EMPTY: Results = { loading: false, lines: {}, annual: [] };
const dayName = (iso: string) => {
  const diff = Math.round((new Date(`${iso}T12:00:00`).getTime() - new Date().setHours(12, 0, 0, 0)) / 86_400_000);
  return diff === 0 ? 'Bugün' : diff === 1 ? 'Yarın' : new Intl.DateTimeFormat('tr-TR', { weekday: 'long' }).format(new Date(`${iso}T12:00:00`));
};

/** Başlıklar açılmadan sonuçlarını getirir. */
export function useFieldTopicResults(field: any, enabled: boolean): Results {
  const fieldId = String(field?.id ?? '');
  const crop = String(field?.crop ?? '');
  const active = enabled && Boolean(fieldId) && !field?.demo && hasFieldResults(crop);
  const [state, setState] = useState<Results>(EMPTY);
  const [round, setRound] = useState(0);
  const latitude = Number(field?.parcelCentroidLat ?? field?.latitude);
  const longitude = Number(field?.parcelCentroidLng ?? field?.longitude);

  const city = field?.city ? String(field.city) : null;
  const irrigation = field?.irrigationStatus ?? null;

  useEffect(() => (active ? watchFieldFacts(fieldId, () => setRound((n) => n + 1)) : undefined), [active, fieldId]);
  useEffect(() => {
    if (!active) { setState(EMPTY); return; }
    let live = true;
    setState((prev) => ({ ...prev, loading: true }));
    void loadFieldFacts({
      fieldId, crop, latitude: Number.isFinite(latitude) ? latitude : null, longitude: Number.isFinite(longitude) ? longitude : null,
      city, irrigation,
    }).then((facts) => { if (live) setState(!facts ? EMPTY : facts.annual ? { ...EMPTY, annual: annualTopics(facts.annual, new Date(), dayName) } : { ...EMPTY, lines: topicResults(facts) }); });
    return () => { live = false; };
  }, [active, fieldId, crop, latitude, longitude, city, irrigation, round]);
  return state;
}
