// PusulaPDF iklim bölümü: ay ay grafik + biriken yağış grafiği + 1991'den beri rekorlar.
import type { jsPDF } from 'jspdf';
import type { FieldClimate } from '../../../services/fieldCropSuitability.service';
import { MONTHS, deg, monthSentence, rainBuildUp, rankSentence, shortMonth, yearSoFar } from '../../climate-normals/climateCompare';

type RGB = [number, number, number];
type Weight = 'normal' | 'semibold' | 'bold';
type Accent = { main: RGB; dark: RGB; soft: RGB };
/** Çizim için gereken yardımcılar (Pdf sınıfı bunları sağlar). */
export type ClimatePdf = {
  y: number; doc: jsPDF;
  ensure(h: number): void;
  section(title: string, subtitle?: string, keepWith?: number, accent?: Accent): void;
  box(x: number, y: number, w: number, h: number, fill?: RGB | null, stroke?: RGB | null, r?: number): void;
  text(v: string, x: number, y: number, size?: number, weight?: Weight, color?: RGB, align?: 'left' | 'right' | 'center'): void;
  para(v: string, x: number, y: number, w: number, size?: number, weight?: Weight, color?: RGB, lineFactor?: number, maxLines?: number): number;
};

const INK: RGB = [17, 17, 17]; const BODY: RGB = [51, 51, 51]; const MUTED: RGB = [112, 112, 112]; const GRID: RGB = [222, 228, 234];
const RAIN_N: RGB = [169, 205, 240]; const RAIN: RGB = [21, 101, 192];
const TEMP_N: RGB = [240, 178, 122]; const TEMP: RGB = [204, 84, 0];
const SHORTFALL: RGB = [253, 232, 214];

/** Eksen üst sınırı: 4 eşit, yuvarlak aralık. */
function niceTop(max: number) {
  for (const step of [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500]) if (step * 4 >= max) return step * 4;
  return Math.ceil(max / 400) * 400;
}

function legend(pdf: ClimatePdf, x: number, y: number, items: Array<[string, RGB, 'bar' | 'line']>) {
  let cx = x;
  for (const [label, color, kind] of items) {
    if (kind === 'bar') { pdf.doc.setFillColor(...color); pdf.doc.roundedRect(cx, y + 0.3, 3, 2.4, 0.5, 0.5, 'F'); }
    else { pdf.doc.setDrawColor(...color); pdf.doc.setLineWidth(0.9); pdf.doc.line(cx, y + 1.5, cx + 4, y + 1.5); }
    cx += kind === 'bar' ? 4.2 : 5.2;
    pdf.text(label, cx, y, 7.4, 'semibold', BODY);
    cx += pdf.doc.getTextWidth(label) + 5;
  }
}

function line(pdf: ClimatePdf, pts: Array<[number, number] | null>, color: RGB, width: number, dots: boolean) {
  const d = pdf.doc;
  d.setDrawColor(...color); d.setLineWidth(width); d.setLineCap('round');
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]; const b = pts[i]; if (a && b) d.line(a[0], a[1], b[0], b[1]); }
  if (dots) { d.setFillColor(...color); for (const p of pts) if (p) d.circle(p[0], p[1], 0.9, 'F'); }
  d.setLineCap('butt');
}

