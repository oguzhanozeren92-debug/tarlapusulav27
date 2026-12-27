import { useEffect, useMemo, useState } from 'react';
import { Navigation, RefreshCw } from 'lucide-react';
import { More, Tips, Visual } from '../../components/visual/VisualKit';
import { loadZones, zoneSignature, type FieldZones } from './fieldZones.service';
import './FieldZonesPanel.css';

const TILE = 256;
const TILES = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';
const NAMES = { 1: 'Zayıf', 2: 'Orta', 3: 'Güçlü' } as const;
const RGB = { 1: [214, 64, 48], 2: [240, 190, 60], 3: [38, 150, 75] } as const;

/** Web Mercator pikseli (z=0 için 256 px dünya). */
const project = (lon: number, lat: number, zoom: number) => {
  const n = 2 ** zoom * TILE;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n] as const;
};

function ZoneMap({ zones }: { zones: FieldZones }) {
  const view = useMemo(() => {
    const ring = zones.outline.flat();
    const span = (zoom: number) => {
      const p = ring.map(([lo, la]) => project(lo, la, zoom));
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    let zoom = 18;
    while (zoom > 12 && Math.max(span(zoom).x1 - span(zoom).x0, span(zoom).y1 - span(zoom).y0) > 900) zoom--;
    const s = span(zoom);
    const pad = Math.max(s.x1 - s.x0, s.y1 - s.y0) * 0.07 + 6;
    const x = s.x0 - pad, y = s.y0 - pad, w = s.x1 - s.x0 + pad * 2, h = s.y1 - s.y0 + pad * 2;
    const tiles: Array<{ key: string; url: string; x: number; y: number }> = [];
    for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + w) / TILE); tx++) for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + h) / TILE); ty++) {
      tiles.push({ key: `${tx}-${ty}`, url: `${TILES}/${zoom}/${ty}/${tx}`, x: tx * TILE - x, y: ty * TILE - y });
    }
    const at = (lon: number, lat: number) => { const q = project(lon, lat, zoom); return [q[0] - x, q[1] - y] as const; };
    return { w, h, tiles, at };
  }, [zones.outline]);

  // Bölge ızgarası tek küçük resim olarak çizilir; köşeleri UTM olduğu için hafif döndürülerek oturtulur.
  const overlay = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = zones.width; canvas.height = zones.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(zones.width, zones.height);
    [...zones.cells].forEach((c, i) => {
      const rgb = RGB[Number(c) as 1 | 2 | 3];
      if (rgb) img.data.set([...rgb, 135], i * 4);
    });
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }, [zones]);
  const [a, b, , d] = zones.corners.map(([lo, la]) => view.at(lo, la));
  const matrix = `matrix(${(b[0] - a[0]) / zones.width} ${(b[1] - a[1]) / zones.width} ${(d[0] - a[0]) / zones.height} ${(d[1] - a[1]) / zones.height} ${a[0]} ${a[1]})`;
  const r = view.w / 32;

  return (
    <svg className="tp-zones-map" viewBox={`0 0 ${view.w} ${view.h}`} role="img" aria-label="Tarlanın güçlü ve zayıf bölgeleri haritası">
      {view.tiles.map((t) => <image key={t.key} href={t.url} x={t.x} y={t.y} width={TILE + 0.5} height={TILE + 0.5} />)}
      <image href={overlay} width={zones.width} height={zones.height} transform={matrix} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }} />
      {zones.outline.map((ring, i) => <polygon key={i} points={ring.map(([lo, la]) => view.at(lo, la).join(',')).join(' ')} fill="none" stroke="#fff" strokeWidth={view.w / 200} />)}
      {zones.points.map((p) => {
        const [x, y] = view.at(p.lon, p.lat);
        return (
          <g key={p.n}>
            <circle cx={x} cy={y} r={r} fill="#fff" stroke={`rgb(${RGB[p.zone].join(',')})`} strokeWidth={r / 4} />
            <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={r * 1.15} fontWeight="800" fill="#17231b">{p.n}</text>
          </g>
        );
      })}
    </svg>
  );
}

