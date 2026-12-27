import { useEffect, useState } from 'react';
import { topicResults, type TopicKey } from './fieldResults';
import { hasFieldResults, loadFieldFacts, watchFieldFacts } from './fieldResults.service';

type Results = { loading: boolean; lines: Partial<Record<TopicKey, string>> };

/** Başlıklar açılmadan sonuçlarını getirir. */
export function useFieldTopicResults(field: any, enabled: boolean): Results {
  const fieldId = String(field?.id ?? '');
  const crop = String(field?.crop ?? '');
  const active = enabled && Boolean(fieldId) && !field?.demo && hasFieldResults(crop);
  const [state, setState] = useState<Results>({ loading: false, lines: {} });
  const [round, setRound] = useState(0);
  const latitude = Number(field?.parcelCentroidLat ?? field?.latitude);
  const longitude = Number(field?.parcelCentroidLng ?? field?.longitude);

  useEffect(() => (active ? watchFieldFacts(fieldId, () => setRound((n) => n + 1)) : undefined), [active, fieldId]);
  useEffect(() => {
    if (!active) { setState({ loading: false, lines: {} }); return; }
    let live = true;
    setState((prev) => ({ ...prev, loading: true }));
    void loadFieldFacts({
      fieldId, crop, latitude: Number.isFinite(latitude) ? latitude : null, longitude: Number.isFinite(longitude) ? longitude : null,
    }).then((facts) => { if (live) setState({ loading: false, lines: facts ? topicResults(facts) : {} }); });
    return () => { live = false; };
  }, [active, fieldId, crop, latitude, longitude, round]);
  return state;
}
