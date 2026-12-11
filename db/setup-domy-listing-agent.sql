-- Run through the canonical production database workflow before enabling DOMY discovery.
-- Service-role access only: candidates are never exposed to public clients.

create table if not exists public.domy_listing_agent_config (
  id integer primary key check (id = 1),
  enabled boolean not null default true,
  regions text[] not null default array['Toscana', 'Lazio', 'Abruzzo', 'Campania', 'Puglia'],
  max_price_eur integer not null default 160000 check (max_price_eur between 10000 and 1000000),
  region_preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.domy_listing_agent_config
  add column if not exists region_preferences jsonb not null default '{}'::jsonb;

insert into public.domy_listing_agent_config (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.domy_listing_candidates (
  id uuid primary key default gen_random_uuid(),
  source_url text not null unique,
  region text not null,
  region_verified boolean not null default false,
  title_it text not null default '',
  price_eur integer,
  source_excerpt text not null default '',
  search_provider text not null default 'tavily',
  source_state text not null default 'unverified' check (source_state in ('active', 'blocked', 'unverified')),
  source_http_status integer,
  review_status text not null default 'pending' check (review_status in ('pending', 'rejected', 'published')),
  first_seen_at timestamptz not null default now(),
  reviewed_at timestamptz,
  published_property_id text
);

create index if not exists domy_listing_candidates_review_idx
  on public.domy_listing_candidates (review_status, first_seen_at desc);

create table if not exists public.domy_listing_agent_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'partial', 'error')),
  searches integer not null default 0,
  direct_results integer not null default 0,
  candidates_created integer not null default 0,
  region_results jsonb not null default '{}'::jsonb,
  errors jsonb not null default '[]'::jsonb
);

alter table public.domy_listing_agent_runs
  add column if not exists region_results jsonb not null default '{}'::jsonb;

create index if not exists domy_listing_agent_runs_started_idx
  on public.domy_listing_agent_runs (started_at desc);

alter table public.domy_listing_agent_config enable row level security;
alter table public.domy_listing_candidates enable row level security;
alter table public.domy_listing_agent_runs enable row level security;

revoke all on public.domy_listing_agent_config from anon, authenticated;
revoke all on public.domy_listing_candidates from anon, authenticated;
revoke all on public.domy_listing_agent_runs from anon, authenticated;
