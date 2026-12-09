-- =====================================================================
-- Knowledge management, principles engine, mentor consent & assets
-- =====================================================================

-- ---------- Mentor ----------
create table public.mentor_profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  public_title text,
  short_bio text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger mentor_profiles_touch before update on public.mentor_profiles
  for each row execute function public.touch_updated_at();

create table public.mentor_consents (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references public.mentor_profiles (id) on delete cascade,
  consent_type text not null check (consent_type in (
    'name', 'likeness', 'voice', 'course_material', 'public_copy', 'public_launch')),
  status text not null check (status in ('pending', 'granted', 'withdrawn')),
  scope text,
  evidence_note text not null,
  evidence_file_path text,
  recorded_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now()
);
create index mentor_consents_profile_idx on public.mentor_consents (mentor_profile_id, consent_type, created_at desc);

create type public.mentor_asset_state as enum (
  'welcome', 'listening', 'thinking', 'teaching', 'warning',
  'appreciation', 'serious', 'business_partner'
);
create table public.mentor_assets (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references public.mentor_profiles (id) on delete cascade,
  state public.mentor_asset_state not null,
  storage_path text not null,
  mime_type text not null,
  width int,
  height int,
  sha256 text not null,
  is_active boolean not null default true,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index mentor_assets_one_active_per_state
  on public.mentor_assets (mentor_profile_id, state) where is_active;

-- Current consent = most recent record per type.
create or replace function public.mentor_consent_granted(kind text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.status = 'granted'
    from public.mentor_consents c
    join public.mentor_profiles p on p.id = c.mentor_profile_id and p.is_active
    where c.consent_type = kind
    order by c.created_at desc limit 1
  ), false);
$$;

-- ---------- Sources ----------
create table public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 300),
  source_type text not null check (source_type in (
    'handwritten_note', 'scanned_document', 'pdf', 'docx', 'text', 'audio', 'video',
    'transcript', 'course_material', 'business_conversation', 'student_qa',
    'observation', 'case_study', 'screenshot', 'framework', 'url')),
  source_date date,
  lecture_number text,
  description text,
  ownership text,
  rights_status text not null default 'unknown'
    check (rights_status in ('unknown', 'owned', 'licensed', 'permission_recorded')),
  permissions_note text,
  visibility public.knowledge_visibility not null default 'internal',
  status public.knowledge_status not null default 'draft',
  language text,
  contains_sensitive boolean not null default false,
  sensitive_findings jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index knowledge_sources_status_idx on public.knowledge_sources (status);
create trigger knowledge_sources_touch before update on public.knowledge_sources
  for each row execute function public.touch_updated_at();

create table public.source_files (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  sha256 text not null,
  page_count int,
  extracted_text text,
  extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'extracted', 'needs_manual', 'failed')),
  extraction_note text,
  created_at timestamptz not null default now()
);
-- Content-hash dedupe: the same file can't be ingested twice.
create unique index source_files_sha256_key on public.source_files (sha256);
create index source_files_source_idx on public.source_files (source_id);

create table public.source_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources (id) on delete cascade,
  file_id uuid references public.source_files (id) on delete cascade,
  chunk_index int not null,
  content text not null,
  page_start int,
  page_end int,
  timestamp_start_s int,
  timestamp_end_s int,
  language text,
  token_estimate int not null default 0,
  fts tsvector generated always as (to_tsvector('simple', content)) stored,
  embedding extensions.vector(1024),
  embedding_model text,
  created_at timestamptz not null default now(),
  unique (source_id, file_id, chunk_index)
);
create index source_chunks_source_idx on public.source_chunks (source_id);
create index source_chunks_fts_idx on public.source_chunks using gin (fts);
create index source_chunks_embedding_idx on public.source_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

create table public.ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources (id) on delete cascade,
  file_id uuid references public.source_files (id) on delete cascade,
  kind text not null check (kind in ('extract', 'analyze', 'embed')),
  status public.job_status not null default 'queued',
  stage text,
  progress int not null default 0 check (progress between 0 and 100),
  attempts int not null default 0,
  max_attempts int not null default 3,
  next_run_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  result jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index ingestion_jobs_claim_idx on public.ingestion_jobs (status, next_run_at);
