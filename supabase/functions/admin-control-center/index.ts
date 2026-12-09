import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { sendNativePushToUser } from "../_shared/nativePush.ts";
import { GetObjectCommand, S3Client } from "npm:@aws-sdk/client-s3@3.883.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.883.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY") || "";
const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY") || "";
const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@tarlapusula.app";
const pushReady = Boolean(vapidPublic && vapidPrivate);
if (pushReady) webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function requireAdmin(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return { error: json({ ok: false, error: "Oturum gerekli." }, 401) };

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const user = userData.user;
  if (userError || !user) return { error: json({ ok: false, error: "Geçersiz oturum." }, 401) };

  const { data: membership, error: membershipError } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership?.user_id) {
    return { error: json({ ok: false, error: "Admin yetkisi gerekli." }, 403) };
  }
  return { user };
}

async function audit(adminUserId: string, action: string, targetType?: string, targetId?: string, payload: Record<string, unknown> = {}) {
  await admin.from("admin_audit_log").insert({
    admin_user_id: adminUserId,
    action,
    target_type: targetType ?? null,
    target_id: targetId ?? null,
    payload,
  });
}

async function allAuthUsers() {
  const users: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    users.push(...(data.users ?? []));
    if ((data.users ?? []).length < 100) break;
  }
  return users;
}

async function buildUsers() {
  const [authUsers, profileResult, fieldResult, pushResult, gamificationResult] = await Promise.all([
    allAuthUsers(),
    admin.from("profiles").select("id,username,full_name,onboarding_completed,subscription_plan,role,created_at,updated_at"),
    admin.from("fields").select("id,user_id,name,city,district,village,area_decare,crop,status,created_at,updated_at"),
    admin.from("push_subscriptions").select("user_id,enabled,last_seen_at"),
    admin.from("user_gamification").select("user_id,points,lifetime_points,updated_at"),
  ]);

  for (const result of [profileResult, fieldResult, pushResult, gamificationResult]) {
    if (result.error) throw result.error;
  }

  const nativeUsers = await nativePushUserIds();
  const lastActive = await lastActiveByUser();
  const eventsByUser = await collectUserEvents(90);
  const profiles = new Map((profileResult.data ?? []).map((p: any) => [String(p.id), p]));
  const gamification = new Map((gamificationResult.data ?? []).map((g: any) => [String(g.user_id), g]));
  const fieldsByUser = new Map<string, any[]>();
  for (const field of fieldResult.data ?? []) {
    const key = String((field as any).user_id ?? "");
    const rows = fieldsByUser.get(key) ?? [];
    rows.push(field);
    fieldsByUser.set(key, rows);
  }
  const pushByUser = new Map<string, any[]>();
  for (const sub of pushResult.data ?? []) {
    const key = String((sub as any).user_id ?? "");
    const rows = pushByUser.get(key) ?? [];
    rows.push(sub);
    pushByUser.set(key, rows);
  }

  return authUsers.map((u: any) => {
    const profile: any = profiles.get(String(u.id)) ?? null;
    const score: any = gamification.get(String(u.id)) ?? null;
    const fields = fieldsByUser.get(String(u.id)) ?? [];
    const pushes = pushByUser.get(String(u.id)) ?? [];
    return {
      id: u.id,
      email: u.email ?? null,
      phone: u.phone ?? null,
      created_at: u.created_at ?? null,
      // "Son giriş": auth'taki last_sign_in_at yalnız şifreyle girişte güncellenir;
      // kayıtlı oturumla açılan uygulama da sayılsın diye günlük puan kaydıyla birleştirilir.
      last_sign_in_at: latestIso(u.last_sign_in_at, lastActive.get(String(u.id))),
      email_confirmed_at: u.email_confirmed_at ?? null,
      full_name: profile?.full_name ?? null,
      username: profile?.username ?? null,
      onboarding_completed: Boolean(profile?.onboarding_completed),
      subscription_plan: profile?.subscription_plan ?? "free",
      role: profile?.role ?? "user",
      field_count: fields.length,
      total_decare: fields.reduce((sum: number, f: any) => sum + (Number(f.area_decare) || 0), 0),
      crops: Array.from(new Set(fields.map((f: any) => String(f.crop ?? "").trim()).filter(Boolean))),
      points: Number(score?.points ?? 0),
      lifetime_points: Number(score?.lifetime_points ?? 0),
      active_push_count: pushes.filter((p: any) => p.enabled).length + (nativeUsers.has(String(u.id)) ? 1 : 0),
      latest_push_seen_at: pushes.map((p: any) => p.last_seen_at).filter(Boolean).sort().reverse()[0] ?? null,
      ...summarizeEvents(eventsByUser.get(String(u.id))),
    };
  });
}

