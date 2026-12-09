-- Phase 2: academy, quizzes, decision lab + journal, debate room, vault publishing.

-- ---------- Vault items: published + visible items are readable by users ----------
alter table public.learning_examples add column if not exists visibility public.knowledge_visibility not null default 'members';
alter table public.case_studies add column if not exists topic text;
alter table public.case_studies add column if not exists fts tsvector generated always as (
  to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(business_name,'') || ' ' || coalesce(industry,'') || ' ' ||
    coalesce(topic,'') || ' ' || coalesce(problem,'') || ' ' || coalesce(strategy,'') || ' ' || coalesce(outcome,''))) stored;
create index if not exists case_studies_fts_idx on public.case_studies using gin (fts);
alter table public.mentor_experiences add column if not exists fts tsvector generated always as (
  to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(industry,'') || ' ' || coalesce(summary,''))) stored;
create index if not exists mentor_experiences_fts_idx on public.mentor_experiences using gin (fts);

create policy case_studies_published_read on public.case_studies for select to authenticated
  using (status = 'published' and public.can_read_knowledge(visibility, null));
create policy frameworks_published_read on public.frameworks for select to authenticated
  using (status = 'published' and public.can_read_knowledge(visibility, null));
create policy mentor_experiences_published_read on public.mentor_experiences for select to authenticated
  using (status = 'published' and public.can_read_knowledge(visibility, null));
create policy learning_examples_published_read on public.learning_examples for select to authenticated
  using (status = 'published' and public.can_read_knowledge(visibility, null));

-- Status of vault items changes only through transition_knowledge().
do $$
declare t text;
begin
  foreach t in array array['case_studies','frameworks','mentor_experiences','learning_examples'] loop
    execute format('revoke update on public.%I from authenticated', t);
  end loop;
end $$;
grant update (title, business_name, industry, market, business_model, business_stage, topic, original_situation, problem,
  strategy, execution, outcome, verified_metrics, lessons, applicable_principle_ids, is_hypothetical, verification_status,
  visibility, updated_at) on public.case_studies to authenticated;
grant update (name, summary, steps, source_id, visibility) on public.frameworks to authenticated;
grant update (title, industry, summary, lessons, source_id, visibility) on public.mentor_experiences to authenticated;
grant update (title, body, example_type, principle_id, source_id, visibility) on public.learning_examples to authenticated;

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
  vtable text;
  is_hypo boolean;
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
  elsif p_item_type in ('case_study', 'framework', 'experience', 'example') then
    vtable := case p_item_type when 'case_study' then 'case_studies' when 'framework' then 'frameworks'
                when 'experience' then 'mentor_experiences' else 'learning_examples' end;
    execute format('select status from public.%I where id = $1 for update', vtable) into cur using p_item_id;
    if cur is null then raise exception '% not found', p_item_type; end if;
    ver := null;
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

  -- A real (non-hypothetical) case study needs a linked source before publishing.
  if p_item_type = 'case_study' and p_to = 'published' then
    select is_hypothetical into is_hypo from public.case_studies where id = p_item_id;
    if not is_hypo and not exists (select 1 from public.case_study_sources where case_study_id = p_item_id) then
      raise exception 'a real case study needs a linked source before publishing' using errcode = '22023';
    end if;
  end if;

  if vtable is not null then
    execute format('update public.%I set status = $1 where id = $2', vtable) using p_to, p_item_id;
  elsif p_item_type = 'principle' then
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
-- ---------- Academy ----------
create table public.academy_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create table public.academy_modules (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.academy_categories (id) on delete restrict,
  title text not null check (char_length(title) between 3 and 200),
  summary text,
  position int not null default 0,
  is_published boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.academy_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.academy_modules (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 200),
  body text not null default '',           -- editorial notes (markdown); authority comes from linked principles
  principle_ids uuid[] not null default '{}',
  case_study_ids uuid[] not null default '{}',
  assignment text,
  est_minutes int check (est_minutes between 1 and 240),
  position int not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.academy_lessons (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  module_id uuid references public.academy_modules (id) on delete cascade,
  principle_id uuid references public.principles (id) on delete cascade,
  title text not null,
  pass_pct int not null default 70 check (pass_pct between 1 and 100),
  is_published boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  position int not null default 0,
  prompt text not null,
  options text[] not null check (cardinality(options) between 2 and 6),
  correct_index int not null check (correct_index >= 0),
  explanation text not null default '',
  principle_id uuid references public.principles (id) on delete set null,
  check (correct_index < cardinality(options))
);
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  answers int[] not null,
  score int not null,
  total int not null,
  passed boolean not null,
  created_at timestamptz not null default now()
);
create index on public.academy_modules (category_id, position);
create index on public.academy_lessons (module_id, position);
create index on public.quiz_questions (quiz_id, position);
create index on public.quiz_attempts (user_id, quiz_id);

