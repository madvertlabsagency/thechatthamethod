-- =====================================================================
-- Businesses, conversations & memory, platform operations, usage controls
-- =====================================================================

-- ---------- Businesses (tenant-private) ----------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  brand_name text not null check (char_length(brand_name) between 1 and 120),
  website text,
  industry text,
  product_category text,
  country text,
  target_markets text[] not null default '{}',
  business_model text,
  business_stage text check (business_stage in ('idea', 'pre_launch', 'launched', 'growing', 'scaling', 'mature')),
  products_summary text,
  target_audience text,
  objectives text,
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  -- Money is stored in integer minor units of `currency`.
  monthly_revenue_target_minor bigint check (monthly_revenue_target_minor >= 0),
  monthly_marketing_budget_minor bigint check (monthly_marketing_budget_minor >= 0),
  average_order_value_minor bigint check (average_order_value_minor >= 0),
  avg_product_cost_minor bigint check (avg_product_cost_minor >= 0),
  avg_shipping_cost_minor bigint check (avg_shipping_cost_minor >= 0),
  payment_processing_pct numeric(5,2) check (payment_processing_pct between 0 and 100),
  return_rate_pct numeric(5,2) check (return_rate_pct between 0 and 100),
  refund_rate_pct numeric(5,2) check (refund_rate_pct between 0 and 100),
  inventory_notes text,
  team_summary text,
  current_problems text,
  competitors text[] not null default '{}',
  marketing_channels text[] not null default '{}',
  is_demo boolean not null default false,  -- fictional demo data, always labelled in UI
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index businesses_org_idx on public.businesses (organization_id);
create trigger businesses_touch before update on public.businesses
  for each row execute function public.touch_updated_at();

create table public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member', 'viewer')),
  primary key (business_id, user_id)
);

