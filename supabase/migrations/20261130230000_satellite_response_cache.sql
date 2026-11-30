-- Copernicus kotasını korumak için uydu edge function yanıt önbelleği.
-- satellite-field-analysis, satellite-ndvi-timeseries, sentinel1-radar ve
-- field-satellite-fusion bu tabloyu yalnız service role ile okur/yazar.
create table if not exists public.satellite_response_cache (
  cache_key text primary key,
  function_slug text not null,
  user_id text not null,
  payload jsonb not null,
  fresh_until timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists satellite_response_cache_slug_idx
  on public.satellite_response_cache (function_slug, created_at desc);

alter table public.satellite_response_cache enable row level security;

comment on table public.satellite_response_cache is
  'Server-only cache of Copernicus-backed edge function responses. Fresh hits skip Copernicus; stale rows are served when Copernicus quota/rate limit fails. Service role only.';