create index ingestion_jobs_source_idx on public.ingestion_jobs (source_id);
create trigger ingestion_jobs_touch before update on public.ingestion_jobs
  for each row execute function public.touch_updated_at();

-- Atomically claim the next runnable job (SKIP LOCKED => safe with concurrent workers).
create or replace function public.claim_ingestion_job(worker text, stale_after interval default interval '10 minutes')
returns public.ingestion_jobs language plpgsql security definer set search_path = '' as $$
declare j public.ingestion_jobs;
begin
  select * into j from public.ingestion_jobs
  where (status = 'queued' and next_run_at <= now())
     or (status = 'running' and locked_at < now() - stale_after)
  order by next_run_at
  for update skip locked
  limit 1;
  if not found then return null; end if;
  update public.ingestion_jobs
    set status = 'running', locked_at = now(), locked_by = worker, attempts = attempts + 1
    where id = j.id returning * into j;
  return j;
end $$;
revoke execute on function public.claim_ingestion_job(text, interval) from public, anon, authenticated;

-- ---------- AI extraction results awaiting editorial review ----------
create table public.extracted_items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources (id) on delete cascade,
  job_id uuid references public.ingestion_jobs (id) on delete set null,
  item_type text not null check (item_type in (
    'concept', 'principle', 'framework', 'example', 'mistake', 'case_study', 'qa', 'contradiction')),
  payload jsonb not null,
  source_reference text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'merged')),
  duplicate_of_principle_id uuid,
  created_item_id uuid,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index extracted_items_source_idx on public.extracted_items (source_id, status);

-- ---------- Concepts ----------
create table public.concepts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  definition text,
  category text,
  source_id uuid references public.knowledge_sources (id) on delete set null,
  source_reference text,
  status public.knowledge_status not null default 'draft',
  visibility public.knowledge_visibility not null default 'internal',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger concepts_touch before update on public.concepts
  for each row execute function public.touch_updated_at();

-- ---------- Principles ----------
create table public.principles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*-[0-9]{3,}$'),
  title text not null check (char_length(title) between 3 and 200),
  category text not null,
  subcategory text,
  kind public.principle_kind not null default 'conditional_rule',
  original_source_id uuid references public.knowledge_sources (id) on delete set null,
  source_description text,           -- e.g. "Founder-provided recollection of an advanced lecture"
  source_reference text,             -- page number or recording timestamp
  source_quote text,                 -- only when quotation is authorized
  quote_authorized boolean not null default false,
  simplified_explanation text not null default '',
  detailed_explanation text not null default '',
  business_reasoning text not null default '',
  applies_when text[] not null default '{}',
  may_not_apply_when text[] not null default '{}',
  prerequisites text[] not null default '{}',
  diagnostic_questions text[] not null default '{}',      -- from the original teaching
  ai_diagnostic_extensions text[] not null default '{}',  -- AI-generated, always labelled separately
  warning_signs text[] not null default '{}',
  common_mistakes text[] not null default '{}',
  potential_consequences text[] not null default '{}',
  relevant_metrics text[] not null default '{}',
  recommended_actions text[] not null default '{}',
  supporting_examples text[] not null default '{}',
  alternative_perspectives text[] not null default '{}',
  linked_case_study_ids uuid[] not null default '{}',
  valid_until date,                  -- for time-sensitive recommendations
  status public.knowledge_status not null default 'draft',
  visibility public.knowledge_visibility not null default 'members',
  version int not null default 1,
  published_version_id uuid,
  reviewer_id uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index principles_status_idx on public.principles (status);
create index principles_category_idx on public.principles (category);
create trigger principles_touch before update on public.principles
  for each row execute function public.touch_updated_at();

create table public.principle_versions (
  id uuid primary key default gen_random_uuid(),
  principle_id uuid not null references public.principles (id) on delete cascade,
  version int not null,
  code text not null,
  title text not null,
  category text not null,
  content jsonb not null,
  search_text text not null,
  fts tsvector generated always as (to_tsvector('simple', search_text)) stored,
  embedding extensions.vector(1024),
  embedding_model text,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz not null default now(),
  superseded_at timestamptz,
  unique (principle_id, version)
);
create index principle_versions_fts_idx on public.principle_versions using gin (fts);
create index principle_versions_embedding_idx on public.principle_versions
  using hnsw (embedding extensions.vector_cosine_ops);

