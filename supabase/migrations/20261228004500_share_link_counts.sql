-- Paylaşım linki sayacı: gün + kaynak + telefon + adım başına tek satır. Kişisel bilgi tutulmaz.
create table if not exists private.share_link_counts (
  day date not null default (now() at time zone 'Europe/Istanbul')::date,
  source text not null, platform text not null, action text not null,
  n integer not null default 0,
  primary key (day, source, platform, action)
);

create or replace function public.tp_count_share(p_source text, p_platform text, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_source not in ('whatsapp','instagram','facebook','qr','diger')
    or p_platform not in ('ios','android','bilgisayar') or p_action not in ('acildi','magaza')
    or p_source is null or p_platform is null or p_action is null then return; end if;
  insert into private.share_link_counts as c (day, source, platform, action, n)
  values ((now() at time zone 'Europe/Istanbul')::date, p_source, p_platform, p_action, 1)
  on conflict (day, source, platform, action) do update set n = c.n + 1;
end $$;
revoke all on function public.tp_count_share(text, text, text) from public;
grant execute on function public.tp_count_share(text, text, text) to anon, authenticated;
