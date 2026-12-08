-- AlphaEarth (Google) yıllık uydu parmak izi dosyalarının Türkiye dizini ve tarla başına özet vektörler.
create table if not exists public.aef_tiles (
  path text primary key,
  year int not null,
  utm_zone text not null,
  crs text,
  utm_west double precision not null,
  utm_south double precision not null,
  utm_east double precision not null,
  utm_north double precision not null,
  wgs84_west double precision,
  wgs84_south double precision,
  wgs84_east double precision,
  wgs84_north double precision
);
create index if not exists aef_tiles_lookup_idx on public.aef_tiles (year, utm_zone);
alter table public.aef_tiles enable row level security;
revoke all on public.aef_tiles from public, anon, authenticated;
grant select, insert, update, delete on public.aef_tiles to service_role;

create table if not exists public.field_embeddings (
  field_id uuid not null references public.fields(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  year int not null,
  vector real[] not null,
  pixel_count int not null,
  crop text,
  computed_at timestamptz not null default now(),
  primary key (field_id, year)
);
create index if not exists field_embeddings_year_idx on public.field_embeddings (year);
alter table public.field_embeddings enable row level security;
revoke all on public.field_embeddings from public, anon, authenticated;
grant select, insert, update, delete on public.field_embeddings to service_role;
comment on table public.field_embeddings is 'AlphaEarth Foundations Satellite Embedding (CC-BY 4.0, Google/Google DeepMind) field-mean vectors; server-only.';