alter table public.principles
  add constraint principles_published_version_fk foreign key (published_version_id)
  references public.principle_versions (id) on delete set null;

create table public.principle_conditions (
  id uuid primary key default gen_random_uuid(),
  principle_id uuid not null references public.principles (id) on delete cascade,
  condition_type text not null check (condition_type in ('applies', 'not_applies', 'prerequisite')),
  metric text,
  operator text,
  threshold numeric,
  description text not null,
  created_at timestamptz not null default now()
);
create index principle_conditions_principle_idx on public.principle_conditions (principle_id);

create table public.principle_relationships (
  from_principle_id uuid not null references public.principles (id) on delete cascade,
  to_principle_id uuid not null references public.principles (id) on delete cascade,
  relation text not null check (relation in ('related', 'contradicts', 'supersedes', 'prerequisite', 'extends')),
  note text,
  created_at timestamptz not null default now(),
  primary key (from_principle_id, to_principle_id, relation),
  check (from_principle_id <> to_principle_id)
);

create table public.knowledge_citations (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('principle', 'concept', 'case_study', 'framework', 'experience')),
  item_id uuid not null,
  source_id uuid not null references public.knowledge_sources (id) on delete cascade,
  chunk_id uuid references public.source_chunks (id) on delete set null,
  page int,
  timestamp_s int,
  excerpt text,
  created_at timestamptz not null default now()
);
create index knowledge_citations_item_idx on public.knowledge_citations (item_type, item_id);

create table public.knowledge_reviews (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('principle', 'source', 'concept', 'case_study', 'framework', 'experience')),
  item_id uuid not null,
  item_version int,
  action text not null,
  from_status public.knowledge_status,
  to_status public.knowledge_status,
  note text,
  reviewer_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index knowledge_reviews_item_idx on public.knowledge_reviews (item_type, item_id, created_at desc);

create table public.knowledge_conflicts (
  id uuid primary key default gen_random_uuid(),
  item_a_type text not null,
  item_a_id uuid not null,
  item_b_type text,
  item_b_id uuid,
  description text not null,
  evidence text,
  detected_by text not null check (detected_by in ('ai', 'user_debate', 'editor', 'user_report')),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  reported_by uuid references auth.users (id) on delete set null,
  resolution text,
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- Phase 2 knowledge objects (tables now so the schema is stable; UIs arrive later)
create table public.case_studies (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  business_name text,
  industry text, market text, business_model text, business_stage text,
  original_situation text, problem text, strategy text, execution text, outcome text,
  verified_metrics jsonb not null default '[]'::jsonb,
  lessons text[] not null default '{}',
  applicable_principle_ids uuid[] not null default '{}',
  is_hypothetical boolean not null default false,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified', 'disputed')),
  status public.knowledge_status not null default 'draft',
  visibility public.knowledge_visibility not null default 'internal',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.case_study_sources (
  case_study_id uuid not null references public.case_studies (id) on delete cascade,
  source_id uuid not null references public.knowledge_sources (id) on delete cascade,
  reference text,
  primary key (case_study_id, source_id)
);
create table public.frameworks (
  id uuid primary key default gen_random_uuid(),
  name text not null, summary text, steps jsonb not null default '[]'::jsonb,
  source_id uuid references public.knowledge_sources (id) on delete set null,
  status public.knowledge_status not null default 'draft',
  visibility public.knowledge_visibility not null default 'internal',
  created_at timestamptz not null default now()
);
create table public.learning_examples (
  id uuid primary key default gen_random_uuid(),
  title text not null, body text not null,
  example_type text not null check (example_type in ('analogy', 'story', 'hypothetical', 'documented', 'calculation')),
  principle_id uuid references public.principles (id) on delete set null,
  source_id uuid references public.knowledge_sources (id) on delete set null,
  status public.knowledge_status not null default 'draft',
  created_at timestamptz not null default now()
);
create table public.mentor_experiences (
  id uuid primary key default gen_random_uuid(),
  title text not null, industry text, summary text, lessons text[] not null default '{}',
  source_id uuid references public.knowledge_sources (id) on delete set null,
  status public.knowledge_status not null default 'draft',
  visibility public.knowledge_visibility not null default 'internal',
  created_at timestamptz not null default now()
);
create table public.approved_relationships (
  id uuid primary key default gen_random_uuid(),
  name text not null, relationship_type text, public_note text,
  private_contact jsonb,   -- never exposed to non-staff
  source_id uuid references public.knowledge_sources (id) on delete set null,
  status public.knowledge_status not null default 'draft',
  visibility public.knowledge_visibility not null default 'internal',
  created_at timestamptz not null default now()
);
create table public.knowledge_access_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  category text,   -- null = all restricted knowledge
  granted_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_id is not null or organization_id is not null)
);

