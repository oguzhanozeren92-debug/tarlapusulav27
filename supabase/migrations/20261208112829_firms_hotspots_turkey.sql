-- NASA FIRMS (VIIRS) aktif yangın noktaları, yalnız Türkiye kutusu.
-- Kamuya açık veri: giriş yapmış kullanıcılar okuyabilir, yalnız sunucu yazar.
create table if not exists public.firms_hotspots (
  id text primary key,
  latitude double precision not null,
  longitude double precision not null,
  acquired_at timestamptz not null,
  satellite text not null,
  confidence text,
  frp double precision,
  daynight text,
  fetched_at timestamptz not null default now()
);
create index if not exists firms_hotspots_acquired_idx on public.firms_hotspots (acquired_at desc);
create index if not exists firms_hotspots_latlon_idx on public.firms_hotspots (latitude, longitude);
alter table public.firms_hotspots enable row level security;
revoke all on public.firms_hotspots from public, anon;
grant select on public.firms_hotspots to authenticated;
grant select, insert, update, delete on public.firms_hotspots to service_role;
drop policy if exists firms_hotspots_read on public.firms_hotspots;
create policy firms_hotspots_read on public.firms_hotspots for select to authenticated using (true);
comment on table public.firms_hotspots is 'NASA FIRMS VIIRS active fire detections inside Turkey bbox; refreshed by satellite-ndvi-timeseries cron route.';