const EMPTY: Partial<Record<FieldZones['status'], string>> = {
  uniform: 'Bu tarlada her yıl aynı kalan güçlü ya da zayıf bir yer görünmüyor. Toprak numunesini tarlanın tamamından zikzak yürüyerek alabilirsin.',
  too_small: 'Uydu görüntüsünün bir karesi 10 × 10 metre. Tarla 4 dekardan küçük olduğu için bölgelere ayrılamıyor.',
  no_images: 'Bu tarla için yeterli bulutsuz görüntü bulunamadı. Bir hafta sonra yeniden denenecek.',
  no_boundary: 'Bölge haritası için tarla sınırının haritada çizilmiş olması gerekiyor.',
};

export default function FieldZonesPanel({ field, onReady }: { field: any; onReady?: (zones: FieldZones) => void }) {
  const fieldId = String(field?.id ?? '');
  const sig = zoneSignature(field);
  const [zones, setZones] = useState<FieldZones | null>(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    setError(''); setZones(null);
    loadZones(fieldId, sig)
      .then((z) => { if (live) { setZones(z); onReady?.(z); } })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : 'Bölge haritası hazırlanamadı.'); });
    return () => { live = false; };
    // onReady yalnız haber verir; değişmesi yeniden yükleme sebebi değildir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldId, sig, round]);

  if (error) return (
    <Visual label="Tarla bölgeleri">
      <p className="tp-zones-note">{error}</p>
      <button type="button" className="tp-zones-retry" onClick={() => setRound((n) => n + 1)}><RefreshCw size={17} aria-hidden="true" />Tekrar dene</button>
    </Visual>
  );
  if (!zones) return <p className="tp-zones-note" role="status">Son 6 yılın uydu görüntüleri karşılaştırılıyor. İlk açılış 10 saniye kadar sürebilir…</p>;
  if (zones.status !== 'ready') return <Visual label="Tarla bölgeleri"><p className="tp-zones-note">{EMPTY[zones.status]}</p></Visual>;

  const areas = { 3: zones.areas.strong, 2: zones.areas.mid, 1: zones.areas.weak };
  return (
    <Visual label="Tarla bölgeleri">
      <figure className="tp-zones-figure"><ZoneMap zones={zones} /><figcaption>Fotoğraf: Esri, Maxar</figcaption></figure>
      <ul className="tp-zones-legend">
        {([3, 2, 1] as const).map((z) => <li key={z} data-zone={z}><i /><span>{NAMES[z]}</span><b>{Math.round(areas[z]).toLocaleString('tr-TR')} da</b></li>)}
      </ul>
      <Tips items={[
        'Önce kırmızı yere git: toprak, sulama ve bitki sıklığına bak',
        'Toprak analizi için her renkten ayrı numune al, birbirine karıştırma',
      ]} />
      <h4 className="tp-zones-title">Numune alacağın yerler</h4>
      <div className="tp-zones-points">
        {([1, 2, 3] as const).map((z) => zones.points.filter((p) => p.zone === z).map((p) => (
          <a key={p.n} data-zone={z} href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=walking`} target="_blank" rel="noreferrer" aria-label={`${p.n} numaralı ${NAMES[z].toLocaleLowerCase('tr-TR')} noktaya yol tarifi`}>
            <b>{p.n}</b><span>{NAMES[z]}</span><Navigation size={15} aria-hidden="true" />
          </a>
        )))}
      </div>
      <More title="Neye göre?">
        <p>{zones.years[0]}–{zones.years.at(-1)} arasında her yılın en bulutsuz Sentinel-2 görüntüsü karşılaştırıldı. Renkler tarlanın kendi ortalamasına göredir; kırmızı “kötü” değil, tarlanın geri kalanından zayıf demektir. Ağaçsız yer, yol ve teras da kırmızı çıkabilir, kenarlarda komşu ağaçlar karışabilir.</p>
      </More>
    </Visual>
  );
}
