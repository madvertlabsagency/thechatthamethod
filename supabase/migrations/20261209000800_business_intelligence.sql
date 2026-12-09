-- Phase 3: business intelligence. Manual metrics, CSV imports, orders, calculations,
-- strategies, tasks, experiments, monitoring rules, insights (alerts + opportunities), briefings.
-- Money is integer minor units of an explicit currency. No customer personal data is stored.

-- ---------- Daily metrics (manual entry or CSV) ----------
create table public.business_metrics_daily (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  day date not null,
  source text not null check (source in ('manual', 'csv')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  revenue_minor bigint check (revenue_minor >= 0),
  orders int check (orders >= 0),
  units int check (units >= 0),
  ad_spend_minor bigint check (ad_spend_minor >= 0),
  refunds_minor bigint check (refunds_minor >= 0),
  refund_count int check (refund_count >= 0),
  cogs_minor bigint check (cogs_minor >= 0),
  shipping_cost_minor bigint check (shipping_cost_minor >= 0),
  sessions int check (sessions >= 0),
  new_customers int check (new_customers >= 0),
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, day, source)
);
create index business_metrics_daily_idx on public.business_metrics_daily (business_id, day desc);
create trigger business_metrics_daily_touch before update on public.business_metrics_daily
  for each row execute function public.touch_updated_at();

-- ---------- Orders (CSV now, Shopify in Phase 4). No names, emails, addresses or phone numbers. ----------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  source text not null check (source in ('csv', 'manual', 'shopify')),
  external_id text not null,
  order_number text,
  ordered_at timestamptz not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null default 0,
  discount_minor bigint not null default 0,
  shipping_minor bigint not null default 0,
  tax_minor bigint not null default 0,
  total_minor bigint not null default 0,
  refunded_minor bigint not null default 0,
  financial_status text,
  fulfillment_status text,       -- unfulfilled | partial | fulfilled
  cancelled_at timestamptz,
  fulfilled_at timestamptz,
  is_repeat_customer boolean,    -- only when the source states it; never inferred from personal data
  source_updated_at timestamptz, -- for out-of-order event handling
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, source, external_id)
);
create index orders_business_time_idx on public.orders (business_id, ordered_at desc);
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  sku text,
  title text not null,
  quantity int not null check (quantity > 0),
  unit_price_minor bigint not null default 0,
  external_id text
);
create index order_lines_order_idx on public.order_lines (order_id);
create index order_lines_business_idx on public.order_lines (business_id);

alter table public.products add column if not exists external_id text;
alter table public.products add column if not exists source text not null default 'manual' check (source in ('manual', 'csv', 'shopify'));
alter table public.products add column if not exists inventory_quantity int;
alter table public.products add column if not exists low_stock_threshold int check (low_stock_threshold >= 0);
alter table public.products add column if not exists updated_at timestamptz not null default now();
create unique index if not exists products_external_idx on public.products (business_id, source, external_id) where external_id is not null;

create table public.data_imports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('metrics', 'orders', 'products')),
  filename text,
  rows_total int not null default 0,
  rows_ok int not null default 0,
  rows_failed int not null default 0,
  errors jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Saved calculator scenarios ----------
create table public.saved_calculations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  tool text not null,
  title text not null check (char_length(title) between 1 and 200),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  inputs jsonb not null,
  outputs jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index saved_calculations_business_idx on public.saved_calculations (business_id, created_at desc);

-- ---------- Strategy Builder ----------
create table public.strategies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  strategy_type text not null,
  title text not null check (char_length(title) between 3 and 200),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  content jsonb not null default '{}'::jsonb,
  generation text not null default 'template' check (generation in ('template', 'ai')),
  principle_version_ids uuid[] not null default '{}',
  review_date date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index strategies_business_idx on public.strategies (business_id, updated_at desc);
create trigger strategies_touch before update on public.strategies for each row execute function public.touch_updated_at();

-- ---------- Action Center ----------
create table public.action_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 300),
  detail text,
  due_date date,
  status text not null default 'open' check (status in ('open', 'done', 'dropped')),
  source_type text check (source_type in ('strategy', 'insight', 'briefing', 'decision', 'manual')),
  source_id uuid,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index action_items_business_idx on public.action_items (business_id, status, due_date);

