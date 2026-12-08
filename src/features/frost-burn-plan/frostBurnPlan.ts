// Don gecesi ısıtma/dumanlama planı
// Çiçeklenme–genç meyve döneminde radyasyon donunda bahçede küçük ateşlerle (saman balyası vb.)
// 1–1,5 °C kazanç sağlanabilir. Plan üç şeyi hesaplar:
//   1) Ne zaman: sıcaklığın +1 °C'ye indiği saatten, güneş doğup +1 °C'nin üstüne çıkana kadar.
//   2) Nereye: rüzgârın geldiği kenara sık, bahçe içine seyrek ızgara, soğuk hava biriken çukurlara ek.
//   3) İşe yarar mı: rüzgâr kuvvetliyse (karışık hava) ya da don çok şiddetliyse etkisi düşük.
// Kaynaklar: FAO "Frost protection: fundamentals, practice and economics" (2005) — ısıtıcılar ışınım ve
// terselme katmanındaki karışımla korur, rüzgârda etkisiz kalır; çok sayıda küçük ateş az sayıda büyük
// ateşten iyidir; kenar (border) ısıtması önemlidir. Saha uygulaması: Manisa/Demirci badem dumanlaması.

export type HourPoint = {
  time: string; // yerel saat ISO (Europe/Istanbul), ör. 2027-03-02T04:00
  tempC: number | null;
  windKmh: number | null;
  windFromDeg: number | null; // meteorolojik: rüzgârın GELDİĞİ yön
  cloudPct: number | null;
  isDay: boolean | null;
};

export type BurnPoint = { lon: number; lat: number; n: number; kind: 'edge' | 'interior' | 'pocket' };

export type BurnWindow = {
  startTime: string;
  endTime: string;
  minTempC: number;
  minTime: string;
  windKmh: number | null;
  windFromDeg: number | null;
  cloudPct: number | null;
  hours: number;
};

export type BurnPlanSettings = { edgeSpacingM: number; interiorSpacingM: number; startTempC: number; balesPerHourPerPoint: number };
export const DEFAULT_BURN_SETTINGS: BurnPlanSettings = { edgeSpacingM: 18, interiorSpacingM: 28, startTempC: 1, balesPerHourPerPoint: 0.7 };

const DIRS = ['kuzey', 'kuzeydoğu', 'doğu', 'güneydoğu', 'güney', 'güneybatı', 'batı', 'kuzeybatı'];
export const directionName = (deg: number | null) => (deg === null ? null : DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]);

/** Önümüzdeki gece için yakma penceresi; don yoksa null. */
export function findBurnWindow(hours: HourPoint[], criticalC: number, settings = DEFAULT_BURN_SETTINGS): BurnWindow | null {
  const valid = hours.filter((h) => h.tempC !== null);
  if (!valid.length) return null;
  let minIdx = -1;
  valid.forEach((h, i) => { if (minIdx < 0 || (h.tempC as number) < (valid[minIdx].tempC as number)) minIdx = i; });
  const min = valid[minIdx];
  if ((min.tempC as number) > criticalC + 1) return null; // kritik sıcaklığa 1 °C'den fazla yaklaşmıyor
  let s = minIdx;
  while (s > 0 && (valid[s - 1].tempC as number) <= settings.startTempC) s--;
  let e = minIdx;
  while (e < valid.length - 1 && ((valid[e + 1].tempC as number) <= settings.startTempC || valid[e + 1].isDay === false)) e++;
  if (e < valid.length - 1) e++; // ısınma saatine kadar sürdür
  const span = valid.slice(s, e + 1);
  const winds = span.map((h) => h.windKmh).filter((v): v is number => v !== null);
  // Rüzgâr yönü: vektör ortalaması (dairesel)
  let sx = 0; let sy = 0;
  span.forEach((h) => {
    if (h.windFromDeg === null) return;
    const r = (h.windFromDeg * Math.PI) / 180;
    const w = Math.max(1, h.windKmh ?? 1);
    sx += Math.sin(r) * w; sy += Math.cos(r) * w;
  });
  const dir = sx === 0 && sy === 0 ? null : ((Math.atan2(sx, sy) * 180) / Math.PI + 360) % 360;
  const clouds = span.map((h) => h.cloudPct).filter((v): v is number => v !== null);
  return {
    startTime: span[0].time,
    endTime: span[span.length - 1].time,
    minTempC: min.tempC as number,
    minTime: min.time,
    windKmh: winds.length ? Math.round((winds.reduce((a, b) => a + b, 0) / winds.length) * 10) / 10 : null,
    windFromDeg: dir === null ? null : Math.round(dir),
    cloudPct: clouds.length ? Math.round(clouds.reduce((a, b) => a + b, 0) / clouds.length) : null,
    hours: Math.max(1, span.length - 1),
  };
}

export function burnEffectiveness(w: BurnWindow, criticalC: number) {
  const notes: string[] = [];
  let level: 'good' | 'limited' | 'poor' = 'good';
  if ((w.windKmh ?? 0) >= 12) { level = 'poor'; notes.push('Rüzgâr kuvvetli; ateşin ısısı bahçede tutulamaz, etkisi çok düşük olur.'); }
  else if ((w.windKmh ?? 0) >= 8) { level = 'limited'; notes.push('Hafif rüzgâr var; ısı rüzgâr altına sürüklenir, rüzgâr kenarını sık tut.'); }
  if (w.minTempC <= criticalC - 3) { level = 'poor'; notes.push('Don çok şiddetli; ateşle sağlanan 1–1,5 °C kazanç yetmeyebilir.'); }
  else if (w.minTempC <= criticalC - 1.5 && level === 'good') { level = 'limited'; notes.push('Don şiddetli; kazanç sınırda kalabilir, nokta sayısını artır.'); }
  if ((w.cloudPct ?? 0) >= 70) notes.push('Gökyüzü bulutlu; ışınım donu zayıflar ama sıcaklık yine de düşüyorsa koruma sürmeli.');
  return { level, notes };
}

