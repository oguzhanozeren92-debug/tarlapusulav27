import { TileArt } from '../../../components/visual/TileArt';
import { TileText } from '../../../components/visual/TileText';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Fingerprint, Flame, Satellite, Thermometer } from 'lucide-react';
import type { Field } from '../../../types';
import {
  fetchAlphaEarth, fetchLandsatLayers, fetchNearbyFires, fetchSatellitePasses,
  type AlphaEarthResult, type LandsatLayers, type NearbyFire, type PassPoint,
} from '../services/spaceLayers.service';
import { Gauge, More, Tiles } from '../../../components/visual/VisualKit';
import './FieldSpaceCard.css';

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(`${iso.slice(0, 10)}T00:00:00`));
const timeLabel = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const dec = (v: number | null | undefined, d = 1) =>
  v === null || v === undefined ? '—' : v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

const CHANGE_TEXT = {
  same: 'kullanım benzer',
  partial: 'kısmen değişmiş',
  changed: 'belirgin değişmiş',
} as const;

function PassChart({ passes }: { passes: PassPoint[] }) {
  if (passes.length < 2) return null;
  const w = 300; const h = 70; const pad = 6;
  const t0 = Date.parse(passes[0].date); const t1 = Date.parse(passes[passes.length - 1].date);
  const span = Math.max(1, t1 - t0);
  const x = (d: string) => pad + ((Date.parse(d) - t0) / span) * (w - pad * 2);
  const y = (v: number) => h - pad - Math.max(0, Math.min(1, v)) * (h - pad * 2);
  return (
    <svg className="tp-space-chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Uydu geçişlerinde NDVI">
      {passes.map((p) => (
        <circle key={`${p.sensor}-${p.date}`} cx={x(p.date)} cy={y(p.ndvi)} r={3.2}
          className={p.sensor === 'Landsat' ? 'is-landsat' : 'is-s2'} />
      ))}
    </svg>
  );
}

