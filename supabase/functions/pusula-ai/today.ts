// Pusula "Bugün" özetini doğal Türkçeye çevirir (mode: "today-brief").
// Hesap yapmaz: uygulamanın kurallarla ürettiği maddeleri (hava, yağış,
// resmî zararlı takvimi, yangın, karar motoru) alır, her maddeyi çiftçiye
// söylenecek tek somut öneriye dönüştürür. Yeni sayı / ilaç / doz eklemez.
import { AI_MODEL, callAi, cleanJson, json } from "./layer.ts";

const SYSTEM = `Sen Pusula'sın: TarlaPusula'nın tarım danışmanı. Karşındaki kişi çiftçi.
Sana bu tarla için bugün hesaplanmış maddeler veriliyor. Görevin her maddeyi çiftçiye söylenecek net, uygulanabilir bir öneriye çevirmek.

HER ÖNERİDE MUTLAKA:
- Ne yapacağını fiil ile başlayan somut bir işle söyle ("Sula", "Kontrol et", "Topla", "Ertele"...).
- Zaman bilgisi verilmişse (gün adı, tarih) mutlaka kullan.
- Nedenini maddedeki gerçek sayıyla (°C, mm, km/sa, km) yarım cümlede söyle.
- En fazla 2 kısa cümle; samimi ama ciddi, "sen" diliyle.

YAPMA:
- Maddede olmayan sayı, gün, hastalık, zararlı, ürün adı ekleme.
- İlaç adı, etken madde veya doz yazma.
- "Saha kontrolü önerilir", "uzmana danış", "kesin değildir" gibi boş genel cümleler kurma.
- Madde sırasını değiştirme, madde atlama veya ekleme.

headline: Tarlanın bugünkü durumunu ve en önemli işi tek cümlede söyle (en çok 20 kelime).
actions: Verilen madde sayısı kadar öneri, aynı sırada.

SADECE geçerli JSON döndür: {"headline":"","actions":[""]}`;

const DIGITS = /-?\d+(?:[.,]\d+)?/g;
/** Önerideki her sayı girdide geçiyor mu? (uydurma sayıya karşı) */
export function numbersAllowed(text: string, source: string) {
  const allowed = new Set((source.match(DIGITS) ?? []).map((n) => n.replace(",", ".").replace(/^-/, "")));
  return (text.match(DIGITS) ?? []).every((n) => allowed.has(n.replace(",", ".").replace(/^-/, "")));
}

export async function handleTodayBrief(body: any, key: string) {
  const items = Array.isArray(body?.items) ? body.items.slice(0, 4) : [];
  if (!items.length) return json({ error: "Madde yok." }, 400);
  const clean = items.map((i: any) => ({
    title: String(i?.title ?? "").slice(0, 400),
    action: String(i?.action ?? "").slice(0, 500),
    when: i?.when ? String(i.when).slice(0, 120) : null,
    tone: ["danger", "warning", "info"].includes(i?.tone) ? i.tone : "info",
  }));
  const input = {
    tarih: String(body?.date ?? "").slice(0, 10),
    urun: String(body?.crop ?? "").slice(0, 60) || null,
    tarla: String(body?.field_name ?? "").slice(0, 80) || null,
    maddeler: clean,
  };
  const provider = await callAi(SYSTEM, input, key, { temperature: 0.4, maxTokens: 700, timeoutMs: 25000, attempts: 1 });
  const raw = provider?.choices?.[0]?.message?.content;
  if (typeof raw !== "string") return json({ error: "Boş cevap." }, 502);
  let parsed: any;
  try { parsed = JSON.parse(cleanJson(raw)); } catch { return json({ error: "JSON değil." }, 502); }

  const sourceText = JSON.stringify(input);
  const headline = String(parsed?.headline ?? "").trim().slice(0, 220);
  const actions = Array.isArray(parsed?.actions) ? parsed.actions.map((a: unknown) => String(a ?? "").trim().slice(0, 400)) : [];
  if (actions.length !== clean.length) return json({ error: "Madde sayısı tutmadı." }, 502);
  // Uydurma sayı içeren cevap kullanılmaz; uygulama kural metnini gösterir.
  if (![headline, ...actions].every((t) => numbersAllowed(t, sourceText))) {
    return json({ error: "Girdide olmayan sayı üretildi." }, 422);
  }
  return json({ success: true, model: AI_MODEL, headline, actions });
}