// ── Geometri (yerel metre düzlemi) ──
type XY = [number, number];
function projector(ring: Array<[number, number]>) {
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const lon0 = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const kx = 111_320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110_540;
  return {
    to: ([lon, lat]: [number, number]): XY => [(lon - lon0) * kx, (lat - lat0) * ky],
    from: ([x, y]: XY): [number, number] => [lon0 + x / kx, lat0 + y / ky],
  };
}
function inside([x, y]: XY, poly: XY[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function distToSeg([px, py]: XY, [ax, ay]: XY, [bx, by]: XY) {
  const dx = bx - ax; const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
const distToPoly = (p: XY, poly: XY[]) => Math.min(...poly.map((a, i) => distToSeg(p, a, poly[(i + 1) % poly.length])));

export function outerRing(geometry: any): Array<[number, number]> | null {
  const g = geometry?.type === 'Feature' ? geometry.geometry : geometry;
  if (!g) return null;
  const ring = g.type === 'Polygon' ? g.coordinates?.[0] : g.type === 'MultiPolygon'
    ? [...g.coordinates].sort((a: any, b: any) => (b?.[0]?.length ?? 0) - (a?.[0]?.length ?? 0))[0]?.[0] : null;
  if (!Array.isArray(ring) || ring.length < 4) return null;
  return ring.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]);
}

/** Yakma noktaları: rüzgâr kenarı + iç ızgara + soğuk cepler. */
export function planBurnPoints(input: {
  ring: Array<[number, number]>;
  windFromDeg: number | null;
  windKmh: number | null;
  pockets?: Array<{ lon: number; lat: number }>;
  settings?: BurnPlanSettings;
  maxPoints?: number;
}): BurnPoint[] {
  const st = input.settings ?? DEFAULT_BURN_SETTINGS;
  const pr = projector(input.ring);
  let poly = input.ring.map(pr.to);
  if (poly.length > 1 && poly[0][0] === poly[poly.length - 1][0] && poly[0][1] === poly[poly.length - 1][1]) poly = poly.slice(0, -1);
  // Saat yönü/tersi: dış normal yönünü belirlemek için alan işareti
  const area = poly.reduce((s, [x1, y1], i) => { const [x2, y2] = poly[(i + 1) % poly.length]; return s + (x1 * y2 - x2 * y1); }, 0) / 2;
  const ccw = area > 0;
  const calm = input.windFromDeg === null || (input.windKmh ?? 0) < 3;
  // Rüzgârın geldiği yön birim vektörü (x=doğu, y=kuzey)
  const wr = ((input.windFromDeg ?? 0) * Math.PI) / 180;
  const wv: XY = [Math.sin(wr), Math.cos(wr)];
  const out: Array<{ p: XY; kind: BurnPoint['kind'] }> = [];
  const near = (p: XY, d: number) => out.some((o) => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < d);
  const INSET = 6;

  // 1) Kenar noktaları
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]; const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) continue;
    const tx = (b[0] - a[0]) / len; const ty = (b[1] - a[1]) / len;
    const nOut: XY = ccw ? [ty, -tx] : [-ty, tx];
    const facing = nOut[0] * wv[0] + nOut[1] * wv[1];
    if (!calm && facing < 0.35) continue; // rüzgâra bakmayan kenar
    const spacing = calm ? st.edgeSpacingM * 1.4 : st.edgeSpacingM;
    for (let d = spacing / 2; d < len; d += spacing) {
      const p: XY = [a[0] + tx * d - nOut[0] * INSET, a[1] + ty * d - nOut[1] * INSET];
      if (inside(p, poly) && !near(p, spacing * 0.6)) out.push({ p, kind: 'edge' });
    }
  }
  // 2) İç ızgara (kenar noktalarına çok yakın olmayan)
  const xs = poly.map((p) => p[0]); const ys = poly.map((p) => p[1]);
  const g = st.interiorSpacingM;
  for (let y = Math.min(...ys) + g / 2; y < Math.max(...ys); y += g) {
    for (let x = Math.min(...xs) + g / 2; x < Math.max(...xs); x += g) {
      const p: XY = [x, y];
      if (!inside(p, poly) || distToPoly(p, poly) < 10 || near(p, g * 0.6)) continue;
      out.push({ p, kind: 'interior' });
    }
  }
  // 3) Soğuk cepler
  for (const c of input.pockets ?? []) {
    const p = pr.to([c.lon, c.lat]);
    if (inside(p, poly) && !near(p, 12)) out.push({ p, kind: 'pocket' });
  }
  const max = input.maxPoints ?? 600;
  const order = { edge: 0, pocket: 1, interior: 2 } as const;
  return out
    .sort((a, b) => order[a.kind] - order[b.kind])
    .slice(0, max)
    .map((o, i) => { const [lon, lat] = pr.from(o.p); return { lon, lat, n: i + 1, kind: o.kind }; });
}

export function estimateBales(points: number, hours: number, settings = DEFAULT_BURN_SETTINGS) {
  return Math.ceil(points * Math.max(1, hours) * settings.balesPerHourPerPoint);
}
