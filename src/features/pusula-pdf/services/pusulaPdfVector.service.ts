/**
 * PusulaPDF — vektör (gerçek metinli) çıktı.
 *
 * Eski sürüm tüm sayfayı tek bir PNG resmi olarak basıyordu: yazılar
 * bulanık, seçilemez, dosya ~1,5 MB ve 10 panel tek A4'e sıkışıktı.
 * Bu sürüm: gerçek yazı tipi (Inter), beyaz-siyah sade tema, tek vurgu,
 * çok sayfalı ferah düzen. Renk yalnız durum anlamı taşıyan küçük
 * noktalarda kullanılır.
 */
import { jsPDF } from 'jspdf';
import type { PusulaPdfSnapshot } from '../types';
import { buildPusulaPdfGuidance } from './pusulaPdfInsights.service';
import { buildPeriodBrief } from './pusulaPdfPeriodBrief';
import { drawClimateSection } from './pusulaPdfClimate';
import { fetchFieldClimate } from '../../../services/fieldCropSuitability.service';
import {
  pdfFmt as fmt, pdfValid as valid, pdfWd as wd, pdfNumTr as numTr,
  pdfIrrigationNeed, pdfYieldSummary, pdfPhotoDiagnosis, pdfLatestSoilValues,
  pdfSoilGridsProfile, pdfPeriodWeatherSummary, pdfEnglishFree,
} from './pusulaPdfRenderer.service';

// ── Görsel dil ───────────────────────────────────────────────────────────
const INK: RGB = [17, 17, 17];
const BODY: RGB = [51, 51, 51];
const MUTED: RGB = [112, 112, 112];
const LINE: RGB = [226, 226, 226];
const SOFT: RGB = [246, 246, 246];
const WHITE: RGB = [255, 255, 255];
// Bölüm renkleri: her konunun kendi rengi var, açık zemin + koyu değer.
const C = {
  green: { main: [16, 122, 74] as RGB, dark: [9, 78, 48] as RGB, soft: [232, 245, 237] as RGB },
  blue: { main: [21, 101, 192] as RGB, dark: [13, 66, 128] as RGB, soft: [231, 241, 252] as RGB },
  sky: { main: [0, 131, 176] as RGB, dark: [0, 88, 120] as RGB, soft: [226, 244, 250] as RGB },
  amber: { main: [196, 110, 0] as RGB, dark: [140, 76, 0] as RGB, soft: [253, 242, 225] as RGB },
  brown: { main: [133, 88, 52] as RGB, dark: [96, 61, 34] as RGB, soft: [244, 236, 228] as RGB },
  purple: { main: [106, 61, 170] as RGB, dark: [74, 40, 122] as RGB, soft: [240, 234, 250] as RGB },
  red: { main: [198, 40, 40] as RGB, dark: [140, 25, 25] as RGB, soft: [252, 232, 232] as RGB },
};
type Accent = typeof C.green;
const TONE_ACCENT: Record<string, Accent> = { danger: C.red, warning: C.amber, ok: C.green, info: C.blue };
const TONE: Record<string, RGB> = {
  danger: [198, 40, 40],
  warning: [204, 120, 0],
  ok: [46, 125, 50],
  info: [21, 101, 192],
};
type RGB = [number, number, number];

const PAGE_W = 210;
const PAGE_H = 297;
const M = 16; // kenar boşluğu
const CW = PAGE_W - M * 2; // içerik genişliği
const BOTTOM = PAGE_H - 18;

const FONT = 'Inter';
const FONT_FILES: Array<[string, 'normal' | 'bold' | 'semibold']> = [
  ['/fonts/pdf/Inter-400Regular.ttf', 'normal'],
  ['/fonts/pdf/Inter-600SemiBold.ttf', 'semibold'],
  ['/fonts/pdf/Inter-700Bold.ttf', 'bold'],
];

const BRAND_BODY = 'https://xwyfidtktauxivsosmex.supabase.co/storage/v1/object/public/pusula/compass-body.webp';
const BRAND_NEEDLE = 'https://xwyfidtktauxivsosmex.supabase.co/storage/v1/object/public/pusula/compass-needle-centered.webp';
const APP_WEB_URL = String(import.meta.env.VITE_PUBLIC_APP_URL || 'https://tarlapusulav27.vercel.app/').trim();
const ANDROID_URL = String(import.meta.env.VITE_ANDROID_DOWNLOAD_URL || APP_WEB_URL).trim();
const IOS_URL = String(import.meta.env.VITE_IOS_DOWNLOAD_URL || 'https://apps.apple.com/tr/app/tarlapusula/id6819761937?l=tr').trim();