alter table public.academy_categories enable row level security;
alter table public.academy_modules enable row level security;
alter table public.academy_lessons enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;

create policy academy_categories_read on public.academy_categories for select to authenticated using (true);
create policy academy_categories_staff on public.academy_categories for all to authenticated
  using (public.is_knowledge_staff()) with check (public.is_knowledge_staff());
create policy academy_modules_read on public.academy_modules for select to authenticated
  using (is_published or public.is_knowledge_staff());
create policy academy_modules_staff on public.academy_modules for all to authenticated
  using (public.is_knowledge_staff()) with check (public.is_knowledge_staff());
create policy academy_lessons_read on public.academy_lessons for select to authenticated
  using (public.is_knowledge_staff() or (is_published and exists (
    select 1 from public.academy_modules m where m.id = module_id and m.is_published)));
create policy academy_lessons_staff on public.academy_lessons for all to authenticated
  using (public.is_knowledge_staff()) with check (public.is_knowledge_staff());
create policy lesson_progress_own on public.lesson_progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy quizzes_read on public.quizzes for select to authenticated using (is_published or public.is_knowledge_staff());
create policy quizzes_staff on public.quizzes for all to authenticated
  using (public.is_knowledge_staff()) with check (public.is_knowledge_staff());
create policy quiz_questions_read on public.quiz_questions for select to authenticated
  using (public.is_knowledge_staff() or exists (select 1 from public.quizzes q where q.id = quiz_id and q.is_published));
create policy quiz_questions_staff on public.quiz_questions for all to authenticated
  using (public.is_knowledge_staff()) with check (public.is_knowledge_staff());
create policy quiz_attempts_own_read on public.quiz_attempts for select to authenticated using (user_id = (select auth.uid()));

-- Learners must not be able to read answers before attempting: hide answer columns.
revoke select on public.quiz_questions from authenticated;
grant select (id, quiz_id, position, prompt, options, principle_id) on public.quiz_questions to authenticated;