// Admin duyurusu hem web push'a hem de iOS (APNs) / Android (FCM) cihazlara gider.
// Önceki sürüm yalnız web push deniyordu; uygulamayı telefondan kullananlara
// hiçbir bildirim ulaşmıyordu.
async function sendPushToUser(userId: string, payload: Record<string, unknown>) {
  let sent = 0;
  let failed = 0;
  let webAvailable = false;

  if (pushReady) {
    const { data: subscriptions, error } = await admin
      .from("push_subscriptions")
      .select("id,subscription")
      .eq("user_id", userId)
      .eq("enabled", true);
    if (error) throw error;
    for (const row of subscriptions ?? []) {
      webAvailable = true;
      try {
        await webpush.sendNotification((row as any).subscription, JSON.stringify(payload), { TTL: 3600, urgency: "normal" });
        sent++;
      } catch (error: any) {
        failed++;
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", (row as any).id);
        }
      }
    }
  }

  const native = await sendNativePushToUser(admin as any, userId, payload);
  sent += native.sent;
  failed += native.failed;

  return {
    sent,
    failed,
    reachable: webAvailable || native.registered > 0,
  };
}

function latestIso(...values: Array<string | null | undefined>) {
  let best: string | null = null;
  let bestTime = -Infinity;
  for (const value of values) {
    if (!value) continue;
    const t = Date.parse(value);
    if (Number.isFinite(t) && t > bestTime) {
      bestTime = t;
      best = new Date(t).toISOString();
    }
  }
  return best;
}

// Uygulama her açılışta (kayıtlı oturumla da) günlük giriş puanını dener; bu kayıtlar
// kullanıcının uygulamayı en son ne zaman açtığını gösterir.
async function lastActiveByUser(userIds?: string[]) {
  const map = new Map<string, string>();
  let query = admin
    .from("gamification_transactions")
    .select("user_id,created_at")
    .gte("created_at", new Date(Date.now() - 180 * 86400000).toISOString())
    .order("created_at", { ascending: false })
    .limit(10000);
  if (userIds?.length) query = query.in("user_id", userIds);
  const { data, error } = await query;
  if (error) {
    console.warn("Son aktiflik okunamadı:", error.message);
    return map;
  }
  for (const row of data ?? []) {
    const key = String((row as any).user_id ?? "");
    if (key && !map.has(key)) map.set(key, String((row as any).created_at));
  }
  return map;
}

// Kullanıcının uygulamada yaptıkları: yeni kayıt tutmadan, zaten var olan tablolardan okunur.
// Yalnız admin paneli açıldığında birkaç küçük okuma yapar; kullanıcı tarafına ek yük getirmez.
type EventFileRef = { reportId?: string; namespace?: string; bucket?: string | null; path?: string | null; type: "pdf" | "image" };
type UserEvent = {
  at: string;
  label: string;
  kind: string;
  detail?: string | null;
  ref?: EventFileRef | null;
  url?: string | null;
  url_type?: "pdf" | "image" | null;
};
type EventRow = Record<string, any>;
type EventSource = {
  table: string;
  kind: string;
  label: string;
  time?: string;
  cols?: string;
  filter?: (q: any) => any;
  detail?: (row: EventRow, fieldName: (id: unknown) => string) => string;
  ref?: (row: EventRow) => EventFileRef | null;
};

const join = (...parts: unknown[]) => parts.map((p) => String(p ?? "").trim()).filter(Boolean).join(" · ");
const short = (value: unknown, max = 80) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
};