create or replace function public.has_knowledge_grant(cat text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.knowledge_access_grants g
    where (g.expires_at is null or g.expires_at > now())
      and (g.category is null or g.category = cat)
      and (g.user_id = (select auth.uid()) or public.is_org_member(g.organization_id))
  );
$$;

create or replace function public.can_read_knowledge(vis public.knowledge_visibility, cat text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case vis
    when 'public' then true
    when 'members' then (select auth.uid()) is not null
    when 'restricted' then public.has_knowledge_grant(cat) or public.is_knowledge_staff()
    else public.is_knowledge_staff()
  end;
$$;

-- ---------- Column-level protection: status/approval fields change only via RPC ----------
revoke update on public.principles from authenticated;
grant update (
  title, category, subcategory, kind, original_source_id, source_description, source_reference,
  source_quote, quote_authorized, simplified_explanation, detailed_explanation, business_reasoning,
  applies_when, may_not_apply_when, prerequisites, diagnostic_questions, ai_diagnostic_extensions,
  warning_signs, common_mistakes, potential_consequences, relevant_metrics, recommended_actions,
  supporting_examples, alternative_perspectives, linked_case_study_ids, valid_until, visibility, updated_by
) on public.principles to authenticated;

revoke update on public.knowledge_sources from authenticated;
grant update (
  title, source_type, source_date, lecture_number, description, ownership, rights_status,
  permissions_note, visibility, language
) on public.knowledge_sources to authenticated;

-- Editing approved/published content re-opens review and bumps the working version.
create or replace function public.principle_content_edited()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - array['updated_at','updated_by','status','version','published_version_id',
        'reviewer_id','approved_by','approved_at'])
     is distinct from
     (to_jsonb(old) - array['updated_at','updated_by','status','version','published_version_id',
        'reviewer_id','approved_by','approved_at'])
  then
    if old.status in ('approved', 'published', 'awaiting_mentor_approval') then
      new.status := 'editorial_review';
      new.approved_by := null;
      new.approved_at := null;
      if old.status = 'published' then
        new.version := old.version + 1;
      end if;
    elsif old.status in ('retired', 'withdrawn', 'superseded') then
      raise exception 'Cannot edit a % principle; create a new principle instead', old.status;
    end if;
  end if;
  return new;
end $$;
create trigger principles_content_edit before update on public.principles
  for each row execute function public.principle_content_edited();

-- ---------- Workflow RPC ----------
-- Draft → AI Extracted → Editorial Review → Awaiting Mentor Approval → Approved → Published
-- + Rejected, Requires revision, Superseded, Retired, Withdrawn.
create or replace function public.transition_knowledge(
  p_item_type text, p_item_id uuid, p_to public.knowledge_status, p_note text default null)
