-- Apply through the canonical Supabase migration workflow. No inventory seed.
create table if not exists public.domy_agent_tasks (
  id uuid primary key default gen_random_uuid(),
  task_type text not null default 'property_discovery' check (task_type = 'property_discovery'),
  prompt text not null check (char_length(prompt) between 15 and 2000),
  target_count integer not null check (target_count between 1 and 50),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'partial', 'failed')),
  attempts integer not null default 0,
  worker_id text,
  scheduled_key text unique,
  lease_until timestamptz,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists domy_agent_tasks_queue_idx
  on public.domy_agent_tasks (status, created_at);

alter table public.domy_agent_tasks add column if not exists scheduled_key text;
create unique index if not exists domy_agent_tasks_scheduled_key_idx
  on public.domy_agent_tasks (scheduled_key);

create table if not exists public.domy_agent_daily_config (
  id integer primary key check (id = 1),
  enabled boolean not null default false,
  prompt text not null default 'Trova immobili in vendita adatti a DOMY nelle fonti autorizzate',
  target_count integer not null default 20 check (target_count between 1 and 50),
  hour_local integer not null default 9 check (hour_local between 0 and 23),
  updated_at timestamptz not null default now(),
  check (char_length(prompt) between 15 and 2000)
);

insert into public.domy_agent_daily_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.domy_agent_approved_sources (
  domain text primary key,
  permission_url text not null,
  permission_note text not null default '',
  can_republish_text boolean not null default false,
  can_republish_photos boolean not null default false,
  enabled boolean not null default false,
  added_at timestamptz not null default now(),
  check (domain ~ '^[a-z0-9.-]+$'),
  check (permission_url ~ '^https://')
);

alter table public.domy_listing_candidates
  add column if not exists agent_task_id uuid references public.domy_agent_tasks(id);

alter table public.domy_listing_candidates
  add column if not exists source_permission_url text;

create index if not exists domy_listing_candidates_agent_task_idx
  on public.domy_listing_candidates (agent_task_id);

alter table public.domy_agent_tasks enable row level security;
alter table public.domy_agent_daily_config enable row level security;
alter table public.domy_agent_approved_sources enable row level security;
revoke all on public.domy_agent_tasks from anon, authenticated;
revoke all on public.domy_agent_daily_config from anon, authenticated;
revoke all on public.domy_agent_approved_sources from anon, authenticated;

create or replace function public.claim_domy_agent_task(p_worker_id text)
returns setof public.domy_agent_tasks
language plpgsql security definer set search_path = public
as $$
begin
  if p_worker_id is null or char_length(p_worker_id) not between 1 and 100 then
    raise exception 'Invalid worker ID';
  end if;
  update public.domy_agent_tasks
    set status = 'failed', finished_at = now(), lease_until = null,
        result = jsonb_build_object('errors', jsonb_build_array('Worker lease expired after three attempts'))
    where status = 'running' and lease_until < now() and attempts >= 3;
  return query
    update public.domy_agent_tasks t
    set status = 'running', worker_id = p_worker_id,
        attempts = attempts + 1, started_at = now(),
        lease_until = now() + interval '2 hours'
    where t.id = (
      select q.id from public.domy_agent_tasks q
      where q.status = 'queued'
         or (q.status = 'running' and q.lease_until < now() and q.attempts < 3)
      order by q.created_at
      for update skip locked limit 1
    )
    returning t.*;
end;
$$;

revoke all on function public.claim_domy_agent_task(text) from public, anon, authenticated;
grant execute on function public.claim_domy_agent_task(text) to service_role;