const EVENT_SOURCES: EventSource[] = [
  { table: "gamification_transactions", kind: "open", label: "Uygulamayı açtı", filter: (q) => q.eq("rule_key", "DAILY_LOGIN") },
  { table: "fields", kind: "field", label: "Tarla ekledi", cols: "name,crop,city,district", detail: (r) => join(r.name, r.crop, join(r.city, r.district)) },
  { table: "activities", kind: "activity", label: "Tarla işlemi kaydetti", cols: "title,activity_type,product_name,field_id", detail: (r, f) => join(r.title || r.activity_type, r.product_name, f(r.field_id)) },
  { table: "ai_image_analysis_jobs", kind: "photo_ai", label: "Fotoğrafla teşhis istedi", cols: "crop,field_name,status,storage_bucket,storage_path", detail: (r) => join(r.crop, r.field_name), ref: (r) => (r.storage_path ? { type: "image", namespace: "field-activity-photos", bucket: r.storage_bucket, path: r.storage_path } : null) },
  { table: "pusulapdf_jobs", kind: "pdf", label: "PusulaPDF raporu istedi", cols: "field_id,status,report_id", detail: (r, f) => f(r.field_id), ref: (r) => (r.report_id && r.status === "ready" ? { type: "pdf", reportId: String(r.report_id) } : null) },
  { table: "ai_usage", kind: "pusula_ai", label: "Pusula AI kullandı" },
  { table: "field_todos", kind: "todo", label: "Görev tamamladı", time: "completed_at", cols: "title,field_id", filter: (q) => q.not("completed_at", "is", null), detail: (r, f) => join(short(r.title), f(r.field_id)) },
  { table: "calendar_reminders", kind: "reminder", label: "Hatırlatma kurdu", cols: "title,reminder_date", detail: (r) => join(short(r.title), r.reminder_date) },
  { table: "farm_inventory_products", kind: "inventory", label: "Depoya ürün ekledi", cols: "product_name,category", detail: (r) => join(r.product_name, r.category) },
  { table: "field_observation_photos", kind: "observation", label: "Gözlem fotoğrafı ekledi", cols: "field_id,storage_path", detail: (r, f) => f(r.field_id), ref: (r) => (r.storage_path ? { type: "image", namespace: "field-observation-photos", bucket: "field-observation-photos", path: r.storage_path } : null) },
  { table: "field_notes", kind: "note", label: "Not aldı", cols: "note_text,field_id", detail: (r, f) => join(short(r.note_text), f(r.field_id)) },
  { table: "ad_reward_claims", kind: "ad", label: "Ödüllü reklam izledi", cols: "placement", detail: (r) => String(r.placement ?? "") },
  { table: "app_issue_reports", kind: "issue", label: "Sorun bildirdi", cols: "category,message", detail: (r) => join(r.category, short(r.message)) },
];

async function collectUserEvents(sinceDays: number, userIds?: string[]) {
  const since = new Date(Date.now() - sinceDays * 86400000).toISOString();
  const byUser = new Map<string, UserEvent[]>();

  // Görev, PDF, not gibi kayıtlarda tarla adını göstermek için.
  let fieldQuery = admin.from("fields").select("id,name");
  if (userIds?.length) fieldQuery = fieldQuery.in("user_id", userIds);
  const { data: fieldRows } = await fieldQuery;
  const fieldNames = new Map((fieldRows ?? []).map((f: any) => [String(f.id), String(f.name ?? "").trim()]));
  const fieldName = (id: unknown) => (id ? fieldNames.get(String(id)) ?? "" : "");

  await Promise.all(EVENT_SOURCES.map(async (source) => {
    const timeCol = source.time ?? "created_at";
    let query = admin
      .from(source.table)
      .select(`user_id,${timeCol}${source.cols ? "," + source.cols : ""}`)
      .gte(timeCol, since)
      .order(timeCol, { ascending: false })
      .limit(userIds?.length ? 200 : 5000);
    if (source.filter) query = source.filter(query);
    if (userIds?.length) query = query.in("user_id", userIds);
    const { data, error } = await query;
    if (error) {
      console.warn("Kullanıcı hareketi okunamadı:", source.table, error.message);
      return;
    }
    for (const row of data ?? []) {
      const userId = String((row as any).user_id ?? "");
      const at = (row as any)[timeCol];
      if (!userId || !at) continue;
      let detail: string | null = null;
      try {
        detail = source.detail ? source.detail(row as EventRow, fieldName) || null : null;
      } catch {
        detail = null;
      }
      let ref: EventFileRef | null = null;
      try {
        ref = userIds?.length && source.ref ? source.ref(row as EventRow) : null;
      } catch {
        ref = null;
      }
      const list = byUser.get(userId) ?? [];
      list.push({ at: String(at), label: source.label, kind: source.kind, detail, ref });
      byUser.set(userId, list);
    }
  }));
  for (const list of byUser.values()) list.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return byUser;
}

