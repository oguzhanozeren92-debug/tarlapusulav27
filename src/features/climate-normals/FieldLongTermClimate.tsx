import { useEffect, useState } from 'react';
import { fetchFieldClimate, type FieldClimate } from '../../services/fieldCropSuitability.service';
import LongTermClimateCard from './LongTermClimateCard';

/** Hava ve Ürün ekranları için: veri gelmezse yer kaplamaz, diğer kartları etkilemez. */
export default function FieldLongTermClimate({ fieldId, latitude, longitude }: { fieldId: string; latitude: number; longitude: number }) {
  const [loaded, setLoaded] = useState<{ id: string; climate: FieldClimate | null } | null>(null);
  useEffect(() => {
    let alive = true;
    fetchFieldClimate(fieldId, latitude, longitude)
      .then((climate) => { if (alive) setLoaded({ id: fieldId, climate }); })
      .catch(() => { if (alive) setLoaded({ id: fieldId, climate: null }); });
    return () => { alive = false; };
  }, [fieldId, latitude, longitude]);
  return loaded?.id === fieldId && loaded.climate ? <LongTermClimateCard climate={loaded.climate.longTerm} recent={loaded.climate.recent} /> : null;
}
