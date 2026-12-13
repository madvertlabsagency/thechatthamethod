-- Flashcards + spaced repetition, and manual Meta ad-structure audit.

-- ---------- Flashcards ----------
-- Study cards created by knowledge staff from a source's extracted concepts / Q&A, or written by hand.
-- Learners see a card only when its source (or linked principle) is published: the card itself is not authoritative.
create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.knowledge_sources (id) on delete cascade,
  principle_id uuid references public.principles (id) on delete cascade,
  extracted_item_id uuid references public.extracted_items (id) on delete set null,
  topic text,
  front text not null check (char_length(front) between 3 and 600),
  back text not null check (char_length(back) between 1 and 4000),
  visibility public.knowledge_visibility not null default 'members',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint flashcards_parent check (source_id is not null or principle_id is not null)
);
create index flashcards_source_idx on public.flashcards (source_id);
create unique index flashcards_extracted_unique on public.flashcards (extracted_item_id) where extracted_item_id is not null;
alter table public.flashcards enable row level security;

create policy flashcards_staff on public.flashcards for all to authenticated
  using (public.is_knowledge_staff()) with check (public.is_knowledge_staff());
-- Security definer so the check works even when the learner can't read the raw source row (sources are often internal).
create or replace function public.flashcard_parent_published(p_source uuid, p_principle uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.knowledge_sources s where s.id = p_source and s.status = 'published')
      or exists (select 1 from public.principles p where p.id = p_principle and p.published_version_id is not null);
$$;
revoke execute on function public.flashcard_parent_published(uuid, uuid) from public, anon;
grant execute on function public.flashcard_parent_published(uuid, uuid) to authenticated;

create policy flashcards_read on public.flashcards for select to authenticated
  using (public.can_read_knowledge(visibility, topic) and public.flashcard_parent_published(source_id, principle_id));

-- ---------- Per-user spaced repetition state ----------
-- card_key: 'f:<flashcard id>' for stored cards, 'p:<principle id>:<facet>' for cards generated from published principles.
create table public.card_reviews (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_key text not null check (card_key ~ '^(f|p):[0-9a-f-]{36}(:[a-z_]+)?$'),
  ease numeric(4,2) not null default 2.5 check (ease between 1.3 and 3.5),
  interval_days int not null default 0 check (interval_days >= 0),
  repetitions int not null default 0,
  lapses int not null default 0,
  reviews int not null default 0,
  last_grade smallint check (last_grade between 0 and 3),
  due_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, card_key)
);
create index card_reviews_due_idx on public.card_reviews (user_id, due_at);
alter table public.card_reviews enable row level security;
create policy card_reviews_self on public.card_reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- Manual Meta ad structure (until a Meta connection exists) ----------
create table public.meta_ad_sets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  campaign_name text not null check (char_length(campaign_name) between 1 and 200),
  ad_set_name text not null check (char_length(ad_set_name) between 1 and 200),
  objective text not null check (objective in ('awareness', 'engagement', 'traffic', 'leads', 'sales')),
  funnel_stage text not null check (funnel_stage in ('tof', 'mof', 'bof')),
  audience_type text not null check (audience_type in (
    'broad', 'interest', 'lookalike', 'rt_view_content', 'rt_add_to_cart', 'rt_engagers', 'rt_purchasers', 'customer_list')),
  lookalike_source text check (lookalike_source in ('view_content', 'add_to_cart', 'purchase', 'engagers', 'customer_list')),
  lookalike_min_pct numeric(4,1) check (lookalike_min_pct between 0 and 10),
  lookalike_max_pct numeric(4,1) check (lookalike_max_pct between 0 and 10),
  lookalike_source_size int check (lookalike_source_size >= 0),
  audience_size bigint check (audience_size >= 0),
  excludes text[] not null default '{}',
  daily_budget numeric(12,2) check (daily_budget >= 0),
  previous_daily_budget numeric(12,2) check (previous_daily_budget >= 0),
  budget_changed_on date,
  post_id text,
  started_on date,
  frequency numeric(5,2) check (frequency >= 0),
  status text not null default 'active' check (status in ('active', 'paused')),
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meta_lal_range check (lookalike_min_pct is null or lookalike_max_pct is null or lookalike_min_pct < lookalike_max_pct),
  constraint meta_excludes_valid check (excludes <@ array['view_content','add_to_cart','engagers','purchasers','customer_list']::text[])
);
create index meta_ad_sets_business_idx on public.meta_ad_sets (business_id);
create trigger meta_ad_sets_touch before update on public.meta_ad_sets for each row execute function public.touch_updated_at();
alter table public.meta_ad_sets enable row level security;
create policy meta_ad_sets_read on public.meta_ad_sets for select to authenticated using (public.can_access_business(business_id));
create policy meta_ad_sets_write on public.meta_ad_sets for all to authenticated
  using (public.can_write_business(business_id)) with check (public.can_write_business(business_id));

-- Explicit grants (new Supabase projects do not grant table privileges by default).
grant select, insert, update, delete on public.flashcards, public.card_reviews, public.meta_ad_sets to authenticated;
grant all on public.flashcards, public.card_reviews, public.meta_ad_sets to service_role;