// Admin, kullanıcının PusulaPDF raporunu ve yüklediği fotoğrafları açabilsin diye
// yalnız o an için 10 dakikalık özel bağlantı üretilir; dosyalar herkese açılmaz.
const R2_MARKER = "r2:";
const SIGNED_URL_SECONDS = 600;
let r2Cache: { client: S3Client; bucket: string } | null | undefined;

function r2() {
  if (r2Cache !== undefined) return r2Cache;
  const accountId = String(Deno.env.get("R2_ACCOUNT_ID") ?? "").trim()
    .replace(/^https?:\/\//i, "").replace(/\.r2\.cloudflarestorage\.com.*$/i, "").replace(/\/+$/g, "");
  const accessKeyId = String(Deno.env.get("R2_ACCESS_KEY_ID") ?? "").trim();
  const secretAccessKey = String(Deno.env.get("R2_SECRET_ACCESS_KEY") ?? "").trim();
  const bucket = String(Deno.env.get("R2_BUCKET_NAME") ?? "").trim();
  r2Cache = accountId && accessKeyId && secretAccessKey && bucket
    ? {
      bucket,
      client: new S3Client({
        region: "auto",
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId, secretAccessKey },
      }),
    }
    : null;
  return r2Cache;
}

async function signStoredFile(namespace: string, legacyBucket: string | null | undefined, storedPath: string) {
  if (!storedPath) return null;
  if (storedPath.startsWith(R2_MARKER)) {
    const raw = storedPath.slice(R2_MARKER.length).replace(/^\/+/, "");
    if (!raw || raw.includes("..")) return null;
    const store = r2();
    if (!store) return null;
    return await getSignedUrl(
      store.client,
      new GetObjectCommand({ Bucket: store.bucket, Key: `${namespace}/${raw}` }),
      { expiresIn: SIGNED_URL_SECONDS },
    );
  }
  const bucket = String(legacyBucket ?? "").trim();
  if (!bucket || bucket.startsWith(R2_MARKER)) return null;
  const { data } = await admin.storage.from(bucket).createSignedUrl(storedPath, SIGNED_URL_SECONDS);
  return data?.signedUrl ?? null;
}

async function attachFileLinks(events: UserEvent[]) {
  const reportIds = Array.from(new Set(events.map((e) => e.ref?.reportId).filter(Boolean))) as string[];
  const reports = new Map<string, any>();
  if (reportIds.length) {
    const { data } = await admin.from("weekly_field_reports").select("id,pdf_bucket,pdf_path").in("id", reportIds);
    for (const row of data ?? []) reports.set(String((row as any).id), row);
  }
  await Promise.all(events.map(async (event) => {
    const ref = event.ref;
    event.ref = undefined;
    if (!ref) return;
    try {
      if (ref.type === "pdf" && ref.reportId) {
        const report = reports.get(ref.reportId);
        if (!report?.pdf_path) return;
        event.url = await signStoredFile("reports", report.pdf_bucket, String(report.pdf_path));
      } else if (ref.type === "image" && ref.path) {
        event.url = await signStoredFile(String(ref.namespace ?? ""), ref.bucket, String(ref.path));
      }
      if (event.url) event.url_type = ref.type;
    } catch (error) {
      console.warn("Dosya bağlantısı hazırlanamadı:", ref.type, error instanceof Error ? error.message : error);
    }
  }));
  return events;
}

function turkeyDay(value: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date(value));
}

function summarizeEvents(events: UserEvent[] = []) {
  const cutoff = Date.now() - 30 * 86400000;
  const recent = events.filter((e) => Date.parse(e.at) >= cutoff);
  const lastAction = events.find((e) => e.kind !== "open") ?? null;
  return {
    active_days_30: new Set(recent.map((e) => turkeyDay(e.at))).size,
    actions_30: recent.filter((e) => e.kind !== "open").length,
    last_action_at: lastAction?.at ?? null,
    last_action_label: lastAction?.label ?? null,
    last_action_detail: lastAction?.detail ?? null,
  };
}