returns public.knowledge_status
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  cur public.knowledge_status;
  is_editor boolean := public.has_platform_role(array['platform_owner','platform_admin','knowledge_editor']::public.platform_role[]);
  is_mentor boolean := public.has_platform_role(array['mentor_reviewer']::public.platform_role[]);
  allowed boolean := false;
  p public.principles;
  s public.knowledge_sources;
  ver_id uuid;
  ver int;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;

  if p_item_type = 'principle' then
    select * into p from public.principles where id = p_item_id for update;
    if not found then raise exception 'principle not found'; end if;
    cur := p.status; ver := p.version;
  elsif p_item_type = 'source' then
    select * into s from public.knowledge_sources where id = p_item_id for update;
    if not found then raise exception 'source not found'; end if;
    cur := s.status; ver := null;
  else
    raise exception 'unsupported item type %', p_item_type;
  end if;

  -- Editorial transitions
  if is_editor and (
       (cur in ('draft','ai_extracted','requires_revision','rejected') and p_to = 'editorial_review')
    or (cur = 'draft' and p_to = 'ai_extracted')
    or (cur = 'editorial_review' and p_to in ('awaiting_mentor_approval','draft'))
    or (cur = 'approved' and p_to = 'published')
    or (cur = 'published' and p_to = 'retired')
  ) then allowed := true; end if;

  -- Mentor reviewer transitions (approval authority belongs to the mentor reviewer only)
  if is_mentor and (
       (cur = 'awaiting_mentor_approval' and p_to in ('approved','rejected','requires_revision'))
    or (cur in ('approved','published') and p_to = 'withdrawn')
    -- a live published version can be withdrawn even while an edit is in review
    or (p_item_type = 'principle' and p.published_version_id is not null and p_to = 'withdrawn'
        and cur in ('editorial_review','awaiting_mentor_approval','requires_revision','rejected'))
    or (cur = 'editorial_review' and p_to = 'requires_revision')
  ) then allowed := true; end if;

  if not allowed then
    raise exception 'transition % -> % not permitted for this user', cur, p_to using errcode = '42501';
  end if;

  if p_item_type = 'source' and p_to = 'published' and s.rights_status = 'unknown' then
    raise exception 'source rights must be recorded before publishing' using errcode = '22023';
  end if;

  if p_item_type = 'principle' then
    if p_to = 'approved' then
      update public.principles set status = p_to, approved_by = uid, approved_at = now(), reviewer_id = uid
        where id = p_item_id;
    elsif p_to = 'published' then
      update public.principle_versions set superseded_at = now()
        where principle_id = p_item_id and superseded_at is null;
      insert into public.principle_versions (
        principle_id, version, code, title, category, content, search_text,
        approved_by, approved_at, published_by)
      values (
        p.id, p.version, p.code, p.title, p.category,
        to_jsonb(p) - array['status','published_version_id','created_by','updated_by','reviewer_id'],
        concat_ws(' ', p.code, p.title, p.category, p.subcategory, p.simplified_explanation,
          p.detailed_explanation, p.business_reasoning, array_to_string(p.applies_when, ' '),
          array_to_string(p.may_not_apply_when, ' '), array_to_string(p.warning_signs, ' '),
          array_to_string(p.common_mistakes, ' '), array_to_string(p.relevant_metrics, ' '),
          array_to_string(p.recommended_actions, ' ')),
        p.approved_by, p.approved_at, uid)
      returning id into ver_id;
      update public.principles set status = 'published', published_version_id = ver_id where id = p_item_id;
    elsif p_to in ('withdrawn', 'retired') then
      update public.principles set status = p_to, published_version_id = null where id = p_item_id;
    else
      update public.principles set status = p_to where id = p_item_id;
    end if;
  else
    update public.knowledge_sources set
      status = p_to,
      approved_by = case when p_to = 'approved' then uid else approved_by end,
      approved_at = case when p_to = 'approved' then now() else approved_at end,
      published_at = case when p_to = 'published' then now() when p_to in ('withdrawn','retired') then null else published_at end
    where id = p_item_id;
  end if;

  insert into public.knowledge_reviews (item_type, item_id, item_version, action, from_status, to_status, note, reviewer_id)
    values (p_item_type, p_item_id, ver, 'transition', cur, p_to, p_note, uid);
  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
    values (uid, 'knowledge.transition', p_item_type, p_item_id,
            jsonb_build_object('from', cur, 'to', p_to, 'version', ver));
  return p_to;
end $$;
revoke execute on function public.transition_knowledge(text, uuid, public.knowledge_status, text) from public, anon;

