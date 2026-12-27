// Hata bildirimi kuralları. Sunucu mesajı 10–3000 karakter ister; görsel ekliyse kısa ya da boş mesaj da gönderilebilir.
export const MIN_MESSAGE = 10;
export const MAX_MESSAGE = 3000;
const ATTACHED = '(ekran görüntüsü ekte)';

/** Gönderilecek metin; gönderilemiyorsa null. */
export function buildReportMessage(message: string, hasAttachment: boolean): string | null {
  const clean = message.trim();
  if (clean.length > MAX_MESSAGE) return null;
  if (clean.length >= MIN_MESSAGE) return clean;
  return hasAttachment ? `${clean} ${ATTACHED}`.trim() : null;
}

/** Uzun kenarı en çok `limit` olacak şekilde yeni ölçü. */
export function fitWithin(width: number, height: number, limit = 1800) {
  const scale = Math.min(1, limit / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