async function nativePushUserIds() {
  const { data } = await admin.from("native_push_tokens").select("user_id").eq("enabled", true);
  return new Set((data ?? []).map((row: any) => String(row.user_id)));
}

function isRecent(value: string | null | undefined, days: number) {
  if (!value) return false;
  const t = new Date(value).getTime();
  return Number.isFinite(t) && Date.now() - t <= days * 86400000;
}


type HealthRow = { id: string; title: string; status: string; detail: string; at: string | null; url?: string };
type HealthCard = { id: string; title: string; status: "connected" | "missing" | "error"; message: string; rows: HealthRow[]; url: string };

const healthClean = (value: unknown, max = 240) => String(value ?? "").replace(/\s+/g, " ").slice(0, max);
const healthDate = (value: unknown) => {
  const time = Date.parse(String(value ?? ""));
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};
const healthSafeText = (value: unknown) => healthClean(value)
  .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[e-posta]")
  .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, "[token]")
  .replace(/https?:\/\/[^\s]+/g, "[adres]");

async function collectSystemHealth(): Promise<HealthCard[]> {
  async function get(url: string, headers: Record<string, string>) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000), redirect: "error" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  async function card(
    id: string,
    title: string,
    url: string,
    configured: boolean,
    read: () => Promise<{ message: string; rows: HealthRow[] }>,
  ): Promise<HealthCard> {
    if (!configured) return { id, title, url, status: "missing", message: "Panel bağlantısı kurulmadı.", rows: [] };
    try {
      const result = await read();
      const allFailed = id === "apify" && result.rows.length > 0 && result.rows.every((row) => row.status === "Durum alınamadı");
      return { id, title, url, status: allFailed ? "error" : "connected", ...result };
    } catch (error) {
      const reason = error instanceof Error && /^HTTP \d{3}$/.test(error.message) ? error.message : "Bağlantı veya yanıt hatası";
      return { id, title, url, status: "error", message: reason + ". Durum doğrulanamadı; erişim yetkisini ve servis ayarlarını kontrol edin.", rows: [] };
    }
  }

  const sourceNames: Record<string, string> = {};
  let parsedTaskMap: Record<string, string> | null = null;
  try {
    const raw = JSON.parse(Deno.env.get("APIFY_SOURCE_TASKS") || "{}");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      parsedTaskMap = raw;
      const ids = Object.keys(raw).slice(0, 10);
      if (ids.length) {
        const { data } = await admin.from("content_sources").select("id,name").in("id", ids);
        for (const source of data || []) sourceNames[String(source.id)] = String(source.name || "");
      }
    }
  } catch {}

  const org = Deno.env.get("SENTRY_ORG")?.trim();
  const project = Deno.env.get("SENTRY_PROJECT")?.trim();
  const sentryToken = Deno.env.get("SENTRY_READ_TOKEN")?.trim();
  const sentryRegion = Deno.env.get("SENTRY_REGION");
  const sentryHost = sentryRegion === "eu" ? "https://de.sentry.io" : sentryRegion === "us" ? "https://us.sentry.io" : "https://sentry.io";
  const apifyToken = Deno.env.get("APIFY_TOKEN")?.trim();
  const taskMapText = Deno.env.get("APIFY_SOURCE_TASKS")?.trim();

  return Promise.all([
    card("sentry", "Uygulama hataları", "https://sentry.io/", Boolean(org && project && sentryToken), async () => {
      const query = new URLSearchParams({ project: project!, query: "is:unresolved issue.category:error", statsPeriod: "14d", sort: "date", limit: "20" });
      const data = await get(sentryHost + "/api/0/organizations/" + encodeURIComponent(org!) + "/issues/?" + query, { Authorization: "Bearer " + sentryToken });
      if (!Array.isArray(data)) throw new Error("Invalid response");
      return {
        message: "Son 14 günde görülen, çözülmemiş en fazla 20 hata. Kayıt yoksa tüm uygulamanın hatasız olduğu anlamına gelmez.",
        rows: data.slice(0, 20).map((item: any) => {
          const id = healthClean(item.id, 80);
          return {
            id,
            title: healthSafeText(item.title) || "Uygulama hatası",
            status: "Açık hata",
            detail: Math.max(0, Number(item.count) || 0) + " tekrar · " + healthSafeText(item.culprit),
            at: healthDate(item.lastSeen),
            url: "https://sentry.io/organizations/" + encodeURIComponent(org!) + "/issues/" + encodeURIComponent(id) + "/",
          };
        }),
      };
    }),
    card("healthchecks", "Otomasyon takibi", "", true, async () => {
      const { data, error } = await admin.rpc("admin_cron_health");
      if (error) throw error;
      const jobs = Array.isArray(data) ? data : [];
      const labels: Record<string, string> = {
        "tarlapusula-push-dispatch": "Bildirim dağıtımı",
        "tarlapusula-content-asset-queue": "İçerik görsel kuyruğu",
        "tarlapusula-news-fallback": "Haber yedek taraması",
        "tarlapusula-content-harvest-hourly": "İçerik toplama",
        "tarlapusula-knowledge-harvest": "Bilgi Rehberi taraması",
        "tarlapusula-research-harvest": "Makale taraması",
        "tarlapusula-guide-reconcile": "Bilgi Rehberi eşitleme",
      };
      return {
        message: "TarlaPusula zamanlanmış işlerinin Supabase'deki gerçek son çalışma durumu. Harici izleme hesabı gerekmez.",
        rows: jobs.slice(0, 20).map((item: any) => {
          const raw = String(item.status || "").toLowerCase();
          const status = !item.active ? "Duraklatıldı" : raw === "succeeded" ? "Çalışıyor" : raw === "failed" ? "Başarısız" : raw === "running" ? "Çalışıyor" : raw ? healthSafeText(raw) : "İlk çalışma bekleniyor";
          const detail = "Plan: " + healthClean(item.schedule, 80) + (item.return_message ? " · " + healthSafeText(item.return_message) : "");
          return {
            id: String(item.job_id),
            title: labels[String(item.job_name)] || healthSafeText(item.job_name) || "Zamanlanmış işlem",
            status,
            detail,
            at: healthDate(item.end_time || item.start_time),
          };
        }),
      };
    }),
    card("apify", "İçerik toplama", "https://console.apify.com/actors/tasks", Boolean(apifyToken && taskMapText && parsedTaskMap), async () => {
      const entries = Object.entries(parsedTaskMap || {});
      if (entries.some(([, task]) => typeof task !== "string" || !/^[\w~-]{1,160}$/.test(task))) throw new Error("Invalid task");
      const rows: HealthRow[] = [];
      const states: Record<string, string> = { SUCCEEDED: "Tamamlandı", FAILED: "Başarısız", RUNNING: "Çalışıyor", READY: "Sırada", ABORTED: "Durduruldu", "TIMED-OUT": "Süre doldu", "TIMING-OUT": "Süresi doluyor", ABORTING: "Durduruluyor" };
      const maxAgeRaw = Number(Deno.env.get("APIFY_MAX_AGE_HOURS") || 48);
      const maxAge = Number.isFinite(maxAgeRaw) ? Math.max(1, Math.min(maxAgeRaw, 168)) : 48;
      const selected = entries.slice(0, 10);
      for (let start = 0; start < selected.length; start += 2) {
        rows.push(...await Promise.all(selected.slice(start, start + 2).map(async ([sourceId, task]): Promise<HealthRow> => {
          try {
            const result = await get("https://api.apify.com/v2/actor-tasks/" + encodeURIComponent(String(task)) + "/runs/last", { Authorization: "Bearer " + apifyToken });
            const data = result?.data;
            if (!data?.status) throw new Error("Invalid run");
            const at = healthDate(data.finishedAt ?? data.startedAt);
            const stale = data.status === "SUCCEEDED" && (!at || Date.now() - Date.parse(at) > maxAge * 3600000);
            return {
              id: sourceId,
              title: healthSafeText(sourceNames[sourceId]) || "İçerik kaynağı",
              status: stale ? "Sonuç eski" : states[data.status] || "Bilinmiyor",
              detail: "Görev: " + healthClean(task, 160),
              at,
            };
          } catch {
            return { id: sourceId, title: healthSafeText(sourceNames[sourceId]) || "İçerik kaynağı", status: "Durum alınamadı", detail: "Görev erişimini ve son çalışmasını kontrol edin.", at: null };
          }
        })));
      }
      return { message: entries.length + " eşlenmiş görevden ilk " + rows.length + " gösteriliyor. Bu ekran tarama başlatmaz.", rows };
    }),
  ]);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "POST gerekli." }, 405);

  const guard = await requireAdmin(req);
  if (guard.error) return guard.error;
  const adminUser = guard.user!;

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "overview");

    if (action === "system_health") {
      const cards = await collectSystemHealth();
      return new Response(JSON.stringify({ ok: true, checkedAt: new Date().toISOString(), cards }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    if (action === "overview" || action === "list_users") {
      const users = await buildUsers();
      const [candidateCount, publishedCount, sourceCount, notificationCount] = await Promise.all([
        admin.from("content_candidates").select("id", { count: "exact", head: true }).eq("workflow_status", "pending"),
        admin.from("content_items").select("id", { count: "exact", head: true }).eq("status", "published"),
        admin.from("content_sources").select("id", { count: "exact", head: true }).eq("active", true),
        admin.from("app_notifications").select("id", { count: "exact", head: true }),
      ]);
      return json({
        ok: true,
        metrics: {
          users: users.length,
          active_7d: users.filter((u: any) => isRecent(u.last_sign_in_at, 7)).length,
          active_30d: users.filter((u: any) => isRecent(u.last_sign_in_at, 30)).length,
          fields: users.reduce((n: number, u: any) => n + u.field_count, 0),
          total_decare: users.reduce((n: number, u: any) => n + u.total_decare, 0),
          active_push_users: users.filter((u: any) => u.active_push_count > 0).length,
          pending_content: candidateCount.count ?? 0,
          published_content: publishedCount.count ?? 0,
          active_sources: sourceCount.count ?? 0,
          notifications: notificationCount.count ?? 0,
        },
        users,
      });
    }

    if (action === "user_detail") {
      const userId = String(body?.user_id ?? "");
      if (!userId) return json({ ok: false, error: "user_id gerekli." }, 400);
      const [authUser, profile, fields, activities, todos, notes, expenses, analyses, reminders, notifications, gamification] = await Promise.all([
        admin.auth.admin.getUserById(userId),
        admin.from("profiles").select("*").eq("id", userId).maybeSingle(),
        admin.from("fields").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
        admin.from("activities").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(80),
        admin.from("field_todos").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(80),
        admin.from("field_notes").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
        admin.from("activity_expenses").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(80),
        admin.from("field_ai_analyses").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(40),
        admin.from("calendar_reminders").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
        admin.from("app_notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(80),
        admin.from("user_gamification").select("*").eq("user_id", userId).maybeSingle(),
      ]);
      const timelineEvents = (await collectUserEvents(180, [userId])).get(userId) ?? [];
      // Aynı gün tekrar eden "uygulamayı açtı" kayıtlarını tek satıra indir.
      const seenOpenDays = new Set<string>();
      const timeline = timelineEvents.filter((event) => {
        if (event.kind !== "open") return true;
        const day = turkeyDay(event.at);
        if (seenOpenDays.has(day)) return false;
        seenOpenDays.add(day);
        return true;
      }).slice(0, 60);
      await attachFileLinks(timeline);
      return json({
        ok: true,
        timeline,
        user: authUser.data?.user ? {
          id: authUser.data.user.id,
          email: authUser.data.user.email,
          phone: authUser.data.user.phone,
          created_at: authUser.data.user.created_at,
          last_sign_in_at: latestIso(
            authUser.data.user.last_sign_in_at,
            (await lastActiveByUser([userId])).get(userId),
          ),
        } : null,
        profile: profile.data ?? null,
        fields: fields.data ?? [],
        activities: activities.data ?? [],
        todos: todos.data ?? [],
        notes: notes.data ?? [],
        expenses: expenses.data ?? [],
        analyses: analyses.data ?? [],
        reminders: reminders.data ?? [],
        notifications: notifications.data ?? [],
        gamification: gamification.data ?? null,
      });
    }

    if (action === "audit_list") {
      const limit = Math.max(1, Math.min(Number(body?.limit ?? 80), 250));
      const { data, error } = await admin
        .from("admin_audit_log")
        .select("id,admin_user_id,action,target_type,target_id,payload,created_at")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return json({ ok: true, rows: data ?? [] });
    }

    if (action === "broadcast") {
      const title = String(body?.title ?? "").trim();
      const message = String(body?.message ?? "").trim();
      const target = String(body?.target ?? "notificationsHub").trim() || "notificationsHub";
      const severity = ["info", "warning", "critical"].includes(String(body?.severity)) ? String(body.severity) : "info";
      if (!title || !message) return json({ ok: false, error: "Başlık ve mesaj gerekli." }, 400);

      const allUsers = await buildUsers();
      const audience = ["all", "plan", "crop", "selected", "no_field"].includes(String(body?.audience)) ? String(body.audience) : "all";
      const selectedIds = new Set(Array.isArray(body?.user_ids) ? body.user_ids.map(String) : []);
      const plan = String(body?.plan ?? "").trim().toLowerCase();
      const crop = String(body?.crop ?? "").trim().toLocaleLowerCase("tr-TR");
      let recipients = allUsers;
      if (audience === "selected") recipients = allUsers.filter((u: any) => selectedIds.has(String(u.id)));
      if (audience === "plan") recipients = allUsers.filter((u: any) => String(u.subscription_plan ?? "free").toLowerCase() === plan);
      // Kaydolup henüz tarla eklemeyenler: "ilk tarlanı ekle" hatırlatması için.
      if (audience === "no_field") recipients = allUsers.filter((u: any) => Number(u.field_count ?? 0) === 0);
      if (audience === "crop") recipients = allUsers.filter((u: any) => (u.crops ?? []).some((x: string) => String(x).toLocaleLowerCase("tr-TR").includes(crop)));

      const stamp = Date.now();
      const rows = recipients.map((u: any) => ({
        user_id: u.id,
        kind: "notification",
        source: "admin_broadcast",
        severity,
        title,
        message,
        target,
        data: { admin_broadcast: true, audience },
        dedupe_key: `admin:broadcast:${stamp}:${u.id}`,
        is_read: false,
      }));
      if (rows.length) {
        const { error } = await admin.from("app_notifications").insert(rows);
        if (error) throw error;
      }

      let pushSent = 0;
      let pushFailed = 0;
      let reachableUsers = 0;
      for (const u of recipients) {
        const userId = String(u.id);
        let pushError: string | null = null;
        let delivered = false;
        try {
          const result = await sendPushToUser(userId, {
            title,
            body: message,
            tag: `admin-broadcast-${stamp}`,
            url: target === "home" ? "/" : `/?open=${encodeURIComponent(target)}`,
            source: "admin_broadcast",
          });
          pushSent += result.sent;
          pushFailed += result.failed;
          if (result.reachable) reachableUsers++;
          delivered = result.sent > 0;
          if (!result.reachable) pushError = "no_active_subscription";
          else if (!delivered) pushError = "push_failed";
        } catch (error) {
          pushFailed++;
          pushError = "push_failed";
          console.error("admin broadcast push", userId, error);
        }
        await admin
          .from("app_notifications")
          .update({
            push_sent_at: delivered ? new Date().toISOString() : null,
            push_error: pushError,
            push_attempts: 1,
          })
          .eq("dedupe_key", `admin:broadcast:${stamp}:${userId}`);
      }
      await audit(adminUser.id, "broadcast_notification", "users", audience, {
        recipient_count: recipients.length,
        title,
        target,
        severity,
        audience,
        plan: audience === "plan" ? plan : null,
        crop: audience === "crop" ? crop : null,
        push_sent: pushSent,
        push_failed: pushFailed,
        reachable_users: reachableUsers,
      });
      return json({
        ok: true,
        recipients: recipients.length,
        reachable_users: reachableUsers,
        push_sent: pushSent,
        push_failed: pushFailed,
        push_available: reachableUsers > 0,
      });
    }

    return json({ ok: false, error: "Bilinmeyen action." }, 400);
  } catch (error) {
    console.error("admin-control-center", error);
    return json({ ok: false, error: error instanceof Error ? error.message : "Admin işlemi başarısız." }, 500);
  }
});