function monthlyChart(pdf: ClimatePdf, x: number, y: number, w: number, h: number, c: FieldClimate) {
  const { longTerm: long, recent } = c;
  const d = pdf.doc;
  pdf.box(x, y, w, h, [255, 255, 255], GRID, 2.2);
  pdf.text('Ay ay yağış ve sıcaklık', x + 4, y + 3, 9.4, 'bold', INK);
  legend(pdf, x + 4, y + 8.6, [['Yağış normali', RAIN_N, 'bar'], ['Son 12 ay yağışı', RAIN, 'bar'], ['Sıcaklık normali', TEMP_N, 'line'], ['Son 12 ay sıcaklığı', TEMP, 'line']]);
  const L = x + 12; const R = x + w - 12; const T = y + 18; const B = y + h - 7;
  const items = recent.length === 12
    ? recent.map((m) => ({ label: shortMonth(m.month), i: Number(m.month.slice(5)) - 1, m }))
    : MONTHS.map((_, i) => ({ label: shortMonth(`0000-${String(i + 1).padStart(2, '0')}`), i, m: recent.find((r) => Number(r.month.slice(5)) - 1 === i) }));
  const top = niceTop(Math.max(...long.monthlyRainMm, ...recent.map((m) => m.rainMm), 20));
  const temps = [...long.monthlyC, ...recent.map((m) => m.meanC).filter((v): v is number => v !== null)];
  const lo = Math.min(0, Math.floor(Math.min(...temps) / 10) * 10);
  const hi = lo + Math.ceil((Math.max(...temps) - lo) / 20) * 20;
  d.setLineWidth(0.2);
  for (let k = 0; k <= 4; k++) {
    const gy = B - ((B - T) * k) / 4;
    d.setDrawColor(...GRID); d.line(L, gy, R, gy);
    pdf.text(String((top * k) / 4), L - 1.8, gy - 1.3, 6.8, 'normal', MUTED, 'right');
    pdf.text(`${lo + ((hi - lo) * k) / 4}°`, R + 1.8, gy - 1.3, 6.8, 'normal', TEMP);
  }
  pdf.text('mm', L - 1.8, T - 4.6, 6.8, 'semibold', MUTED, 'right');
  const slot = (R - L) / 12; const bw = slot * 0.32;
  const ry = (v: number) => ((B - T) * v) / top;
  const ty = (v: number) => B - ((B - T) * (v - lo)) / (hi - lo);
  items.forEach(({ label, i, m }, k) => {
    const cx = L + slot * (k + 0.5);
    const n = ry(long.monthlyRainMm[i]);
    d.setFillColor(...RAIN_N); if (n > 0.1) d.rect(cx - bw - 0.2, B - n, bw, n, 'F');
    const a = m ? ry(m.rainMm) : 0;
    d.setFillColor(...RAIN); if (a > 0.1) d.rect(cx + 0.2, B - a, bw, a, 'F');
    pdf.text(m && !m.complete ? `${label}*` : label, cx, B + 1.8, 7.2, 'semibold', BODY, 'center');
  });
  const at = (k: number, v: number | null | undefined): [number, number] | null => (v === null || v === undefined ? null : [L + slot * (k + 0.5), ty(v)]);
  line(pdf, items.map((it, k) => at(k, long.monthlyC[it.i])), TEMP_N, 0.7, false);
  line(pdf, items.map((it, k) => at(k, it.m?.meanC)), TEMP, 0.8, true);
}

function buildUpChart(pdf: ClimatePdf, x: number, y: number, w: number, h: number, b: NonNullable<ReturnType<typeof rainBuildUp>>) {
  const d = pdf.doc;
  const last = b.points.at(-1)!;
  const gap = last.actual - last.normal;
  pdf.box(x, y, w, h, [255, 255, 255], GRID, 2.2);
  pdf.text(`1 ${MONTHS[Number(b.from.slice(5)) - 1]} ${b.from.slice(0, 4)} tarihinden beri biriken yağış`, x + 4, y + 3, 9.4, 'bold', INK);
  legend(pdf, x + 4, y + 8.6, [['Uzun yıllar normali', RAIN_N, 'line'], ['Bu sezon', RAIN, 'line']]);
  const L = x + 12; const R = x + w - 42; const T = y + 18; const B = y + h - 7;
  const top = niceTop(Math.max(last.normal, last.actual, 20));
  for (let k = 0; k <= 4; k++) {
    const gy = B - ((B - T) * k) / 4;
    d.setDrawColor(...GRID); d.setLineWidth(0.2); d.line(L, gy, R, gy);
    pdf.text(String((top * k) / 4), L - 1.8, gy - 1.3, 6.8, 'normal', MUTED, 'right');
  }
  pdf.text('mm', L - 1.8, T - 4.6, 6.8, 'semibold', MUTED, 'right');
  const step = (R - L) / b.points.length;
  const at = (k: number, v: number): [number, number] => [L + step * k, B - ((B - T) * v) / top];
  const normal: Array<[number, number]> = [at(0, 0), ...b.points.map((p, k) => at(k + 1, p.normal))];
  const actual: Array<[number, number]> = [at(0, 0), ...b.points.map((p, k) => at(k + 1, p.actual))];
  // Eksik kalan yağış iki çizginin arasında boyanır.
  if (gap < 0) {
    d.setFillColor(...SHORTFALL);
    for (let k = 1; k < normal.length; k++) {
      const [a0, a1, n1, n0] = [actual[k - 1], actual[k], normal[k], normal[k - 1]];
      if (a0[1] < n0[1] || a1[1] < n1[1]) continue;
      d.triangle(a0[0], a0[1], a1[0], a1[1], n1[0], n1[1], 'F');
      d.triangle(a0[0], a0[1], n1[0], n1[1], n0[0], n0[1], 'F');
    }
  }
  line(pdf, normal, RAIN_N, 1.1, false);
  line(pdf, actual, RAIN, 1.1, false);
  d.setFillColor(...RAIN); actual.slice(1).forEach((p) => d.circle(p[0], p[1], 0.9, 'F'));
  b.points.forEach((p, k) => pdf.text(p.label, L + step * (k + 0.5), B + 1.8, 7.2, 'semibold', BODY, 'center'));
  // Sağda sonuç
  const sx = R + 7;
  pdf.text('Normali', sx, T, 7.4, 'semibold', MUTED); pdf.text(`${last.normal} mm`, sx, T + 3.8, 11, 'bold', MUTED);
  pdf.text('Yağan', sx, T + 11.5, 7.4, 'semibold', MUTED); pdf.text(`${last.actual} mm`, sx, T + 15.3, 11, 'bold', RAIN);
  if (Math.abs(gap) >= 5) pdf.text(`${Math.abs(gap)} mm ${gap < 0 ? 'eksik' : 'fazla'}`, sx, T + 23, 9.4, 'bold', gap < 0 ? [176, 70, 0] : [16, 122, 74]);
}

