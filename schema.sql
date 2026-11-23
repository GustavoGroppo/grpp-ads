-- ============================================================================
-- Agency OS — Schema SQL Inicial (Supabase / PostgreSQL)
-- ============================================================================
-- Execute este script no SQL Editor do seu projeto Supabase.
-- Ele cria todas as tabelas principais, constraints, índices e o bucket
-- de Storage para logos, criativos e PDFs.
-- ============================================================================

-- Habilita extensão para geração de UUIDs (caso ainda não esteja ativa)
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. Tabela: clients
-- ============================================================================
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  niche text not null default '',
  monthly_fee numeric(12, 2) not null default 0,
  billing_day integer not null default 10 check (billing_day between 1 and 31),
  status text not null default 'ativo' check (status in ('ativo', 'pausado', 'cancelado')),
  website_url text not null default '',
  google_ads_id text not null default '',
  ga4_property_id text not null default '',
  meta_ads_id text not null default '',
  brand_colors jsonb not null default '{"primary": "#3b82f6", "secondary": "#18181b", "accent": "#f4f4f5"}'::jsonb,
  tone_of_voice text not null default '',
  logo_url text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_clients_status on public.clients (status);
create index if not exists idx_clients_billing_day on public.clients (billing_day);

-- ============================================================================
-- 2. Tabela: prospects
-- ============================================================================
create table if not exists public.prospects (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  niche text not null default '',
  city text not null default '',
  phone text not null default '',
  website_url text not null default '',
  google_rating numeric(2, 1),
  reviews_count integer not null default 0,
  stage text not null default 'novo' check (
    stage in ('novo', 'contato_feito', 'reuniao', 'proposta', 'fechado', 'perdido')
  ),
  audit_notes text not null default '',
  converted_client_id uuid references public.clients(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_prospects_stage on public.prospects (stage);
create index if not exists idx_prospects_created_at on public.prospects (created_at desc);

-- ============================================================================
-- 3. Tabela: metrics_snapshots
-- ============================================================================
create table if not exists public.metrics_snapshots (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  source text not null check (source in ('google_ads', 'ga4', 'meta_ads')),
  spend numeric(12, 2) not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  conversions numeric(10, 2) not null default 0,
  cpc numeric(10, 4) not null default 0,
  roas numeric(10, 2) not null default 0,
  sessions integer not null default 0,
  raw_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_metrics_client_period
  on public.metrics_snapshots (client_id, period_start desc);

-- ============================================================================
-- 4. Tabela: reports
-- ============================================================================
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  period_label text not null,
  ai_summary text not null default '',
  pdf_url text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_reports_client_created
  on public.reports (client_id, created_at desc);

-- ============================================================================
-- 5. Tabela: creatives
-- ============================================================================
create table if not exists public.creatives (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  type text not null check (type in ('image', 'video')),
  format text not null check (format in ('feed', 'stories_reels')),
  prompt_used text not null default '',
  asset_url text not null default '',
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create index if not exists idx_creatives_client_created
  on public.creatives (client_id, created_at desc);

-- ============================================================================
-- 6. Supabase Storage Bucket (Logos, Criativos e PDFs)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('agency-assets', 'agency-assets', true)
on conflict (id) do nothing;

-- Políticas permissivas para uso interno single-user/admin.
-- IMPORTANTE: Caso habilite RLS nas tabelas acima ou exponha a aplicação
-- na internet, adicione políticas vinculadas a auth.uid() / Supabase Auth.
create policy "Public read access for agency-assets"
  on storage.objects for select
  using (bucket_id = 'agency-assets');

create policy "Allow upload to agency-assets"
  on storage.objects for insert
  with check (bucket_id = 'agency-assets');

create policy "Allow update in agency-assets"
  on storage.objects for update
  using (bucket_id = 'agency-assets');

create policy "Allow delete in agency-assets"
  on storage.objects for delete
  using (bucket_id = 'agency-assets');
