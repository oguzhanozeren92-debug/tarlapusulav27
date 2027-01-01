-- Admin özeti: yalnız toplu sayılar döner; kimlik, e-posta veya kullanıcı id'si içermez.
-- 3 kişiden az olan il/ilçe/ürün satırları "Diğer" altında birleştirilir. Admin hesapları sayılmaz.
create or replace function public.admin_anonymous_insights()
returns jsonb language sql stable security definer set search_path = '' as $$
with u as (
  select a.id, a.created_at,
    greatest(a.last_sign_in_at, p.last_active_at,
      (select max(g.created_at) from public.gamification_transactions g where g.user_id = a.id and g.rule_key = 'DAILY_LOGIN')) as seen
  from auth.users a left join public.profiles p on p.id = a.id
  where not exists (select 1 from public.admin_users x where x.user_id = a.id)
),
f as (
  select f.user_id, coalesce(f.area_decare, 0) as da,
    coalesce(nullif(btrim(f.city), ''), 'Belirtilmemiş') as city,
    coalesce(nullif(btrim(f.city), ''), 'Belirtilmemiş') || coalesce(' / ' || nullif(btrim(f.district), ''), '') as district,
    coalesce(nullif(btrim(f.crop), ''), 'Belirtilmemiş') as crop
  from public.fields f join u on u.id = f.user_id
),
dims as (
  select 'city' as dim, city as label, lower(city) as k, user_id, da from f
  union all select 'district', district, lower(district), user_id, da from f
  union all select 'crop', crop, lower(crop), user_id, da from f
),
grouped as (
  select dim, k, max(label) as label, count(distinct user_id) as users from dims group by dim, k
),
final as (
  select d.dim, case when g.users >= 3 then g.label else 'Diğer' end as label,
    count(distinct d.user_id) as users, round(sum(d.da)) as decare
  from dims d join grouped g using (dim, k) group by 1, 2
),
cohort as (
  select u.id,
    exists (select 1 from public.fields x where x.user_id = u.id) as has_field,
    exists (select 1 from public.gamification_transactions g where g.user_id = u.id and g.rule_key = 'DAILY_LOGIN'
      and g.created_at >= u.created_at + interval '7 days' and g.created_at < u.created_at + interval '14 days') as week2
  from u where u.created_at >= now() - interval '90 days' and u.created_at < now() - interval '14 days'
),
feat as (
  select 'Tarla ekleme' as label, user_id from public.fields where created_at > now() - interval '30 days'
  union all select 'PusulaPDF raporu', user_id from public.pusulapdf_jobs where created_at > now() - interval '30 days'
  union all select 'Tarla işlemi kaydı', user_id from public.activities where created_at > now() - interval '30 days'
  union all select 'Fotoğrafla teşhis', user_id from public.ai_image_analysis_jobs where created_at > now() - interval '30 days'
  union all select 'Pusula AI', user_id from public.ai_usage where created_at > now() - interval '30 days'
  union all select 'Görev tamamlama', user_id from public.field_todos where completed_at > now() - interval '30 days'
  union all select 'Hatırlatma', user_id from public.calendar_reminders where created_at > now() - interval '30 days'
  union all select 'Depom', user_id from public.farm_inventory_products where created_at > now() - interval '30 days'
  union all select 'Not alma', user_id from public.field_notes where created_at > now() - interval '30 days'
),
feat_names(label) as (values ('Tarla ekleme'),('PusulaPDF raporu'),('Tarla işlemi kaydı'),('Fotoğrafla teşhis'),('Pusula AI'),('Görev tamamlama'),('Hatırlatma'),('Depom'),('Not alma')),
dev as (
  select distinct on (t.user_id) t.user_id, t.platform, split_part(coalesce(t.app_version, '?'), ' ', 1) as version
  from public.native_push_tokens t join u on u.id = t.user_id
  order by t.user_id, t.last_seen_at desc nulls last
),
bc as (
  select split_part(n.dedupe_key, ':', 3) as k, min(n.title) as title, min(n.created_at) as sent_at,
    count(*) as recipients, count(*) filter (where n.is_read) as read, count(n.push_sent_at) as pushed
  from public.app_notifications n where n.source = 'admin_broadcast' group by 1 having count(*) >= 5
  order by 3 desc limit 5
)
select jsonb_build_object(
  'places', (select coalesce(jsonb_agg(jsonb_build_object('dim', dim, 'label', label, 'users', users, 'decare', decare)
    order by dim, (label = 'Diğer'), users desc, label), '[]') from final),
  'funnel', (select jsonb_build_object('signed_up', count(*), 'has_field', count(*) filter (where has_field), 'week2', count(*) filter (where week2)) from cohort),
  'total', (select count(*) from u),
  'inactive_14d', (select count(*) from u where seen is null or seen < now() - interval '14 days'),
  'features', (select jsonb_agg(jsonb_build_object('label', label, 'users', n) order by n desc, label) from
    (select fn.label, count(distinct u.id) as n from feat_names fn left join feat on feat.label = fn.label left join u on u.id = feat.user_id group by fn.label) s),
  'devices', (select coalesce(jsonb_agg(jsonb_build_object('label', label, 'users', n) order by label desc), '[]') from
    (select case platform when 'ios' then 'iPhone' when 'android' then 'Android' else platform end || ' ' || version as label, count(*) as n from dev group by 1) s),
  'broadcasts', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'sent_at', sent_at, 'recipients', recipients, 'read', read, 'pushed', pushed) order by sent_at desc), '[]') from bc)
);
$$;
revoke all on function public.admin_anonymous_insights() from public, anon, authenticated;
grant execute on function public.admin_anonymous_insights() to service_role;
