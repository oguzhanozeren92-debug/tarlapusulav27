// pusula-ai
//  - mode "today-brief": Pusula logosundaki Bugün özetini doğal dile çevirir.
//  - diğer istekler: harita katmanı yorumu (layer.ts).
import { cors, handleLayer, json, makeDb } from "./layer.ts";
import { handleTodayBrief } from "./today.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Sadece POST isteği kullanılabilir." }, 405);
  try {
    const key = Deno.env.get("NVIDIA_API_KEY") ?? "";
    const db = makeDb();
    if (!key || !db) return json({ error: "Pusula AI sunucu yapılandırması eksik." }, 500);
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Geçerli kullanıcı oturumu gerekli." }, 401);
    const auth = await db.auth.getUser(token);
    if (auth.error || !auth.data.user) return json({ error: "Geçerli kullanıcı oturumu gerekli." }, 401);
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: "Geçerli JSON gönderilmedi." }, 400);
    if (body.mode === "today-brief") return await handleTodayBrief(body, key);
    return await handleLayer(body, { db, userId: auth.data.user.id, key });
  } catch (error) {
    console.error("[PUSULA_UNEXPECTED]", error);
    return json({ error: "Beklenmeyen sunucu hatası.", detail: error instanceof Error ? error.message : String(error) }, 500);
  }
});