-- Grades a quiz server-side. Returns per-question correctness and explanations, records the attempt.
create or replace function public.submit_quiz_attempt(p_quiz uuid, p_answers int[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  q public.quizzes;
  total int; score int := 0; i int := 0; r record; results jsonb := '[]'::jsonb; ok boolean;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into q from public.quizzes where id = p_quiz and is_published;
  if not found then raise exception 'quiz not available'; end if;
  select count(*) into total from public.quiz_questions where quiz_id = p_quiz;
  if coalesce(cardinality(p_answers), 0) <> total then raise exception 'answer every question' using errcode = '22023'; end if;
  for r in select * from public.quiz_questions where quiz_id = p_quiz order by position, id loop
    i := i + 1;
    ok := p_answers[i] = r.correct_index;
    if ok then score := score + 1; end if;
    results := results || jsonb_build_object('question_id', r.id, 'correct', ok, 'correct_index', r.correct_index,
      'chosen_index', p_answers[i], 'explanation', r.explanation, 'principle_id', r.principle_id);
  end loop;
  insert into public.quiz_attempts (user_id, quiz_id, answers, score, total, passed)
    values (uid, p_quiz, p_answers, score, total, total > 0 and score * 100 >= q.pass_pct * total);
  return jsonb_build_object('score', score, 'total', total, 'pass_pct', q.pass_pct,
    'passed', total > 0 and score * 100 >= q.pass_pct * total, 'results', results);
end $$;
revoke execute on function public.submit_quiz_attempt(uuid, int[]) from public, anon;
grant execute on function public.submit_quiz_attempt(uuid, int[]) to authenticated;

insert into public.academy_categories (slug, name, position) values
  ('ecommerce-fundamentals','eCommerce Fundamentals',1), ('business-models','Business Models',2),
  ('market-research','Market Research',3), ('product-research','Product Research',4),
  ('product-development','Product Development',5), ('customer-psychology','Customer Psychology',6),
  ('offer-creation','Offer Creation',7), ('positioning','Positioning',8), ('branding','Branding',9),
  ('unit-economics','Unit Economics',10), ('meta-ads','Meta Ads',11), ('google-ads','Google Ads',12),
  ('creative-strategy','Creative Strategy',13), ('shopify','Shopify',14),
  ('cro','Conversion Rate Optimization',15), ('email-marketing','Email Marketing',16),
  ('retention','Customer Retention',17), ('analytics','Analytics',18), ('scaling','Scaling',19),
  ('operations','Operations',20), ('supply-chain','Supply Chain',21), ('business-strategy','Business Strategy',22);

-- ---------- Decision Lab + Decision Journal ----------
create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete set null,
  decision_type text not null,
  title text not null check (char_length(title) between 3 and 200),
  description text not null default '',
  objective text,
  context text,
  supporting_data text,
  answers jsonb not null default '{}'::jsonb,          -- checklist answers: yes | no | unknown
  readiness text check (readiness in ('ready', 'proceed_cautiously', 'needs_information', 'needs_validation', 'high_risk', 'not_recommended')),
  assessment jsonb not null default '{}'::jsonb,       -- transparent scoring breakdown
  principle_version_ids uuid[] not null default '{}',
  ai_analysis text,
  final_decision text check (final_decision in ('proceed', 'proceed_with_test', 'postpone', 'reject')),
  reasoning text,
  expected_outcome text,
  review_date date,
  actual_outcome text,
  outcome_rating text check (outcome_rating in ('better', 'as_expected', 'mixed', 'worse')),
  lessons text,
  status text not null default 'draft' check (status in ('draft', 'decided', 'reviewed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.decisions (user_id, created_at desc);
create index on public.decisions (business_id);
alter table public.decisions enable row level security;
create policy decisions_own on public.decisions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_org_member(organization_id)
              and (business_id is null or public.can_access_business(business_id)));

-- ---------- Debate Room ----------
create table public.debates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete set null,
  principle_version_id uuid references public.principle_versions (id) on delete set null,
  title text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.debate_turns (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  role text not null check (role in ('user', 'mentor')),
  content text not null,
  analysis jsonb,                      -- structured debate analysis for mentor turns
  generation_mode text check (generation_mode in ('ai', 'retrieval_only', 'budget_fallback', 'error')),
  created_at timestamptz not null default now()
);
create index on public.debates (user_id, updated_at desc);
create index on public.debate_turns (debate_id, created_at);
alter table public.debates enable row level security;
alter table public.debate_turns enable row level security;
create policy debates_own on public.debates for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_org_member(organization_id)
              and (business_id is null or public.can_access_business(business_id)));
create policy debate_turns_own_read on public.debate_turns for select to authenticated
  using (exists (select 1 from public.debates d where d.id = debate_id and d.user_id = (select auth.uid())));
-- turns are written by the server after authorization.
