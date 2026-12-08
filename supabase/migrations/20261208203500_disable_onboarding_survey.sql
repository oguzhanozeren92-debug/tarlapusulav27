-- Başlangıç anketi kaldırıldı (kullanıcı kararı, 8 Aralık 2026): kimseye sorulmaz.
-- Yeni hesaplar anketi tamamlanmış sayılır; böylece mağazadaki eski uygulama sürümleri de anketi göstermez.
alter table public.profiles alter column onboarding_completed set default true;
update public.profiles set onboarding_completed = true where coalesce(onboarding_completed, false) = false;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, username, full_name, onboarding_completed)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    true
  )
  on conflict (id) do update
  set
    username = coalesce(excluded.username, public.profiles.username),
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    updated_at = now();
  return new;
end;
$function$;
