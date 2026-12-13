-- Live integrations: Shopify (OAuth + webhooks), Meta Ads (OAuth, read-only), Klaviyo (private read-only key).
-- Tokens are encrypted by the server (AES-256-GCM) before storage and are never readable by browser roles.

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  provider text not null check (provider in ('shopify', 'meta', 'klaviyo')),
  status text not null default 'connected' check (status in ('connected', 'needs_account', 'error', 'disconnected')),
  account_ref text,            -- shop domain, ad account id (act_…), or Klaviyo account id
  account_label text,
  account_currency char(3),
  accounts jsonb not null default '[]'::jsonb,  -- selectable accounts (Meta), names and ids only
  scopes text[] not null default '{}',
  secret_ciphertext text,      -- never granted to authenticated
  token_expires_at timestamptz,
  last_sync_at timestamptz,
  last_sync_summary jsonb,
  last_error text,
  connected_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, provider)
);
create unique index integrations_shop_idx on public.integrations (account_ref) where provider = 'shopify' and status <> 'disconnected';
create trigger integrations_touch before update on public.integrations for each row execute function public.touch_updated_at();
alter table public.integrations enable row level security;
create policy integrations_read on public.integrations for select to authenticated using (public.can_access_business(business_id));
-- No insert/update/delete policies for authenticated: all writes go through server routes (service role) after an explicit check.
revoke all on public.integrations from anon, authenticated;
grant select (id, business_id, provider, status, account_ref, account_label, account_currency, accounts, scopes, token_expires_at,
  last_sync_at, last_sync_summary, last_error, connected_by, created_at, updated_at) on public.integrations to authenticated;
grant all on public.integrations to service_role;

create table public.oauth_states (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  provider text not null check (provider in ('shopify', 'meta')),
  shop text,
  created_at timestamptz not null default now()
);
alter table public.oauth_states enable row level security;  -- no policies: service role only
revoke all on public.oauth_states from anon, authenticated;
grant all on public.oauth_states to service_role;

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  delivery_id text not null,
  topic text not null,
  shop text,
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, delivery_id)
);
alter table public.webhook_events enable row level security;  -- service role only
revoke all on public.webhook_events from anon, authenticated;
grant all on public.webhook_events to service_role;

-- Synced Meta ad sets live next to manual ones; synced rows are refreshed on every sync.
alter table public.meta_ad_sets add column source text not null default 'manual' check (source in ('manual', 'meta'));
alter table public.meta_ad_sets add column external_id text;
alter table public.meta_ad_sets add column spend_7d numeric(12,2);
alter table public.meta_ad_sets add column synced_at timestamptz;
-- Full unique constraints (NULLs stay distinct) so upserts can target them.
alter table public.meta_ad_sets add constraint meta_ad_sets_external_key unique (business_id, external_id);
drop index if exists public.products_external_idx;
alter table public.products add constraint products_external_key unique (business_id, source, external_id);
alter table public.meta_ad_sets drop constraint meta_excludes_valid;
alter table public.meta_ad_sets add constraint meta_excludes_valid check (excludes <@ array['view_content','add_to_cart','engagers','purchasers','customer_list','other']::text[]);

-- Email flows (Klaviyo), names and states only.
create table public.email_flows (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  provider text not null default 'klaviyo',
  external_id text not null,
  name text not null,
  status text,
  trigger_type text,
  archived boolean not null default false,
  source_updated_at timestamptz,
  synced_at timestamptz not null default now(),
  unique (business_id, provider, external_id)
);
alter table public.email_flows enable row level security;
create policy email_flows_read on public.email_flows for select to authenticated using (public.can_access_business(business_id));
revoke all on public.email_flows from anon, authenticated;
grant select on public.email_flows to authenticated;
grant all on public.email_flows to service_role;

alter table public.user_preferences add column if not exists briefing_email_last_sent date;