export default function FieldSpaceCard({ field, compact = false, autoLoad = false, onOpen }: {
  field: Field;
  compact?: boolean;
  autoLoad?: boolean;
  /** Özet kutucuğu: verilirse kutucuk açılmaz, "Uzay" sekmesine gider. */
  onOpen?: () => void;
}) {
  const f = field as any;
  const lat = f.parcelCentroidLat ?? f.parcel_centroid_lat ?? f.latitude ?? null;
  const lng = f.parcelCentroidLng ?? f.parcel_centroid_lng ?? f.longitude ?? null;
  const geometry = f.parcelGeometry ?? f.parcel_geometry ?? null;
  const hasGeometry = !!geometry && !field.demo;

  const [fires, setFires] = useState<NearbyFire[] | null>(null);
  const [fireError, setFireError] = useState('');
  const [landsat, setLandsat] = useState<LandsatLayers | null>(null);
  const [passes, setPasses] = useState<PassPoint[]>([]);
  const [aef, setAef] = useState<AlphaEarthResult | null>(null);
  const [aefError, setAefError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(!compact);

  useEffect(() => {
    setFires(null); setFireError(''); setLandsat(null); setPasses([]); setError(''); setAef(null); setAefError('');
    if (lat === null || lng === null || field.demo) return;
    let alive = true;
    fetchNearbyFires(lat, lng)
      .then((rows) => { if (alive) setFires(rows); })
      .catch(() => { if (alive) setFireError('Yangın verisi şu an okunamadı.'); });
    return () => { alive = false; };
  }, [field.id, lat, lng, field.demo]);

  const loadSatellite = async () => {
    if (!hasGeometry || loading) return;
    setLoading(true); setError('');
    // AlphaEarth ayrı yüklenir; hatası diğer katmanları engellemez.
    fetchAlphaEarth(field.id).then(setAef).catch(() => setAefError('Uydu parmak izi şu an alınamadı.'));
    try {
      const l = await fetchLandsatLayers(field.id);
      setLandsat(l);
      setPasses(await fetchSatellitePasses(geometry, l));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Uydu verisi alınamadı.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoLoad && hasGeometry && !landsat && !loading) void loadSatellite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoad, field.id, hasGeometry]);

  const passSummary = useMemo(() => {
    const s2 = passes.filter((p) => p.sensor === 'Sentinel-2').length;
    const ls = passes.filter((p) => p.sensor === 'Landsat').length;
    return { s2, ls, last: passes.at(-1) ?? null };
  }, [passes]);

  if (field.demo || (lat === null && !hasGeometry)) return null;
  const nearest = fires?.[0] ?? null;

  const tileText = fireError
    ? 'Uydu gözlemleri'
    : fires === null
      ? 'Yangın kontrol ediliyor…'
      : nearest
        ? `Yangın ${nearest.distanceKm < 1 ? 'çok yakında' : `${dec(nearest.distanceKm)} km ${nearest.direction}`}`
        : 'Yakında yangın yok · sıcaklık, parmak izi';
  const tile = compact ? (
    <div className="tp-field-status-summary-grid is-tone-violet">
      <button
        type="button"
        style={{ gridColumn: '1 / -1' }}
        aria-expanded={open}
        onClick={() => {
          if (onOpen) { onOpen(); return; }
          const next = !open;
          setOpen(next);
          if (next && !landsat) void loadSatellite();
        }}
      >
        <Satellite size={18} />
        <span><TileArt name="uzaydan" /><small>Uzaydan</small><TileText text={tileText} /></span>
        <ChevronRight className={open ? 'is-open' : ''} size={17} />
      </button>
    </div>
  ) : null;
  if (compact && !open) return tile;

  return (
    <>
    {tile}
    <section className={`tp-space-card${compact ? ' is-compact' : ''}`} aria-label="Uzaydan tarlan">
      {!compact && <div className="tp-space-head">
        <span aria-hidden="true"><Satellite size={20} /></span>
        <div>
          <small>UZAYDAN TARLAN</small>
          <strong>NASA ve Landsat uydu gözlemleri</strong>
        </div>
      </div>}

      <div className={`tp-space-block${nearest && nearest.distanceKm <= 5 ? ' is-alert' : ''}`}>
        <h4><Flame size={15} aria-hidden="true" /> Yakındaki yangınlar</h4>
        {fireError && <p>{fireError}</p>}
        {!fireError && fires === null && lat !== null && <p>Kontrol ediliyor…</p>}
        {!fireError && fires && !nearest && (
          <Tiles items={[{ label: '10 km çevre · son 3 gün', value: 'Yangın yok' }]} />
        )}
        {!fireError && nearest && (
          <>
            <Tiles items={[
              { label: 'En yakın ısı noktası', value: nearest.distanceKm < 1 ? 'Hemen yakında' : `${dec(nearest.distanceKm)} km ${nearest.direction}`, sub: timeLabel(nearest.acquiredAt), big: true },
              fires!.length > 1 && { label: '10 km içinde', value: `${fires!.length} tespit` },
            ]} />
            <small>Anız, arazi ya da sanayi kaynaklı olabilir. Yangın görürsen 112'yi ara.</small>
          </>
        )}
      </div>

      {!landsat && hasGeometry && (
        <button type="button" className="tp-space-load" onClick={() => void loadSatellite()} disabled={loading}>
          {loading ? 'Uydulardan alınıyor…' : 'Uydu katmanlarını getir'}
        </button>
      )}
      {error && <p className="tp-space-error">{error}</p>}

      {landsat && (
        <>
          <div className={`tp-space-block tp-space-thermal is-${landsat.thermal.status}`}>
            <h4><Thermometer size={15} aria-hidden="true" /> Yüzey sıcaklığı (Landsat)</h4>
            <strong>{landsat.thermal.headline}</strong>
            {landsat.latest && (
              <Tiles items={[
                { label: 'Tarlan', value: `${dec(landsat.latest.fieldTempC)} °C`, sub: dayLabel(landsat.latest.date), big: true },
                { label: 'Çevresi', value: `${dec(landsat.latest.surroundTempC)} °C` },
              ]} />
            )}
            <More title="Ne anlama geliyor?"><p>{landsat.thermal.summary}</p></More>
          </div>

          <div className="tp-space-block">
            <h4><Satellite size={15} aria-hidden="true" /> Uydu geçişleri (son 90 gün)</h4>
            {passes.length ? (
              <>
                <Tiles items={[
                  { label: 'Bulutsuz gözlem', value: `${passSummary.s2 + passSummary.ls}` },
                  passSummary.last !== null && { label: `Son · ${passSummary.last.sensor}`, value: `NDVI ${dec(passSummary.last.ndvi, 2)}`, sub: dayLabel(passSummary.last.date) },
                ]} />
                <PassChart passes={passes} />
                <div className="tp-space-legend"><i className="is-s2" /> Sentinel-2 <i className="is-landsat" /> Landsat</div>
              </>
            ) : <p>Son 90 günde bulutsuz gözlem bulunamadı.</p>}
          </div>

          <div className="tp-space-block">
            <h4><Fingerprint size={15} aria-hidden="true" /> Uydu parmak izi (AlphaEarth)</h4>
            {aefError && <p>{aefError}</p>}
            {!aefError && !aef && <p>Yıllık parmak izi hesaplanıyor…</p>}
            {aef && !aef.changes.length && <p>Bu tarla için yıllık karşılaştırma yapılamadı.</p>}
            {aef && aef.changes.map((c) => (
              <Gauge key={c.to} label={`${c.from} → ${c.to} · ${CHANGE_TEXT[c.level]}`} value={`%${Math.round(c.similarity * 100)}`} percent={c.similarity * 100}
                tone={c.level === 'changed' ? 'watch' : undefined} />
            ))}
            {aef?.cropGuess && (
              <p>Uydudan sana en çok benzeyen tarlalarda ekili ürün: <b>{aef.cropGuess.crop}</b></p>
            )}
            {aef && !aef.cropGuess && aef.changes.length > 0 && (
              <small>Benzer tarla karşılaştırması, daha çok tarla eklendikçe açılacak.</small>
            )}
            <small>Yüzde, tarlanın önceki yıla ne kadar benzediğini gösterir.</small>
          </div>

          <More title="Bu verilerin sınırları">
            {landsat.cautions.map((c) => <p key={c}>{c}</p>)}
            <p>Yıllık benzerlik düştüyse ürün ya da ekim düzeni değişmiş olabilir.</p>
            <p>Landsat NDVI'si atmosfer düzeltmesiz yansımadan hesaplanır; Sentinel-2 değerlerinden biraz düşük çıkabilir.</p>
          </More>
        </>
      )}

      <p className="tp-space-foot">
        Kaynaklar: NASA FIRMS (VIIRS), USGS/NASA Landsat 8-9 ve ESA Sentinel-2 · Copernicus Data Space.
        {aef && ' The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind (CC-BY 4.0).'}
      </p>
    </section>
    </>
  );
}
