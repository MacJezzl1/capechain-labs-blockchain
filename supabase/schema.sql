-- CapeChain Showcase Blockchain — Supabase Postgres Schema
-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard)

create table if not exists public.capechain_blocks (
  index integer primary key,
  timestamp bigint not null,
  prev_hash text not null,
  merkle_root text not null,
  nonce bigint not null,
  difficulty integer not null,
  hash text not null unique,
  txs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.capechain_mempool (
  id text primary key,
  tx jsonb not null,
  fee bigint not null default 0,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (public read, service_role write via Next.js API routes)
alter table public.capechain_blocks enable row level security;
alter table public.capechain_mempool enable row level security;

drop policy if exists "Public read blocks" on public.capechain_blocks;
create policy "Public read blocks"
  on public.capechain_blocks for select
  using (true);

drop policy if exists "Public read mempool" on public.capechain_mempool;
create policy "Public read mempool"
  on public.capechain_mempool for select
  using (true);

-- Enable Supabase Realtime for live block & mempool updates in the browser (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'capechain_blocks'
  ) then
    alter publication supabase_realtime add table public.capechain_blocks;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'capechain_mempool'
  ) then
    alter publication supabase_realtime add table public.capechain_mempool;
  end if;
end $$;
