-- Sınırsız tarla ekleme hakkı olan hesaplar (kullanıcı kayıtları burada tutulmaz).
create table if not exists public.field_unlimited_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.field_unlimited_users enable row level security;
revoke all on public.field_unlimited_users from anon, authenticated;
comment on table public.field_unlimited_users is 'Users allowed to add unlimited fields regardless of Pusula points. Server-only; read by tp_get_gamification_state.';

create or replace function public.tp_get_gamification_state()
returns table(points bigint, lifetime_points bigint, unlocked_fields integer, next_field_number integer, next_threshold integer, remaining_to_next bigint, progress_percent integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user uuid := auth.uid();
  v_points bigint := 0;
  v_lifetime bigint := 0;
  v_unlocked integer := 1;
  v_next_field integer := null;
  v_next_threshold integer := null;
begin
  if v_user is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.user_gamification (user_id)
  values (v_user)
  on conflict (user_id) do nothing;

  select ug.points, ug.lifetime_points
  into v_points, v_lifetime
  from public.user_gamification ug
  where ug.user_id = v_user;

  -- Unlimited accounts: no next threshold, effectively no field limit.
  if exists (select 1 from public.field_unlimited_users fu where fu.user_id = v_user) then
    return query select v_points, v_lifetime, 9999, null::integer, null::integer, 0::bigint, 100;
    return;
  end if;

  select coalesce(max(t.field_number), 1)
  into v_unlocked
  from public.gamification_field_thresholds t
  where t.active = true
    and t.required_points <= v_points;

  select t.field_number, t.required_points
  into v_next_field, v_next_threshold
  from public.gamification_field_thresholds t
  where t.active = true
    and t.required_points > v_points
  order by t.required_points asc
  limit 1;

  return query
  select
    v_points,
    v_lifetime,
    v_unlocked,
    v_next_field,
    v_next_threshold,
    case
      when v_next_threshold is null then 0
      else greatest(v_next_threshold::bigint - v_points, 0)
    end,
    case
      when v_next_threshold is null then 100
      when v_next_threshold <= 0 then 100
      else least(100, greatest(0, round((v_points::numeric / v_next_threshold::numeric) * 100)::integer))
    end;
end;
$function$;
