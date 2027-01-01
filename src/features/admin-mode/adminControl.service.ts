import { supabase } from '../../supabaseClient';

export type AdminMetrics = {
  users: number;
  active_7d: number;
  active_30d: number;
  fields: number;
  total_decare: number;
  active_push_users: number;
  pending_content: number;
  published_content: number;
  active_sources: number;
  notifications: number;
};

export type AdminUserSummary = {
  id: string;
  email: string | null;
  phone: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  full_name: string | null;
  username: string | null;
  onboarding_completed: boolean;
  subscription_plan: string;
  role: string;
  field_count: number;
  total_decare: number;
  crops: string[];
  points: number;
  lifetime_points: number;
  active_push_count: number;
  latest_push_seen_at: string | null;
  active_days_30?: number;
  actions_30?: number;
  /** Son 30 günde özellik başına kullanım sayısı (ör. { pdf: 2 }). */
  features_30?: Record<string, number>;
  last_action_at?: string | null;
  last_action_label?: string | null;
  last_action_detail?: string | null;
};

export type AdminUserEvent = {
  at: string;
  label: string;
  kind: string;
  detail?: string | null;
  url?: string | null;
  url_type?: 'pdf' | 'image' | null;
};

export type AdminOverviewResponse = {
  ok: boolean;
  metrics: AdminMetrics;
  users: AdminUserSummary[];
  error?: string; 
};

export type AdminUserDetailResponse = {
  ok: boolean;
  user: Record<string, any> | null;
  profile: Record<string, any> | null;
  fields: Array<Record<string, any>>;
  activities: Array<Record<string, any>>;
  todos: Array<Record<string, any>>;
  notes: Array<Record<string, any>>;
  expenses: Array<Record<string, any>>;
  analyses: Array<Record<string, any>>;
  reminders: Array<Record<string, any>>;
  notifications: Array<Record<string, any>>;
  gamification: Record<string, any> | null;
  timeline?: AdminUserEvent[];
  error?: string;
};

export type AdminAuditRow = {
  id: number;
  admin_user_id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  payload: Record<string, any> | null;
  created_at: string;
};

type InvokePayload = Record<string, unknown>;

async function invokeAdmin<T>(body: InvokePayload): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-control-center', { body });
  if (error) throw error;
  if (data?.ok === false) throw new Error(data?.error || 'Admin işlemi tamamlanamadı.');
  return data as T;
}

export const fetchAdminOverview = () =>
  invokeAdmin<AdminOverviewResponse>({ action: 'overview' });

export type AdminInsights = {
  places: Array<{ dim: 'city' | 'district' | 'crop'; label: string; users: number; decare: number }>;
  funnel: { signed_up: number; has_field: number; week2: number };
  total: number;
  inactive_14d: number;
  features: Array<{ label: string; users: number }>;
  devices: Array<{ label: string; users: number }>;
  broadcasts: Array<{ title: string; sent_at: string; recipients: number; read: number; pushed: number }>;
};

export type AdminUsage = {
  insights: AdminInsights;
  /** user_id -> { özellik: son 30 gündeki kullanım sayısı } */
  features: Record<string, Record<string, number>>;
};

// Yetki kontrolü veritabanında yapılır (is_admin).
export async function fetchAdminUsage(): Promise<AdminUsage> {
  const { data, error } = await supabase.rpc('admin_usage_insights');
  if (error) throw error;
  return data as AdminUsage;
}

export const fetchAdminUserDetail = (userId: string) =>
  invokeAdmin<AdminUserDetailResponse>({ action: 'user_detail', user_id: userId });

export async function sendAdminBroadcast(input: {
  title: string;
  message: string;
  target?: string;
  severity?: 'info' | 'warning' | 'critical';
  audience?: 'all' | 'plan' | 'crop' | 'selected' | 'no_field';
  plan?: string;
  crop?: string;
  user_ids?: string[];
}) {
  return invokeAdmin<{
    ok: boolean;
    recipients: number;
    reachable_users?: number;
    push_sent: number;
    push_failed: number;
    push_available: boolean;
  }>({ action: 'broadcast', ...input });
}

export const fetchAdminAudit = (limit = 80) =>
  invokeAdmin<{ ok: boolean; rows: AdminAuditRow[] }>({ action: 'audit_list', limit });
