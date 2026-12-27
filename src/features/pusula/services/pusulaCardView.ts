// Pusula mesajını kartta okunur parçalara ayırır: başlık, kısa açıklama, yapılacaklar, nedenler. Metin eklemez, yalnız böler.
export type PusulaTone = 'danger' | 'warning' | 'ok' | 'info';
export type PusulaCardInput = { gozlem: string; yonlendirme?: string; tone?: PusulaTone };
export type PusulaCardView = {
  tone: PusulaTone;
  title: string;
  detail: string | null;
  actions: Array<{ tone: PusulaTone | null; text: string }>;
  reasons: string[];
};

const MARK: Record<string, PusulaTone> = { '🔴': 'danger', '🟠': 'warning', '🟢': 'ok' };
const capital = (s: string) => (s ? s[0].toLocaleUpperCase('tr-TR') + s.slice(1) : s);

export function pusulaCardView(input: PusulaCardInput): PusulaCardView {
  const lines = String(input.gozlem ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  let title = lines[0] ?? '';
  const rest = lines.slice(1);
  // Tek satırda birkaç cümle varsa ilki başlık olur. Kısaltma ve ondalıklarda bölmemek için noktadan sonra büyük harf aranır.
  const cut = title.match(/^(.{12,}?[.!?])\s+(?=[A-ZÇĞİÖŞÜ])(.+)$/);
  if (cut) { title = cut[1]; rest.unshift(cut[2]); }

  const reasons: string[] = [];
  const actions = String(input.yonlendirme ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).flatMap((part) => {
    const mark = Object.keys(MARK).find((m) => part.startsWith(m));
    let text = mark ? part.slice(mark.length).trim() : part;
    const why = text.match(/(?:^|\s)Neden:\s*(.+?)\.?$/s);
    if (why) {
      reasons.push(...why[1].split(';').map((r) => capital(r.trim())).filter(Boolean));
      text = text.slice(0, why.index).trim();
    }
    return text ? [{ tone: mark ? MARK[mark] : null, text }] : [];
  });

  // Maddeler önem sırasındadır ve başlık ilk maddeye aittir; renk de ondan gelir.
  const tone = input.tone ?? actions.find((a) => a.tone !== null)?.tone ?? 'info';
  return { tone, title: title.replace(/\.$/, ''), detail: rest.join('\n') || null, actions, reasons };
}
