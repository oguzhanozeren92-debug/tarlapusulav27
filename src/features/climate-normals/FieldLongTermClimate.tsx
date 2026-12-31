import { useEffect, useState } from 'react';
import { fetchLongTermClimate, type LongTermClimate } from '../../services/fieldCropSuitability.service';
import LongTermClimateCard from './LongTermClimateCard';

/** Hava ekranı için: veri gelmezse yer kaplamaz, tahminleri etkilemez. */
export default function FieldLongTermClimate({ fieldId, latitude, longitude }: { fieldId: string; latitude: number; longitude: number }) {
  const [loaded, setLoaded] = useState<{ id: string; climate: LongTermClimate | null } | null>(null);
  useEffect(() => {
    let alive = true;
    fetchLongTermClimate(fieldId, latitude, longitude)
      .then((climate) => { if (alive) setLoaded({ id: fieldId, climate }); })
      .catch(() => { if (alive) setLoaded({ id: fieldId, climate: null }); });
    return () => { alive = false; };
  }, [fieldId, latitude, longitude]);
  return loaded?.id === fieldId && loaded.climate ? <LongTermClimateCard climate={loaded.climate} /> : null;
}
