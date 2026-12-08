-- Bildirim seyreltme: aynı kullanıcıya aynı gün (Türkiye saati) aynı tür + aynı başlıkta
-- yalnız İLK bildirim telefona (push) gider. Sonrakiler uygulama içinde görünür ama push atılmaz.
-- Örn. 3 tarlası olan çiftçiye 3 ayrı "Günlük Hava Durumu" bildirimi gitmez.
create or replace function public.app_notifications_push_once_per_day()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.push_eligible is true and new.user_id is not null then
    if exists (
      select 1 from public.app_notifications n
      where n.user_id = new.user_id
        and n.kind = new.kind
        and n.title = new.title
        and n.push_eligible is true
        and n.created_at > now() - interval '30 hours'
        and (n.created_at at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date
    ) then
      new.push_eligible := false;
      new.push_critical := false;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists app_notifications_push_once_per_day on public.app_notifications;
create trigger app_notifications_push_once_per_day
  before insert on public.app_notifications
  for each row execute function public.app_notifications_push_once_per_day();
revoke execute on function public.app_notifications_push_once_per_day() from public, anon, authenticated;