create table public.business_goals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null,
  metric text,
  target_value numeric,
  due_date date,
  status text not null default 'active' check (status in ('active', 'achieved', 'dropped')),
  created_at timestamptz not null default now()
);
create index business_goals_business_idx on public.business_goals (business_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  sku text,
  currency char(3) not null default 'USD',
  price_minor bigint check (price_minor >= 0),
  unit_cost_minor bigint check (unit_cost_minor >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index products_business_idx on public.products (business_id);

create or replace function public.can_access_business(b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses x where x.id = b and public.is_org_member(x.organization_id));
$$;
create or replace function public.can_write_business(b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses x where x.id = b and public.can_write_org(x.organization_id));
$$;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_goals enable row level security;
alter table public.products enable row level security;

-- NOTE: platform admins intentionally get NO access here. Support access is a separate,
-- consented, expiring mechanism (Phase 5).
create policy businesses_read on public.businesses for select to authenticated using (public.is_org_member(organization_id));
create policy businesses_insert on public.businesses for insert to authenticated
  with check (public.can_write_org(organization_id) and created_by = (select auth.uid()));
create policy businesses_update on public.businesses for update to authenticated
  using (public.can_write_org(organization_id)) with check (public.can_write_org(organization_id));
create policy businesses_delete on public.businesses for delete to authenticated using (public.can_admin_org(organization_id));

create policy business_members_rw on public.business_members for all to authenticated
  using (public.can_access_business(business_id)) with check (public.can_write_business(business_id));
create policy business_goals_read on public.business_goals for select to authenticated using (public.can_access_business(business_id));
create policy business_goals_write on public.business_goals for all to authenticated
  using (public.can_write_business(business_id)) with check (public.can_write_business(business_id));
create policy products_read on public.products for select to authenticated using (public.can_access_business(business_id));
create policy products_write on public.products for all to authenticated
  using (public.can_write_business(business_id)) with check (public.can_write_business(business_id));

-- ---------- Conversations & memory (private to the user, scoped to org/business) ----------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete set null,
  title text not null default 'New conversation',
  mode text not null default 'auto',
  kind text not null default 'mentor' check (kind in ('mentor', 'debate', 'decision', 'teach')),
  is_saved boolean not null default false,
  message_count int not null default 0,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_user_idx on public.conversations (user_id, last_message_at desc nulls last);
create trigger conversations_touch before update on public.conversations
  for each row execute function public.touch_updated_at();

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  generation_mode text check (generation_mode in ('ai', 'retrieval_only', 'budget_fallback', 'error')),
  model text,
  metadata jsonb not null default '{}'::jsonb,
  input_tokens int, output_tokens int,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.message_citations (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  marker text not null,                 -- e.g. "P1", "S2", "B1"
  label text not null check (label in (
    'approved_principle', 'documented_experience', 'business_data',
    'ai_interpretation', 'external_research', 'hypothetical_example', 'source_excerpt')),
  principle_version_id uuid references public.principle_versions (id) on delete set null,
  source_id uuid references public.knowledge_sources (id) on delete set null,
  chunk_id uuid references public.source_chunks (id) on delete set null,
  business_id uuid references public.businesses (id) on delete set null,
  title text not null,
  reference text,
  excerpt text,
  score real,
  created_at timestamptz not null default now()
);
create index message_citations_message_idx on public.message_citations (message_id);

create table public.conversation_summaries (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  summary text not null,
  covers_until_message_id uuid references public.messages (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.conversation_feedback (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating text not null check (rating in ('helpful', 'not_helpful', 'inaccurate')),
  comment text,
  created_at timestamptz not null default now(),
  unique (message_id, user_id)
);
create table public.user_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete cascade,
  content text not null,
  source_message_id uuid references public.messages (id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function public.owns_conversation(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations x where x.id = c and x.user_id = (select auth.uid()));
$$;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_citations enable row level security;
alter table public.conversation_summaries enable row level security;
alter table public.conversation_feedback enable row level security;
alter table public.user_memories enable row level security;

create policy conversations_own on public.conversations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_org_member(organization_id)
              and (business_id is null or public.can_access_business(business_id)));
create policy messages_own on public.messages for select to authenticated using (public.owns_conversation(conversation_id));
create policy message_citations_own on public.message_citations for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.owns_conversation(m.conversation_id)));
create policy conversation_summaries_own on public.conversation_summaries for select to authenticated using (public.owns_conversation(conversation_id));
create policy feedback_own on public.conversation_feedback for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy memories_own on public.user_memories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- messages/citations are written by the server (service role) after authorization checks.

-- ---------- Platform operations ----------
create table public.feature_flags (
  key text primary key,
  enabled boolean not null default false,
  description text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create table public.system_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id uuid,
  organization_id uuid references public.organizations (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  request_id text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create table public.system_jobs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status public.job_status not null,
  detail jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index system_jobs_name_idx on public.system_jobs (name, started_at desc);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create table public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null check (scope in ('account', 'business', 'conversations', 'memories')),
  target_id uuid,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create table public.subscription_entitlements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  plan text not null default 'private_beta',
  limits jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- AI usage & spending controls ----------
-- Prices are configured, not hard-coded: USD per 1M tokens / per unit.
create table public.ai_model_pricing (
  model text primary key,
  provider text not null,
  input_per_mtok_usd numeric(12,4) not null default 0,
  output_per_mtok_usd numeric(12,4) not null default 0,
  cache_read_per_mtok_usd numeric(12,4) not null default 0,
  per_unit_usd numeric(12,6) not null default 0,   -- e.g. per audio minute
  unit text,
  updated_at timestamptz not null default now()
);
create table public.budget_limits (
  scope text not null check (scope in ('global_monthly', 'org_daily', 'user_daily')),
  scope_id uuid,                       -- null = default for that scope
  limit_micro_usd bigint not null check (limit_micro_usd >= 0),
  max_requests int,
  updated_at timestamptz not null default now()
);
create unique index budget_limits_scope_key on public.budget_limits (scope, coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table public.usage_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  feature text not null,
  estimated_micro_usd bigint not null check (estimated_micro_usd >= 0),
  status text not null default 'reserved' check (status in ('reserved', 'finalized', 'released')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index usage_reservations_active_idx on public.usage_reservations (status, created_at);
create table public.usage_records (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid references public.usage_reservations (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  feature text not null,        -- chat, embedding, extraction, transcription, tts, ...
  provider text, model text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  units numeric not null default 0,
  cost_micro_usd bigint not null default 0,
  created_at timestamptz not null default now()
);
create index usage_records_created_idx on public.usage_records (created_at);
create index usage_records_user_idx on public.usage_records (user_id, created_at);
create index usage_records_org_idx on public.usage_records (organization_id, created_at);

-- Reserve estimated spend before an expensive call. Serialized with an advisory lock so
-- concurrent requests cannot jointly exceed a limit. Returns the reservation id, or raises
-- 'budget_exceeded:<scope>'.
create or replace function public.reserve_ai_usage(
  p_user uuid, p_org uuid, p_feature text, p_estimated_micro_usd bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  day_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  lim bigint;
  spent bigint;
  rid uuid;
begin
  perform pg_advisory_xact_lock(hashtext('ai_budget'));
  -- expire stale reservations
  update public.usage_reservations set status = 'released'
    where status = 'reserved' and expires_at < now();

  -- global monthly
  select limit_micro_usd into lim from public.budget_limits where scope = 'global_monthly' and scope_id is null;
  if lim is not null then
    select coalesce(sum(cost_micro_usd), 0) into spent from public.usage_records where created_at >= month_start;
    spent := spent + coalesce((select sum(estimated_micro_usd) from public.usage_reservations where status = 'reserved'), 0);
    if spent + p_estimated_micro_usd > lim then raise exception 'budget_exceeded:global_monthly' using errcode = 'P0001'; end if;
  end if;

  -- organization daily
  if p_org is not null then
    select limit_micro_usd into lim from public.budget_limits
      where scope = 'org_daily' and (scope_id = p_org or scope_id is null) order by scope_id nulls last limit 1;
    if lim is not null then
      select coalesce(sum(cost_micro_usd), 0) into spent from public.usage_records where organization_id = p_org and created_at >= day_start;
      spent := spent + coalesce((select sum(estimated_micro_usd) from public.usage_reservations where status = 'reserved' and organization_id = p_org), 0);
      if spent + p_estimated_micro_usd > lim then raise exception 'budget_exceeded:org_daily' using errcode = 'P0001'; end if;
    end if;
  end if;

  -- user daily
  if p_user is not null then
    select limit_micro_usd into lim from public.budget_limits
      where scope = 'user_daily' and (scope_id = p_user or scope_id is null) order by scope_id nulls last limit 1;
    if lim is not null then
      select coalesce(sum(cost_micro_usd), 0) into spent from public.usage_records where user_id = p_user and created_at >= day_start;
      spent := spent + coalesce((select sum(estimated_micro_usd) from public.usage_reservations where status = 'reserved' and user_id = p_user), 0);
      if spent + p_estimated_micro_usd > lim then raise exception 'budget_exceeded:user_daily' using errcode = 'P0001'; end if;
    end if;
  end if;

  insert into public.usage_reservations (user_id, organization_id, feature, estimated_micro_usd)
    values (p_user, p_org, p_feature, p_estimated_micro_usd) returning id into rid;
  return rid;
end $$;

create or replace function public.finalize_ai_usage(
  p_reservation uuid, p_provider text, p_model text, p_input int, p_output int,
  p_cache_read int, p_units numeric, p_cost_micro_usd bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.usage_reservations;
begin
  update public.usage_reservations set status = 'finalized'
    where id = p_reservation and status = 'reserved' returning * into r;
  if not found then
    select * into r from public.usage_reservations where id = p_reservation;
  end if;
  insert into public.usage_records (reservation_id, user_id, organization_id, feature, provider, model,
    input_tokens, output_tokens, cache_read_tokens, units, cost_micro_usd)
  values (p_reservation, r.user_id, r.organization_id, coalesce(r.feature, 'unknown'), p_provider, p_model,
    p_input, p_output, p_cache_read, p_units, p_cost_micro_usd);
end $$;

create or replace function public.release_ai_usage(p_reservation uuid)
returns void language sql security definer set search_path = '' as $$
  update public.usage_reservations set status = 'released' where id = p_reservation and status = 'reserved';
$$;

revoke execute on function public.reserve_ai_usage(uuid, uuid, text, bigint) from public, anon, authenticated;
revoke execute on function public.finalize_ai_usage(uuid, text, text, int, int, int, numeric, bigint) from public, anon, authenticated;
revoke execute on function public.release_ai_usage(uuid) from public, anon, authenticated;

alter table public.feature_flags enable row level security;
alter table public.system_settings enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_jobs enable row level security;
alter table public.notifications enable row level security;
alter table public.deletion_requests enable row level security;
alter table public.subscription_entitlements enable row level security;
alter table public.ai_model_pricing enable row level security;
alter table public.budget_limits enable row level security;
alter table public.usage_reservations enable row level security;
alter table public.usage_records enable row level security;

create policy flags_read on public.feature_flags for select to anon, authenticated using (true);
create policy flags_staff_write on public.feature_flags for update to authenticated
  using (public.has_platform_role(array['platform_owner']::public.platform_role[]))
  with check (public.has_platform_role(array['platform_owner']::public.platform_role[]));
create policy settings_staff on public.system_settings for select to authenticated using (public.is_platform_staff());
create policy settings_owner_write on public.system_settings for all to authenticated
  using (public.has_platform_role(array['platform_owner']::public.platform_role[]))
  with check (public.has_platform_role(array['platform_owner']::public.platform_role[]));
create policy audit_staff_read on public.audit_logs for select to authenticated using (public.is_platform_staff());
create policy system_jobs_staff on public.system_jobs for select to authenticated using (public.is_platform_staff());
create policy notifications_own on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy deletion_own on public.deletion_requests for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy entitlements_member on public.subscription_entitlements for select to authenticated using (public.is_org_member(organization_id));
create policy pricing_staff on public.ai_model_pricing for select to authenticated using (public.is_platform_staff());
create policy pricing_owner_write on public.ai_model_pricing for all to authenticated
  using (public.has_platform_role(array['platform_owner']::public.platform_role[]))
  with check (public.has_platform_role(array['platform_owner']::public.platform_role[]));
create policy budget_staff on public.budget_limits for select to authenticated using (public.is_platform_staff());
create policy budget_owner_write on public.budget_limits for all to authenticated
  using (public.has_platform_role(array['platform_owner']::public.platform_role[]))
  with check (public.has_platform_role(array['platform_owner']::public.platform_role[]));
create policy usage_records_read on public.usage_records for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_staff());
create policy usage_reservations_staff on public.usage_reservations for select to authenticated using (public.is_platform_staff());

-- ---------- Retrieval: hybrid search over APPROVED + PUBLISHED knowledge only ----------
-- Runs as the caller's identity for visibility; security definer so users never need raw
-- table access to sources/chunks. Reciprocal-rank fusion of keyword (FTS + trigram) and
-- vector similarity (when an embedding is supplied).
create or replace function public.search_knowledge(
  query_text text,
  query_embedding extensions.vector(1024) default null,
  match_count int default 8,
  category_filter text default null,
  min_score real default 0.0)
returns table (
  kind text, item_id uuid, principle_id uuid, source_id uuid, code text, title text,
  category text, reference text, content text, score real)
language plpgsql stable security definer set search_path = '' as $$
declare
  q tsquery := websearch_to_tsquery('simple', coalesce(query_text, ''));
  -- OR-ed version for recall on conversational queries
  q_any tsquery;
begin
  select to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' | '))
    into q_any
  from (select distinct lower(w) as w
        from regexp_split_to_table(regexp_replace(coalesce(query_text,''), '[^[:alnum:][:space:]]', ' ', 'g'), '\s+') w
        where char_length(w) >= 3 limit 24) t;

  return query
  with pv as (
    select v.id, v.principle_id, p.original_source_id as src, v.code, v.title, v.category,
           coalesce(p.source_reference, '') as ref,
           concat_ws(E'\n', v.content->>'simplified_explanation', v.content->>'detailed_explanation',
                     'Business reasoning: ' || (v.content->>'business_reasoning')) as body,
           v.fts, v.embedding
    from public.principle_versions v
    join public.principles p on p.published_version_id = v.id
    -- The last published version stays live while an edit is in review; withdrawal or
    -- retirement clears published_version_id and removes it immediately.
    where p.status not in ('withdrawn', 'retired', 'superseded')
      and public.can_read_knowledge(p.visibility, p.category)
      and (category_filter is null or p.category = category_filter)
      and (p.valid_until is null or p.valid_until >= current_date)
  ),
  ch as (
    select c.id, s.id as src, s.title, coalesce(s.source_type, '') as category,
           case when c.page_start is not null then 'p. ' || c.page_start
                when c.timestamp_start_s is not null then 't=' || c.timestamp_start_s || 's'
                else null end as ref,
           c.content as body, c.fts, c.embedding
    from public.source_chunks c
    join public.knowledge_sources s on s.id = c.source_id
    where s.status = 'published'
      and s.rights_status <> 'unknown'
      and public.can_read_knowledge(s.visibility, null)
  ),
  kw as (
    select 'principle'::text as kind, pv.id as item_id, pv.principle_id, pv.src, pv.code, pv.title, pv.category, pv.ref, pv.body,
           (ts_rank(pv.fts, q) * 2 + ts_rank(pv.fts, coalesce(q_any, q)) + extensions.similarity(lower(pv.title), lower(query_text)))::real as s
    from pv where pv.fts @@ q or (q_any is not null and pv.fts @@ q_any)
    union all
    select 'chunk', ch.id, null, ch.src, null, ch.title, ch.category, ch.ref, ch.body,
           (ts_rank(ch.fts, q) * 2 + ts_rank(ch.fts, coalesce(q_any, q)))::real
    from ch where ch.fts @@ q or (q_any is not null and ch.fts @@ q_any)
  ),
  kw_ranked as (select *, row_number() over (order by s desc) as r from kw),
  vec as (
    select * from (
      select 'principle'::text as kind, pv.id as item_id, pv.principle_id, pv.src, pv.code, pv.title, pv.category, pv.ref, pv.body,
             (1 - (pv.embedding operator(extensions.<=>) query_embedding))::real as s
      from pv where query_embedding is not null and pv.embedding is not null
      union all
      select 'chunk', ch.id, null, ch.src, null, ch.title, ch.category, ch.ref, ch.body,
             (1 - (ch.embedding operator(extensions.<=>) query_embedding))::real
      from ch where query_embedding is not null and ch.embedding is not null
    ) v where v.s >= 0.25
  ),
  vec_ranked as (select *, row_number() over (order by s desc) as r from vec),
  fused as (
    select coalesce(k.kind, v.kind) as kind, coalesce(k.item_id, v.item_id) as item_id,
           coalesce(k.principle_id, v.principle_id) as principle_id, coalesce(k.src, v.src) as src,
           coalesce(k.code, v.code) as code, coalesce(k.title, v.title) as title,
           coalesce(k.category, v.category) as category, coalesce(k.ref, v.ref) as ref,
           coalesce(k.body, v.body) as body,
           (coalesce(1.0 / (60 + k.r), 0) + coalesce(1.0 / (60 + v.r), 0)
             + case when coalesce(k.kind, v.kind) = 'principle' then 0.002 else 0 end)::real as score
    from kw_ranked k full outer join vec_ranked v on k.item_id = v.item_id and k.kind = v.kind
  )
  select f.kind, f.item_id, f.principle_id, f.src, f.code, f.title, f.category, f.ref, f.body, f.score
  from fused f
  where f.score >= min_score
  order by f.score desc
  limit greatest(1, least(match_count, 25));
end $$;
grant execute on function public.search_knowledge(text, extensions.vector, int, text, real) to anon, authenticated;

-- ---------- Storage buckets (all private; access via signed URLs) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('knowledge-sources', 'knowledge-sources', false, 52428800),
       ('mentor-assets', 'mentor-assets', false, 10485760),
       ('consent-evidence', 'consent-evidence', false, 20971520)
on conflict (id) do nothing;

create policy "knowledge staff read sources" on storage.objects for select to authenticated
  using (bucket_id in ('knowledge-sources', 'mentor-assets') and public.is_knowledge_staff());
create policy "knowledge staff upload sources" on storage.objects for insert to authenticated
  with check (bucket_id = 'knowledge-sources' and public.is_knowledge_staff());
create policy "asset managers upload portraits" on storage.objects for insert to authenticated
  with check (bucket_id = 'mentor-assets' and public.has_platform_role(array['platform_owner','platform_admin','mentor_reviewer']::public.platform_role[]));
create policy "consent evidence owner+mentor" on storage.objects for all to authenticated
  using (bucket_id = 'consent-evidence' and public.has_platform_role(array['platform_owner','mentor_reviewer']::public.platform_role[]))
  with check (bucket_id = 'consent-evidence' and public.has_platform_role(array['platform_owner','mentor_reviewer']::public.platform_role[]));