-- ---------- Experiments ----------
create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 200),
  hypothesis text not null default '',
  metric text,
  baseline text,
  target text,
  start_date date,
  end_date date,
  status text not null default 'planned' check (status in ('planned', 'running', 'completed', 'abandoned')),
  outcome text check (outcome in ('win', 'loss', 'inconclusive')),
  result_notes text,
  learnings text,
  source_type text check (source_type in ('strategy', 'insight', 'decision', 'manual')),
  source_id uuid,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index experiments_business_idx on public.experiments (business_id, status);
create trigger experiments_touch before update on public.experiments for each row execute function public.touch_updated_at();

-- ---------- Monitoring rules ----------
create table public.monitoring_rules (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  rule_key text not null,
  enabled boolean not null default true,
  params jsonb not null default '{}'::jsonb,
  cooldown_hours int not null default 24 check (cooldown_hours between 1 and 720),
  updated_at timestamptz not null default now(),
  unique (business_id, rule_key)
);

-- ---------- Insights: monitoring alerts and opportunities ----------
create table public.insights (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('alert', 'opportunity')),
  rule_key text not null,
  category text,
  title text not null,
  what_happened text not null,
  occurred_on date,
  evidence jsonb not null default '[]'::jsonb,  -- [{label, value, period, source}]
  why_it_matters text not null default '',
  principle_version_id uuid references public.principle_versions (id) on delete set null,
  investigation text,
  recommended_action text,
  urgency text not null default 'medium' check (urgency in ('low', 'medium', 'high', 'critical')),
  effort text check (effort in ('low', 'medium', 'high')),
  potential_impact text,
  evidence_quality text check (evidence_quality in ('strong', 'moderate', 'limited')),
  suggested_experiment text,
  success_metrics text[] not null default '{}',
  data_as_of timestamptz,
  fingerprint text not null,
  status text not null default 'open' check (status in ('open', 'dismissed', 'snoozed', 'resolved')),
  snoozed_until timestamptz,
  feedback text check (feedback in ('helpful', 'not_helpful', 'wrong')),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (business_id, fingerprint)
);
create index insights_business_idx on public.insights (business_id, kind, status, created_at desc);

-- ---------- Daily briefings ----------
create table public.briefings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  for_date date not null,
  timezone text not null,
  content jsonb not null,
  generation text not null default 'deterministic' check (generation in ('deterministic', 'ai')),
  created_at timestamptz not null default now(),
  unique (business_id, for_date)
);

alter table public.user_preferences add column if not exists timezone text not null default 'Asia/Karachi';
alter table public.user_preferences add column if not exists briefing_hour int not null default 8 check (briefing_hour between 0 and 23);
alter table public.user_preferences add column if not exists briefing_email boolean not null default false;

-- ---------- RLS: tenant data, readable by business members, writable by org writers ----------
do $$
declare t text;
begin
  foreach t in array array['business_metrics_daily','orders','order_lines','data_imports','saved_calculations',
    'strategies','action_items','experiments','monitoring_rules','insights','briefings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_access_business(business_id))', t || '_read', t);
  end loop;
  foreach t in array array['business_metrics_daily','orders','order_lines','saved_calculations','strategies',
    'action_items','experiments','monitoring_rules'] loop
    execute format('create policy %I on public.%I for all to authenticated using (public.can_write_business(business_id)) with check (public.can_write_business(business_id))', t || '_write', t);
  end loop;
end $$;

-- Shopify-sourced orders are written only by the server (service role).
create policy orders_no_shopify_insert on public.orders as restrictive for insert to authenticated with check (source <> 'shopify');
create policy orders_no_shopify_update on public.orders as restrictive for update to authenticated using (source <> 'shopify');

-- Insights and briefings are produced by the engine (service role); users may only triage insights.
revoke insert, update, delete on public.insights from authenticated;
grant update (status, snoozed_until, feedback) on public.insights to authenticated;
create policy insights_triage on public.insights for update to authenticated
  using (public.can_access_business(business_id)) with check (public.can_access_business(business_id));
revoke insert, update, delete on public.briefings from authenticated;
revoke insert, update, delete on public.data_imports from authenticated;