const longDate = (iso: string) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const dayMonth = (md: string) => `${Number(md.slice(3))} ${MONTHS[Number(md.slice(0, 2)) - 1]}`;

export function drawClimateSection(pdf: ClimatePdf, c: FieldClimate, x: number, w: number, accent: Accent) {
  const { longTerm: long, recent } = c;
  const total = yearSoFar(recent, long);
  pdf.section('Bu yıl ve uzun yıllar', `${long.period} ortalamasıyla karşılaştırma · NASA POWER, bölge ölçeğinde. İstasyon ölçümünden farklı olabilir.`, 92, accent);

  const lastDone = [...recent].reverse().find((m) => m.complete);
  const lines = [
    total && `Son ${total.months} ayda ${total.mm.toLocaleString('tr-TR')} mm yağış düştü; bu ayların normali ${total.normal.toLocaleString('tr-TR')} mm: ${total.text}.`,
    lastDone && [monthSentence(lastDone, long), rankSentence(lastDone, long)].filter(Boolean).join(' '),
  ].filter(Boolean) as string[];
  lines.forEach((t, i) => { pdf.y += pdf.para(t, x, pdf.y, w, 9.6, i === 0 ? 'semibold' : 'normal', i === 0 ? INK : BODY) + 1; });
  pdf.y += 2;

  pdf.ensure(64);
  monthlyChart(pdf, x, pdf.y, w, 62, c);
  pdf.y += 63.5;
  if (recent.some((m) => !m.complete)) { pdf.text('* Ay henüz bitmedi.', x, pdf.y, 7, 'normal', MUTED); pdf.y += 4; }
  pdf.y += 1.5;

  const build = rainBuildUp(recent, long);
  if (build) { pdf.ensure(56); buildUpChart(pdf, x, pdf.y, w, 54, build); pdf.y += 57; }

  const facts: Array<[string, string]> = [];
  if (long.coldest) facts.push(['En soğuk gün', `${deg(long.coldest.value)} · ${longDate(long.coldest.date)}`]);
  if (long.hottest) facts.push(['En sıcak gün', `${deg(long.hottest.value)} · ${longDate(long.hottest.date)}`]);
  if (long.wettestYear) facts.push(['En yağışlı yıl', `${long.wettestYear.year} · ${long.wettestYear.mm} mm`]);
  if (long.driestYear) facts.push(['En kurak yıl', `${long.driestYear.year} · ${long.driestYear.mm} mm`]);
  if (long.lastFrost) facts.push(['İlkbaharda son don', `genelde ${dayMonth(long.lastFrost.median)}, en geç ${dayMonth(long.lastFrost.latest)}`]);
  if (long.firstFrost) facts.push(['Sonbaharda ilk don', `genelde ${dayMonth(long.firstFrost.median)}, en erken ${dayMonth(long.firstFrost.earliest)}`]);
  if (facts.length) {
    const rows = Math.ceil(facts.length / 2); const h = rows * 9.5 + 9;
    pdf.ensure(h + 3);
    pdf.box(x, pdf.y, w, h, accent.soft, null, 2.2);
    pdf.text(`${long.recordPeriod} arası`, x + 4, pdf.y + 2.6, 8.4, 'bold', accent.dark);
    facts.forEach(([k, v], i) => {
      const fx = x + 4 + (i % 2) * (w / 2); const fy = pdf.y + 8 + Math.floor(i / 2) * 9.5;
      pdf.text(k, fx, fy, 7.2, 'semibold', MUTED); pdf.text(v, fx, fy + 3.4, 9, 'bold', INK);
    });
    pdf.y += h + 5;
  }
}