-- ---------- RLS ----------
alter table public.mentor_profiles enable row level security;
alter table public.mentor_consents enable row level security;
alter table public.mentor_assets enable row level security;
alter table public.knowledge_sources enable row level security;
alter table public.source_files enable row level security;
alter table public.source_chunks enable row level security;
alter table public.ingestion_jobs enable row level security;
alter table public.extracted_items enable row level security;
alter table public.concepts enable row level security;
alter table public.principles enable row level security;
alter table public.principle_versions enable row level security;
alter table public.principle_conditions enable row level security;
alter table public.principle_relationships enable row level security;
alter table public.knowledge_citations enable row level security;
alter table public.knowledge_reviews enable row level security;
alter table public.knowledge_conflicts enable row level security;
alter table public.case_studies enable row level security;
alter table public.case_study_sources enable row level security;
alter table public.frameworks enable row level security;
alter table public.learning_examples enable row level security;
alter table public.mentor_experiences enable row level security;
alter table public.approved_relationships enable row level security;
alter table public.knowledge_access_grants enable row level security;

-- Mentor profile name/title is readable (UI decides whether branding may be shown).
create policy mentor_profiles_read on public.mentor_profiles for select to anon, authenticated using (true);
create policy mentor_profiles_staff on public.mentor_profiles for all to authenticated
  using (public.has_platform_role(array['platform_owner','platform_admin','mentor_reviewer']::public.platform_role[]))
  with check (public.has_platform_role(array['platform_owner','platform_admin','mentor_reviewer']::public.platform_role[]));

-- Consent: staff read; only owner + mentor reviewer may record/withdraw.
create policy mentor_consents_read on public.mentor_consents for select to authenticated using (public.is_knowledge_staff());
create policy mentor_consents_insert on public.mentor_consents for insert to authenticated
  with check (public.has_platform_role(array['platform_owner','mentor_reviewer']::public.platform_role[]) and recorded_by = (select auth.uid()));

create policy mentor_assets_read on public.mentor_assets for select to authenticated using (public.is_knowledge_staff());
create policy mentor_assets_write on public.mentor_assets for all to authenticated
  using (public.has_platform_role(array['platform_owner','platform_admin','mentor_reviewer']::public.platform_role[]))
  with check (public.has_platform_role(array['platform_owner','platform_admin','mentor_reviewer']::public.platform_role[]));

-- Knowledge staff manage the knowledge base. Users never read raw sources/chunks directly;
-- retrieval goes through search_knowledge() which enforces approval + visibility.
do $$
declare t text;
begin
  foreach t in array array['knowledge_sources','source_files','source_chunks','ingestion_jobs','extracted_items',
    'concepts','principle_conditions','principle_relationships','knowledge_citations','knowledge_conflicts',
    'case_studies','case_study_sources','frameworks','learning_examples','mentor_experiences','approved_relationships']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_knowledge_staff())', t || '_staff_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_knowledge_staff())', t || '_staff_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_knowledge_staff()) with check (public.is_knowledge_staff())', t || '_staff_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_platform_staff())', t || '_admin_delete', t);
  end loop;
end $$;

create policy principles_staff_read on public.principles for select to authenticated using (public.is_knowledge_staff());
create policy principles_staff_insert on public.principles for insert to authenticated
  with check (public.is_knowledge_staff() and status in ('draft', 'ai_extracted'));
create policy principles_staff_update on public.principles for update to authenticated
  using (public.is_knowledge_staff()) with check (public.is_knowledge_staff());

-- Published versions are readable according to their principle's visibility.
create policy principle_versions_read on public.principle_versions for select to anon, authenticated
  using (
    public.is_knowledge_staff() or exists (
      select 1 from public.principles p
      where p.published_version_id = principle_versions.id
        and public.can_read_knowledge(p.visibility, p.category)));

create policy knowledge_reviews_read on public.knowledge_reviews for select to authenticated using (public.is_knowledge_staff());
-- Users may report inaccuracies / propose corrections (debate room, feedback).
create policy knowledge_conflicts_user_report on public.knowledge_conflicts for insert to authenticated
  with check (reported_by = (select auth.uid()) and detected_by in ('user_debate', 'user_report') and status = 'open');

create policy knowledge_access_grants_staff on public.knowledge_access_grants for all to authenticated
  using (public.is_platform_staff()) with check (public.is_platform_staff());
create policy knowledge_access_grants_self on public.knowledge_access_grants for select to authenticated
  using (user_id = (select auth.uid()));