// ── Kaynak yükleme ───────────────────────────────────────────────────────
const fontCache = new Map<string, string>();
async function loadFontBase64(path: string) {
  const cached = fontCache.get(path);
  if (cached) return cached;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw new Error(`Yazı tipi yüklenemedi: ${path}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const b64 = btoa(binary);
  fontCache.set(path, b64);
  return b64;
}

async function registerFonts(doc: jsPDF) {
  try {
    for (const [path, style] of FONT_FILES) {
      const name = path.split('/').pop() as string;
      doc.addFileToVFS(name, await loadFontBase64(path));
      doc.addFont(name, FONT, style);
    }
    return true;
  } catch (error) {
    console.warn('[PUSULAPDF] Inter yüklenemedi, yedek yazı tipi kullanılacak:', error);
    return false;
  }
}

/** Herhangi bir görseli (webp dahil) PNG/JPEG veri adresine çevirir. */
async function imageData(src: string | null | undefined, opts: { maxSide?: number; jpeg?: boolean; layers?: string[] } = {}) {
  const sources = (opts.layers ?? [src]).filter(Boolean) as string[];
  if (!sources.length) return null;
  try {
    const bitmaps = await Promise.all(sources.map(async (s) => {
      const res = await fetch(s);
      if (!res.ok) throw new Error(String(res.status));
      return createImageBitmap(await res.blob());
    }));
    const first = bitmaps[0];
    const scale = Math.min(1, (opts.maxSide ?? 1400) / Math.max(first.width, first.height));
    const w = Math.max(1, Math.round(first.width * scale));
    const h = Math.max(1, Math.round(first.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (opts.jpeg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    bitmaps.forEach((b) => { ctx.drawImage(b, 0, 0, w, h); b.close(); });
    return { data: canvas.toDataURL(opts.jpeg ? 'image/jpeg' : 'image/png', 0.86), w, h };
  } catch {
    return null;
  }
}

const qrUrl = (target: string) => `https://quickchart.io/qr?size=240&margin=1&ecLevel=M&text=${encodeURIComponent(target)}`;

// ── Çizim yardımcıları ──────────────────────────────────────────────────
class Pdf {
  y = M;
  doc: jsPDF;
  hasInter: boolean;
  private footerLabel: string;
  constructor(doc: jsPDF, hasInter: boolean, footerLabel: string) {
    this.doc = doc; this.hasInter = hasInter; this.footerLabel = footerLabel;
  }

  font(size: number, weight: 'normal' | 'semibold' | 'bold' = 'normal', color: RGB = BODY) {
    const d = this.doc;
    if (this.hasInter) d.setFont(FONT, weight);
    else d.setFont('helvetica', weight === 'normal' ? 'normal' : 'bold');
    d.setFontSize(size);
    d.setTextColor(...color);
  }

  /** Metni genişliğe göre böler, yazar ve kullandığı yüksekliği döndürür. */
  para(value: string, x: number, y: number, width: number, size = 9.5, weight: 'normal' | 'semibold' | 'bold' = 'normal',
    color: RGB = BODY, lineFactor = 1.42, maxLines = 99) {
    this.font(size, weight, color);
    let lines = this.doc.splitTextToSize(clean(value), width) as string[];
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s.,;:]+$/, '')}…`;
    }
    const lh = size * 0.3528 * lineFactor;
    lines.forEach((line, i) => this.doc.text(line, x, y + i * lh, { baseline: 'top' }));
    return lines.length * lh;
  }

  measure(value: string, width: number, size = 9.5, weight: 'normal' | 'semibold' | 'bold' = 'normal', lineFactor = 1.42) {
    this.font(size, weight);
    return (this.doc.splitTextToSize(clean(value), width) as string[]).length * size * 0.3528 * lineFactor;
  }

  text(value: string, x: number, y: number, size = 9.5, weight: 'normal' | 'semibold' | 'bold' = 'normal', color: RGB = BODY,
    align: 'left' | 'right' | 'center' = 'left') {
    this.font(size, weight, color);
    this.doc.text(clean(value), x, y, { baseline: 'top', align });
  }

  rule(y = this.y, color: RGB = LINE, x1 = M, x2 = PAGE_W - M) {
    this.doc.setDrawColor(...color);
    this.doc.setLineWidth(0.25);
    this.doc.line(x1, y, x2, y);
  }

  box(x: number, y: number, w: number, h: number, fill: RGB | null = null, stroke: RGB | null = LINE, r = 2.2) {
    const d = this.doc;
    d.setLineWidth(0.25);
    if (fill) d.setFillColor(...fill);
    if (stroke) d.setDrawColor(...stroke);
    d.roundedRect(x, y, w, h, r, r, fill && stroke ? 'FD' : fill ? 'F' : 'S');
  }

  dot(x: number, y: number, tone: string, r = 1.1) {
    this.doc.setFillColor(...(TONE[tone] ?? TONE.info));
    this.doc.circle(x, y, r, 'F');
  }

  ensure(height: number) {
    if (this.y + height > BOTTOM) this.newPage();
  }

  newPage() {
    this.doc.addPage();
    this.y = M + 4;
  }

  section(title: string, subtitle?: string, keepWith = 26, accent: Accent = C.green) {
    this.ensure(keepWith);
    this.y += 3;
    this.doc.setFillColor(...accent.main);
    this.doc.roundedRect(M, this.y - 0.2, 1.6, 6.2, 0.8, 0.8, 'F');
    this.text(title, M + 4.2, this.y, 13, 'bold', accent.dark);
    this.y += 6.6;
    if (subtitle) {
      this.y += this.para(subtitle, M + 4.2, this.y, CW - 4.2, 8.6, 'normal', MUTED) + 0.6;
    }
    this.rule(this.y + 0.8, accent.main);
    this.y += 5;
  }

  /** Renkli bilgi kutusu: açık zemin, renkli değer. */
  tile(x: number, y: number, w: number, h: number, accent: Accent, label: string, value: string, sub = '', valueSize = 14) {
    this.box(x, y, w, h, accent.soft, null, 2.2);
    this.doc.setFillColor(...accent.main);
    this.doc.rect(x, y + 2.2, 1.1, h - 4.4, 'F');
    this.text(label, x + 4, y + 3.2, 7.2, 'semibold', accent.dark);
    this.text(value, x + 4, y + 8, valueSize, 'bold', accent.main);
    if (sub) this.para(sub, x + 4, y + 8 + valueSize * 0.42 + 1.4, w - 7, 6.7, 'normal', MUTED, 1.2, 2);
  }

  footers() {
    const total = this.doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      this.doc.setPage(i);
      if (i > 1) { this.doc.setFillColor(...C.green.main); this.doc.rect(0, 0, PAGE_W, 2.2, 'F'); }
      this.rule(PAGE_H - 12.5, C.green.main);
      this.text(this.footerLabel, M, PAGE_H - 10.5, 7.4, 'normal', MUTED);
      this.text(`${i} / ${total}`, PAGE_W - M, PAGE_H - 10.5, 7.4, 'semibold', MUTED, 'right');
    }
  }
}

function clean(value: unknown) {
  return pdfEnglishFree(String(value ?? ''))
    .replace(/\s+/g, ' ')
    .replace(/[•●◎✉▣✓↑❄]/g, '')
    .trim();
}

const n1 = (v: number | null | undefined, d = 1) => (valid(v) ? numTr(v, d) : '—');

// ── Ana fonksiyon ───────────────────────────────────────────────────────
export async function generatePusulaPdfVector(snapshot: PusulaPdfSnapshot) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const hasInter = await registerFonts(doc);
  const pdf = new Pdf(doc, hasInter, `TarlaPusula · PusulaPDF · ${snapshot.field.name} · ${fmt(snapshot.period.start)} – ${fmt(snapshot.period.end)}`);

  // Veri
  const guidance = buildPusulaPdfGuidance(snapshot);
  const narrative = snapshot.aiNarrative;
  const sat = [...snapshot.satellite.points].sort((a, b) => a.date.localeCompare(b.date));
  const history: any[] = Array.isArray((snapshot.weather as any)?.history) ? (snapshot.weather as any).history : [];
  const allWeather = history.filter((r) => wd(r) && wd(r) <= snapshot.period.end).sort((a, b) => wd(a).localeCompare(wd(b)));
  const weather = allWeather.filter((r) => wd(r) >= snapshot.period.start);
  const climate = pdfPeriodWeatherSummary(weather, snapshot.period.start, snapshot.period.end);
  const brief = buildPeriodBrief({
    crop: snapshot.field.crop, start: snapshot.period.start, end: snapshot.period.end,
    weatherRows: allWeather, kcSnapshots: snapshot.irrigation?.kcSnapshots ?? [], layers: snapshot.layerArchive ?? [],
  });
  const measured = sat.filter((p) => ['ndvi', 'ndre', 'gndvi', 'savi'].some((k) => valid((p as any)[k])));
  const latestMeasured = measured.at(-1);
  const imagePoint = [...sat].reverse().find((p) => p.trueColorImage || p.ndviImage);
  const photos = [...(snapshot.fieldPhotos ?? [])].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  const latestPhoto = photos[0];
  const diagnosis = pdfPhotoDiagnosis(latestPhoto);
  const need = pdfIrrigationNeed(snapshot, guidance);
  const yieldInfo = pdfYieldSummary(snapshot);
  const soilRows = pdfLatestSoilValues(snapshot).filter((r) => r.value !== null);
  const soil = pdfSoilGridsProfile(snapshot);
  const location = [snapshot.field.village, snapshot.field.district, snapshot.field.city].filter(Boolean).join(', ') || '—';
  const ndviNote = latestMeasured && valid(latestMeasured.ndvi)
    ? (measured.length >= 2 && valid(measured[0].ndvi) && measured[0] !== latestMeasured
      ? ` Uydu bitki canlılığı (NDVI) ${fmt(measured[0].date, false)} tarihinde ${n1(measured[0].ndvi, 3)}, ${fmt(latestMeasured.date, false)} tarihinde ${n1(latestMeasured.ndvi, 3)}.`
      : ` Dönemde tek geçerli uydu ölçümü var: ${fmt(latestMeasured.date, false)} NDVI ${n1(latestMeasured.ndvi, 3)}.`)
    : ' Dönemde bulutsuz uydu ölçümü alınamadı.';

  // Görseller paralel yüklenir
  const [logo, hero, photoImg, qrAndroid, qrIos, longClimate] = await Promise.all([
    imageData(null, { layers: [BRAND_BODY, BRAND_NEEDLE], maxSide: 240 }),
    imageData(imagePoint?.trueColorImage ?? imagePoint?.ndviImage, { maxSide: 1200, jpeg: true }),
    imageData(latestPhoto?.signedUrl, { maxSide: 1000, jpeg: true }),
    imageData(qrUrl(ANDROID_URL), { maxSide: 240 }),
    imageData(qrUrl(IOS_URL), { maxSide: 240 }),
    loadClimate(snapshot),
  ]);

  // ── SAYFA 1: Başlık + özet + yapılacaklar + riskler ──────────────────
  // Yeşil başlık bandı
  doc.setFillColor(...C.green.dark);
  doc.rect(0, 0, PAGE_W, 30, 'F');
  doc.setFillColor(...C.green.main);
  doc.rect(0, 30, PAGE_W, 1.4, 'F');
  if (logo) {
    doc.setFillColor(...WHITE);
    doc.circle(M + 6, 15, 7, 'F');
    doc.addImage(logo.data, 'PNG', M + 0.5, 9.5, 11, 11);
  }
  pdf.text('TarlaPusula', M + (logo ? 16 : 0), 9.6, 15, 'bold', WHITE);
  pdf.text('Tarlanın aklı, yanında.', M + (logo ? 16 : 0), 17.2, 8, 'normal', [200, 230, 212]);
  pdf.text('Dönem Raporu', PAGE_W - M, 9.6, 15, 'bold', WHITE, 'right');
  pdf.text(`${fmt(snapshot.period.start)} – ${fmt(snapshot.period.end)}`, PAGE_W - M, 17.2, 8, 'normal', [200, 230, 212], 'right');
  pdf.y = 37;

  // Tarla bilgi şeridi
  const meta: Array<[string, string]> = [
    ['Tarla', snapshot.field.name || '—'],
    ['Ürün', snapshot.field.crop || '—'],
    ['Alan', snapshot.field.areaDecare == null ? '—' : `${numTr(snapshot.field.areaDecare, 2)} dekar`],
    ['Konum', location],
  ];
  const colW = [34, 30, 30, CW - 94];
  pdf.box(M, pdf.y - 3, CW, 16, C.green.soft, null, 2.2);
  let mx = M + 4;
  meta.forEach(([label, value], i) => {
    pdf.text(label.toLocaleUpperCase('tr-TR'), mx, pdf.y, 6.6, 'semibold', C.green.main);
    pdf.para(value, mx, pdf.y + 4, colW[i] - 5, 9.6, 'semibold', INK, 1.25, 2);
    mx += colW[i];
  });
  pdf.y += 19;

  // Uydu görüntüsü (varsa) + özet
  const summaryText = (narrative?.summary && narrative.summary.length > 40 && measured.length ? narrative.summary : brief.summary) + ndviNote;
  if (hero) {
    const imgW = 56, imgH = Math.min(48, imgW * (hero.h / hero.w));
    doc.addImage(hero.data, 'JPEG', PAGE_W - M - imgW, pdf.y, imgW, imgH, undefined, 'FAST');
    pdf.text(`Uydu görüntüsü · ${fmt(imagePoint?.date, false)}`, PAGE_W - M - imgW, pdf.y + imgH + 1.5, 6.8, 'normal', MUTED);
    pdf.text('Bu dönemin özeti', M, pdf.y, 15, 'bold', C.green.dark);
    const h = pdf.para(summaryText, M, pdf.y + 9, CW - imgW - 8, 10.2, 'normal', BODY, 1.5);
    pdf.y += Math.max(imgH + 6, h + 12);
  } else {
    pdf.text('Bu dönemin özeti', M, pdf.y, 15, 'bold', C.green.dark);
    pdf.y += 9;
    pdf.y += pdf.para(summaryText, M, pdf.y, CW, 10.2, 'normal', BODY, 1.5) + 5;
  }

  // Ana sayılar
  const tiles: Array<[string, string, string, Accent]> = [
    ['Toplam yağış', brief.totalRain === null ? '—' : `${n1(brief.totalRain)} mm`, `${brief.rainyDays} yağışlı gün`, C.blue],
    ['En düşük sıcaklık', brief.coldest ? `${n1(brief.coldest.value)} °C` : '—', brief.coldest ? fmt(brief.coldest.date, false) : '', C.sky],
    ['Don gecesi', String(brief.frostNights), '0 °C ve altı', brief.frostNights ? C.amber : C.green],
    brief.chill
      ? ['Kış soğuklaması', brief.chill.hours === null ? `${n1(brief.chill.portions)} CP` : `${Math.round(brief.chill.hours)} saat`, '0–7,2 °C birikimi', C.purple]
      : ['Bitki canlılığı', latestMeasured && valid(latestMeasured.ndvi) ? n1(latestMeasured.ndvi, 3) : '—', latestMeasured ? `NDVI · ${fmt(latestMeasured.date, false)}` : 'Uydu ölçümü yok', C.green],
  ];
  const tw = (CW - 3 * 3) / 4;
  tiles.forEach(([label, value, sub, accent], i) => {
    pdf.tile(M + i * (tw + 3), pdf.y, tw, 21, accent, label, value, sub);
  });
  pdf.y += 28;

  // Yapılacaklar
  pdf.section('Yapılacaklar', 'Bu dönemin verilerine ve ürünün resmî takvimine göre öncelik sırasıyla.', 26, C.green);
  const todo = [brief.headlineAction, ...brief.actions]
    .map((a) => clean(a))
    .filter((a, i, arr) => a && arr.findIndex((b) => b.slice(0, 40) === a.slice(0, 40)) === i)
    .filter((a) => !/uygulamaya kaydet/i.test(a))
    .slice(0, 3);
  todo.forEach((item, i) => {
    const h = pdf.measure(item, CW - 12, 9.8, 'normal');
    pdf.ensure(h + 5);
    doc.setFillColor(...C.green.main);
    doc.circle(M + 2.6, pdf.y + 2.2, 2.6, 'F');
    pdf.text(String(i + 1), M + 2.6, pdf.y + 0.75, 7.6, 'bold', WHITE, 'center');
    pdf.y += pdf.para(item, M + 9, pdf.y, CW - 9, 9.8, i === 0 ? 'semibold' : 'normal', i === 0 ? INK : BODY) + 4;
  });
  pdf.y += 2;

  // Riskler
  pdf.section('Risk değerlendirmesi', 'Kırmızı acil, turuncu dikkat, yeşil sorun yok, mavi bilgi.', 26, C.red);
  brief.risks.forEach((risk, i) => {
    const dh = pdf.measure(risk.detail, CW - 78, 8.8);
    const rowH = Math.max(9, dh + 4.5);
    pdf.ensure(rowH + 1);
    const ra = TONE_ACCENT[risk.tone] ?? C.blue;
    pdf.box(M, pdf.y - 1.8, CW, rowH, i % 2 === 0 ? SOFT : WHITE, null, 1.2);
    doc.setFillColor(...ra.main);
    doc.rect(M, pdf.y - 1.8, 1.1, rowH, 'F');
    pdf.text(risk.label, M + 4, pdf.y + 0.4, 9.2, 'semibold', INK);
    pdf.font(8, 'semibold');
    const pillW = Math.min(30, doc.getTextWidth(clean(risk.status)) + 5);
    pdf.box(M + 44, pdf.y - 0.9, pillW, 5.2, ra.soft, null, 2.6);
    pdf.text(risk.status, M + 44 + pillW / 2, pdf.y + 0.15, 8, 'semibold', ra.dark, 'center');
    pdf.para(risk.detail, M + 76, pdf.y + 0.5, CW - 78, 8.8, 'normal', BODY, 1.36);
    pdf.y += rowH;
  });
  if (!brief.risks.length) {
    pdf.y += pdf.para('Bu dönem için risk hesaplamaya yetecek hava kaydı alınamadı.', M, pdf.y, CW, 9.4, 'normal', MUTED);
  }

  // ── Ölçümler ─────────────────────────────────────────────────────────
  pdf.y += 4;
  pdf.ensure(70);
  pdf.section('Bitki sağlığı · uydu', 'Sentinel-2 uydu indeksleri. 0’a yakın değer çıplak toprak/uyku dönemi, 0,6 üstü yoğun yeşil örtü anlamına gelir.', 26, C.green);
  if (measured.length) {
    const cols = ['Tarih', 'NDVI', 'NDRE', 'GNDVI', 'SAVI', 'NDMI'];
    const cx = [M, M + 38, M + 66, M + 94, M + 122, M + 150];
    pdf.box(M, pdf.y - 1.6, CW, 6, C.green.soft, null, 1);
    cols.forEach((c, i) => pdf.text(c, cx[i] + 1.5, pdf.y, 7.4, 'semibold', C.green.dark));
    pdf.y += 6;
    pdf.rule(pdf.y - 1);
    measured.slice(-8).forEach((p) => {
      pdf.text(fmt(p.date, false), cx[0] + 1.5, pdf.y, 9, 'normal', INK);
      (['ndvi', 'ndre', 'gndvi', 'savi', 'ndmi'] as const).forEach((k, i) => pdf.text(n1((p as any)[k], 3), cx[i + 1] + 1.5, pdf.y, 9, i === 0 ? 'bold' : 'normal', i === 0 ? C.green.main : INK));
      pdf.y += 5.6;
    });
    if (measured.length >= 2) {
      // Basit NDVI çizgisi
      const series = measured.filter((p) => valid(p.ndvi));
      if (series.length >= 2) {
        pdf.y += 2;
        const gx = M, gy = pdf.y, gw = CW, gh = 28;
        pdf.box(gx, gy, gw, gh, C.green.soft, null);
        const vals = series.map((p) => p.ndvi as number);
        const lo = Math.min(0, ...vals), hi = Math.max(0.8, ...vals);
        doc.setDrawColor(...C.green.main); doc.setLineWidth(0.7);
        const px = (i: number) => gx + 6 + (i * (gw - 12)) / (series.length - 1);
        const py = (v: number) => gy + gh - 4 - ((v - lo) / (hi - lo)) * (gh - 8);
        for (let i = 1; i < series.length; i++) doc.line(px(i - 1), py(vals[i - 1]), px(i), py(vals[i]));
        series.forEach((_p, i) => { doc.setFillColor(...C.green.dark); doc.circle(px(i), py(vals[i]), 1, 'F'); });
        pdf.text('NDVI eğilimi', gx + 3, gy + 2, 7, 'semibold', MUTED);
        pdf.y += gh + 4;
      }
    }
  } else {
    pdf.y += pdf.para('Bu dönemde bulutsuz uydu ölçümü alınamadı. Kış aylarında bulut nedeniyle bu sık görülür; bir sonraki açık günde ölçüm otomatik eklenir.', M, pdf.y, CW, 9.4, 'normal', BODY) + 2;
  }
  pdf.y += 3;

  pdf.section('Su durumu', 'Yağış ile bitkinin su tüketimi (Kc × referans buharlaşma ET₀) karşılaştırması.', 48, C.blue);
  const water: Array<[string, string, string, Accent?]> = [
    ['Dönem yağışı', brief.totalRain === null ? '—' : `${n1(brief.totalRain)} mm`, `${brief.rainyDays} yağışlı gün · en uzun kuru dönem ${brief.longestDry} gün`],
    ['Bitki tüketimi', brief.etc === null ? '—' : `≈ ${n1(brief.etc)} mm`, brief.kc === null ? 'Kc kaydı yok' : `Kc ${numTr(brief.kc, 2)}${brief.stageLabel ? ` · ${brief.stageLabel}` : ''}`],
    ['Su dengesi', brief.balance === null ? '—' : `${brief.balance >= 0 ? '+' : '−'}${n1(Math.abs(brief.balance))} mm`, brief.balance === null ? 'Hesaplanamadı' : brief.balance >= 0 ? 'Yağış yetti' : 'Açık birikti'],
    need.mm !== null
      ? ['Sulama ihtiyacı', `${numTr(need.mm, 0)} mm`, 'Sulama motoru kararı']
      : ['Bitki su sinyali', latestMeasured && valid(latestMeasured.ndmi) ? n1(latestMeasured.ndmi, 3) : '—', 'NDMI (uydu)'],
  ];
  const waterAccents = [C.blue, C.sky, brief.balance !== null && brief.balance < 0 ? C.amber : C.green, C.blue];
  water.forEach(([label, value, sub], i) => {
    pdf.tile(M + i * (tw + 3), pdf.y, tw, 21, waterAccents[i], label, value, sub, 13);
  });
  pdf.y += 29;

  // Veri gelmezse bölüm hiç açılmaz; rapor beklemez.
  if (longClimate) drawClimateSection(pdf, longClimate, M, CW, C.sky);

  // Soğuklama / verim
  if (brief.chill) {
    pdf.section('Kış soğuklaması', 'Ağaçların uykudan düzenli uyanması için biriken soğuk. Çeşidin ihtiyacı karşılanınca çiçeklenme toplu ve düzenli olur.', 48, C.purple);
    const chill: Array<[string, string]> = [
      ['Soğuklama saati (0–7,2 °C)', brief.chill.hours === null ? '—' : `${Math.round(brief.chill.hours)} saat`],
      ['Soğuklama porsiyonu (dinamik model)', brief.chill.portions === null ? '—' : `${n1(brief.chill.portions)} CP`],
      ['Utah birimi', brief.chill.utah === null ? '—' : String(Math.round(brief.chill.utah))],
    ];
    const w3 = (CW - 6) / 3;
    pdf.ensure(20);
    chill.forEach(([label, value], i) => {
      pdf.tile(M + i * (w3 + 3), pdf.y, w3, 17, [C.purple, C.sky, C.blue][i], label, value, '', 13);
    });
    pdf.y += 24;
  } else if (yieldInfo.yieldKgDa !== null || yieldInfo.harvest !== 'Doğrulanmadı') {
    pdf.section('Verim ve hasat', undefined, 26, C.amber);
    const rows: Array<[string, string]> = [
      ['Verim', yieldInfo.yieldKgDa === null ? '—' : `${numTr(yieldInfo.yieldKgDa, 0)} kg/da`],
      ['Hasat', `${yieldInfo.harvest} · ${yieldInfo.harvestNote}`],
      ['Kalite', yieldInfo.quality],
    ];
    rows.forEach(([k, v]) => { pdf.text(k, M, pdf.y, 9, 'semibold', MUTED); pdf.text(v, M + 30, pdf.y, 9.4, 'normal', INK); pdf.y += 6; });
    pdf.y += 3;
  }

  // Toprak
  if (soilRows.length || soil.available) {
    pdf.section('Toprak', soilRows.length ? 'Kayıtlı laboratuvar analizi.' : 'SoilGrids bölgesel model değeri (0–30 cm). Laboratuvar analizi değildir.', 48, C.brown);
    const rows: Array<[string, string]> = soilRows.length
      ? soilRows.map((r) => [r.label, r.text])
      : [
        ['pH', n1(soil.ph)],
        ['Organik karbon', soil.carbon === null ? '—' : `${n1(soil.carbon)} g/kg`],
        ['Kil / silt / kum', [soil.clay, soil.silt, soil.sand].every((v) => v === null) ? '—' : `%${n1(soil.clay, 0)} / %${n1(soil.silt, 0)} / %${n1(soil.sand, 0)}`],
      ];
    const w3 = (CW - 6) / 3;
    pdf.ensure(20);
    rows.slice(0, 3).forEach(([label, value], i) => {
      pdf.tile(M + i * (w3 + 3), pdf.y, w3, 17, C.brown, label, value, '', 13);
    });
    pdf.y += 24;
  }

  const weatherRows = weather.length > 16 ? weeklyRows(weather) : weather.map((r) => ({
    label: fmt(wd(r), false), tmin: num(r.tempMin), tmax: num(r.tempMax), rain: num(r.precipitation), wind: num(r.windSpeed), et0: num(r.et0),
  }));
  pdf.section('Hava kaydı', `${climate.observedDays}/${climate.days} gün kayıtlı · Open-Meteo`, weatherRows.length <= 20 ? weatherRows.length * 5.2 + 30 : 50, C.sky);
  const wcols = ['Tarih', 'En düşük', 'En yüksek', 'Yağış', 'Rüzgâr', 'ET₀'];
  const wx = [M, M + 34, M + 62, M + 92, M + 120, M + 150];
  pdf.ensure(weatherRows.length <= 20 ? weatherRows.length * 5.2 + 8 : 12);
  pdf.box(M, pdf.y - 1.6, CW, 6, C.sky.soft, null, 1);
  wcols.forEach((c, i) => pdf.text(c, wx[i] + 1.5, pdf.y, 7.4, 'semibold', C.sky.dark));
  pdf.y += 6;
  weatherRows.forEach((r, i) => {
    pdf.ensure(5.4);
    if (i % 2 === 1) pdf.box(M, pdf.y - 1.2, CW, 5.2, SOFT, null, 0.6);
    const frost = r.tmin !== null && r.tmin <= 0;
    const wet = r.rain !== null && r.rain >= 5;
    const windy = r.wind !== null && r.wind >= 30;
    if (frost) pdf.box(wx[1], pdf.y - 1, 22, 4.6, C.sky.soft, null, 1.2);
    if (wet) pdf.box(wx[3], pdf.y - 1, 22, 4.6, C.blue.soft, null, 1.2);
    pdf.text(r.label, wx[0] + 1.5, pdf.y, 8.6, 'normal', INK);
    pdf.text(r.tmin === null ? '—' : `${n1(r.tmin)} °C`, wx[1] + 1.5, pdf.y, 8.6, frost ? 'bold' : 'normal', frost ? C.sky.dark : INK);
    pdf.text(r.tmax === null ? '—' : `${n1(r.tmax)} °C`, wx[2] + 1.5, pdf.y, 8.6, 'normal', r.tmax !== null && r.tmax >= 30 ? C.red.main : INK);
    pdf.text(r.rain === null ? '—' : `${n1(r.rain)} mm`, wx[3] + 1.5, pdf.y, 8.6, wet ? 'bold' : 'normal', wet ? C.blue.dark : INK);
    pdf.text(r.wind === null ? '—' : `${n1(r.wind, 0)} km/sa`, wx[4] + 1.5, pdf.y, 8.6, windy ? 'bold' : 'normal', windy ? C.amber.dark : INK);
    pdf.text(r.et0 === null ? '—' : `${n1(r.et0)} mm`, wx[5] + 1.5, pdf.y, 8.6, 'normal', INK);
    pdf.y += 5.2;
  });
  pdf.y += 1;
  pdf.text('Açık mavi: don gecesi · mavi: 5 mm üstü yağış · turuncu: 30 km/sa üstü rüzgâr', M, pdf.y, 7, 'normal', MUTED);
  pdf.y += 7;

  // ── Takvim + değerlendirme + kayıtlar ──────────────────────────────
  const cal = [...brief.periodEntries.slice(0, 4).map((e) => ({ e, next: false })), ...brief.nextEntries.slice(0, 2).map((e) => ({ e, next: true }))];
  if (cal.length) {
    pdf.ensure(60);
    pdf.section('Zararlı ve hastalık takvimi', `${brief.calendarName} · Tarım ve Orman Bakanlığı Entegre Mücadele Teknik Talimatı`, 26, C.amber);
    cal.forEach(({ e, next }) => {
      const body = [e.izleme ? `İzleme: ${e.izleme}` : '', `Zaman: ${e.zaman}`, e.esik ? `Karar eşiği: ${e.esik}` : '']
        .filter(Boolean).map(clean);
      const h = 6 + body.reduce((s, b) => s + pdf.measure(b, CW - 6, 8.8, 'normal', 1.38) + 1.2, 0);
      pdf.ensure(h + 4);
      const kind = e.tur === 'hastalik' ? C.purple : e.tur === 'yabanciot' ? C.green : C.amber;
      doc.setFillColor(...kind.main); doc.circle(M + 1.4, pdf.y + 1.9, 1.4, 'F');
      pdf.text(`${next ? `${brief.nextMonthName} · ` : ''}${e.ad}`, M + 5, pdf.y, 10.4, 'bold', kind.dark);
      const tag = next ? 'Gelecek ay' : e.tur === 'hastalik' ? 'Hastalık' : e.tur === 'yabanciot' ? 'Yabancı ot' : 'Zararlı';
      pdf.font(7.4, 'semibold');
      const tagW = doc.getTextWidth(tag) + 5;
      pdf.box(PAGE_W - M - tagW, pdf.y - 0.6, tagW, 4.8, next ? C.blue.soft : kind.soft, null, 2.4);
      pdf.text(tag, PAGE_W - M - tagW / 2, pdf.y + 0.2, 7.4, 'semibold', next ? C.blue.dark : kind.dark, 'center');
      pdf.y += 5.6;
      body.forEach((b) => { pdf.y += pdf.para(b, M + 5, pdf.y, CW - 8, 8.8, 'normal', BODY, 1.38) + 1.2; });
      pdf.y += 2.4;
      pdf.rule(pdf.y - 1.2);
      pdf.y += 2.4;
    });
    pdf.y += pdf.para('İlaç adı ve dozu için ruhsatlı ürün etiketi ile il/ilçe tarım müdürlüğünün güncel uyarıları esastır.', M, pdf.y, CW, 7.6, 'normal', MUTED) + 4;
  }

  pdf.section('Dönem sonu değerlendirmesi', undefined, 26, C.green);
  const vh = pdf.measure(brief.verdict, CW - 12, 10, 'normal', 1.5);
  pdf.ensure(vh + 12);
  pdf.box(M, pdf.y - 1, CW, vh + 9, C.green.soft, null, 2.4);
  doc.setFillColor(...C.green.main); doc.rect(M, pdf.y + 1, 1.2, vh + 5, 'F');
  pdf.para(brief.verdict, M + 6, pdf.y + 3, CW - 12, 10, 'normal', C.green.dark, 1.5);
  pdf.y += vh + 14;

  if (latestPhoto) {
    pdf.section('Saha fotoğrafı', fmt(latestPhoto.capturedAt), 26, C.purple);
    const txt = clean(diagnosis.headline || diagnosis.summary || latestPhoto.notes || 'Fotoğraf yüklendi; teşhis kaydı henüz yok.');
    if (photoImg) {
      const iw = 60, ih = Math.min(70, iw * (photoImg.h / photoImg.w));
      pdf.ensure(ih + 4);
      doc.addImage(photoImg.data, 'JPEG', M, pdf.y, iw, ih, undefined, 'FAST');
      pdf.para(txt, M + iw + 6, pdf.y, CW - iw - 6, 9.6, 'normal', INK);
      pdf.y += ih + 6;
    } else {
      pdf.y += pdf.para(txt, M, pdf.y, CW, 9.6, 'normal', INK) + 5;
    }
  }

  pdf.section('Bu rapordaki kayıtlar', 'Sulama, budama ve ilaçlamayı uygulamaya kaydettikçe rapor daha isabetli olur.', 80, C.blue);
  const records: Array<[string, string]> = [
    ['Tarla işlemi (sulama, gübre, ilaç, budama)', `${snapshot.activities?.length ?? 0} kayıt`],
    ['Toprak laboratuvar analizi', `${snapshot.soilAnalyses?.length ?? 0} kayıt`],
    ['Saha fotoğrafı', `${photos.length} fotoğraf`],
    ['Uydu ölçümü', `${measured.length} geçerli tarih`],
    ['Hava kaydı', `${climate.observedDays} gün`],
  ];
  records.forEach(([k, v]) => {
    pdf.ensure(6);
    pdf.text(k, M, pdf.y, 9.2, 'normal', BODY);
    pdf.text(v, PAGE_W - M, pdf.y, 9.2, 'semibold', v.startsWith('0 ') ? C.amber.main : C.green.main, 'right');
    pdf.y += 4.6;
    pdf.rule(pdf.y);
    pdf.y += 2;
  });
  pdf.y += 6;

  // Uygulama bağlantıları
  pdf.ensure(40);
  pdf.box(M, pdf.y, CW, 34, C.green.dark, null, 2.5);
  pdf.text('TarlaPusula', M + 6, pdf.y + 6, 13, 'bold', WHITE);
  pdf.para('Tarlanı her gün takip et: uydu, hava, toprak ve resmî takvim tek uygulamada.', M + 6, pdf.y + 12.5, 88, 8.8, 'normal', [220, 240, 228]);
  pdf.text('Instagram @tarlapusula  ·  tarlapusula@gmail.com', M + 6, pdf.y + 25, 7.6, 'normal', [180, 220, 196]);
  [[qrAndroid, 'Android'], [qrIos, 'iPhone']].forEach(([qr, label], i) => {
    const x = PAGE_W - M - 6 - (2 - i) * 30 + 4;
    pdf.box(x - 1.2, pdf.y + 2.8, 24.4, 24.4, WHITE, null, 1.6);
    if (qr && typeof qr === 'object') doc.addImage(qr.data, 'PNG', x, pdf.y + 4, 22, 22);
    pdf.text(label as string, x + 11, pdf.y + 28.4, 7.4, 'semibold', WHITE, 'center');
  });
  pdf.y += 40;

  pdf.footers();
  doc.setProperties({
    title: `PusulaPDF - ${snapshot.field.name}`,
    author: 'TarlaPusula',
    creator: 'TarlaPusula PusulaPDF',
    subject: 'Dönemsel tarla raporu',
  });
  return doc;
}

/** İlk hesap uzun sürebilir: rapor en çok 25 sn bekler, sonuç sunucuda kaldığı için sonraki raporda hazır olur. */
async function loadClimate(snapshot: PusulaPdfSnapshot) {
  const { id, latitude, longitude } = snapshot.field;
  if (latitude === null || longitude === null) return null;
  const limit = new Promise<null>((resolve) => { setTimeout(() => resolve(null), 25_000); });
  return Promise.race([fetchFieldClimate(id, latitude, longitude).catch(() => null), limit]);
}

function num(v: unknown) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Uzun dönemlerde günlük tablo yerine haftalık özet. */
function weeklyRows(rows: any[]) {
  const out: Array<{ label: string; tmin: number | null; tmax: number | null; rain: number | null; wind: number | null; et0: number | null }> = [];
  for (let i = 0; i < rows.length; i += 7) {
    const chunk = rows.slice(i, i + 7);
    const pick = (k: string) => chunk.map((r) => num(r[k])).filter((v): v is number => v !== null);
    const mins = pick('tempMin'), maxs = pick('tempMax'), rains = pick('precipitation'), winds = pick('windSpeed'), et0 = pick('et0');
    out.push({
      label: `${fmt(wd(chunk[0]), false)}–${fmt(wd(chunk.at(-1)), false)}`,
      tmin: mins.length ? Math.min(...mins) : null,
      tmax: maxs.length ? Math.max(...maxs) : null,
      rain: rains.length ? rains.reduce((a, b) => a + b, 0) : null,
      wind: winds.length ? Math.max(...winds) : null,
      et0: et0.length ? et0.reduce((a, b) => a + b, 0) : null,
    });
  }
  return out;
}
