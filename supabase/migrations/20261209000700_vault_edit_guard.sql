-- transition_knowledge() also records learning examples.
alter table public.knowledge_reviews drop constraint if exists knowledge_reviews_item_type_check;
alter table public.knowledge_reviews add constraint knowledge_reviews_item_type_check
  check (item_type in ('principle', 'source', 'concept', 'case_study', 'framework', 'experience', 'example'));

-- Editing the content of a vault item that is approved, published or awaiting mentor approval
-- sends it back to editorial review, so unreviewed text is never served as approved knowledge.
create or replace function public.vault_edit_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = old.status
     and old.status in ('approved', 'published', 'awaiting_mentor_approval')
     and (to_jsonb(new) - array['status','updated_at','visibility','fts']) is distinct from (to_jsonb(old) - array['status','updated_at','visibility','fts'])
  then
    new.status := 'editorial_review';
    insert into public.knowledge_reviews (item_type, item_id, item_version, action, from_status, to_status, note, reviewer_id)
      values (tg_argv[0], new.id, null, 'transition', old.status, 'editorial_review',
              'Content edited; returned to editorial review automatically', (select auth.uid()));
  end if;
  return new;
end $$;

create trigger case_studies_edit_guard before update on public.case_studies
  for each row execute function public.vault_edit_guard('case_study');
create trigger frameworks_edit_guard before update on public.frameworks
  for each row execute function public.vault_edit_guard('framework');
create trigger mentor_experiences_edit_guard before update on public.mentor_experiences
  for each row execute function public.vault_edit_guard('experience');
create trigger learning_examples_edit_guard before update on public.learning_examples
  for each row execute function public.vault_edit_guard('example');
revoke execute on function public.vault_edit_guard() from public, anon, authenticated;

-- Mentor experiences and documented examples are claims about real events: they need a source to publish.
create or replace function public.vault_publish_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' and new.source_id is null then
    -- record fields are resolved at run time, so only touch example_type on learning_examples
    if tg_table_name = 'mentor_experiences' then
      raise exception 'link a source before publishing this item' using errcode = '22023';
    elsif (to_jsonb(new) ->> 'example_type') = 'documented' then
      raise exception 'link a source before publishing this item' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
create trigger mentor_experiences_publish_guard before update of status on public.mentor_experiences
  for each row execute function public.vault_publish_guard();
create trigger learning_examples_publish_guard before update of status on public.learning_examples
  for each row execute function public.vault_publish_guard();
revoke execute on function public.vault_publish_guard() from public, anon, authenticated;
