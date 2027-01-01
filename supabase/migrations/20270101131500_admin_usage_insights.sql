-- Admin paneli için tek çağrı: isimsiz özet + kişi başına son 30 gün özellik sayıları.
-- Yalnız admin_users üyeleri çalıştırabilir.
create or replace function public.admin_usage_insights()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Admin yetkisi gerekli.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'insights', public.admin_anonymous_insights(),
    'features', (
      with e as (
        select 'field' as kind, user_id from public.fields where created_at > now() - interval '30 days'
        union all select 'pdf', user_id from public.pusulapdf_jobs where created_at > now() - interval '30 days'
        union all select 'photo_ai', user_id from public.ai_image_analysis_jobs where created_at > now() - interval '30 days'
        union all select 'pusula_ai', user_id from public.ai_usage where created_at > now() - interval '30 days'
        union all select 'activity', user_id from public.activities where created_at > now() - interval '30 days'
        union all select 'todo', user_id from public.field_todos where completed_at > now() - interval '30 days'
        union all select 'reminder', user_id from public.calendar_reminders where created_at > now() - interval '30 days'
        union all select 'inventory', user_id from public.farm_inventory_products where created_at > now() - interval '30 days'
        union all select 'note', user_id from public.field_notes where created_at > now() - interval '30 days'
        union all select 'observation', user_id from public.field_observation_photos where created_at > now() - interval '30 days'
        union all select 'ad', user_id from public.ad_reward_claims where created_at > now() - interval '30 days'
        union all select 'issue', user_id from public.app_issue_reports where created_at > now() - interval '30 days'
      ),
      c as (select user_id, kind, count(*) as n from e where user_id is not null group by user_id, kind),
      p as (select user_id, jsonb_object_agg(kind, n) as kinds from c group by user_id)
      select coalesce(jsonb_object_agg(user_id::text, kinds), '{}'::jsonb) from p
    )
  );
end $$;
revoke all on function public.admin_usage_insights() from public, anon;
grant execute on function public.admin_usage_insights() to authenticated;
