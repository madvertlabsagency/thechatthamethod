-- Explicit Data API grants.
-- Supabase projects created after the 2026 default change no longer grant table privileges
-- to anon/authenticated automatically, so every RLS-protected read from the app returned
-- nothing (e.g. platform_roles looked empty and /admin answered "Access restricted").
-- This migration states the privileges explicitly. RLS remains the row-level authority.
-- It is idempotent and safe on projects that still have the old defaults.

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Signed-in users: table privileges, filtered row by row by RLS policies.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Anonymous visitors: read only (RLS still applies), plus the waitlist form.
grant select on all tables in schema public to anon;
grant insert on public.waitlist_entries to anon;
grant execute on all functions in schema public to anon;

-- Re-apply the narrowing statements from earlier migrations (the broad grants above widen them).
revoke execute on function public.claim_ingestion_job(text, interval) from public, anon, authenticated;
revoke execute on function public.transition_knowledge(text, uuid, public.knowledge_status, text) from public, anon;
revoke execute on function public.reserve_ai_usage(uuid, uuid, text, bigint) from public, anon, authenticated;
revoke execute on function public.finalize_ai_usage(uuid, text, text, int, int, int, numeric, bigint) from public, anon, authenticated;
revoke execute on function public.release_ai_usage(uuid) from public, anon, authenticated;
revoke execute on function public.vault_edit_guard() from public, anon, authenticated;
revoke execute on function public.vault_publish_guard() from public, anon, authenticated;
revoke execute on function public.submit_quiz_attempt(uuid, int[]) from public, anon;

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

revoke update on public.case_studies, public.frameworks, public.mentor_experiences, public.learning_examples from authenticated;
grant update (title, business_name, industry, market, business_model, business_stage, topic, original_situation, problem,
  strategy, execution, outcome, verified_metrics, lessons, applicable_principle_ids, is_hypothetical, verification_status,
  visibility, updated_at) on public.case_studies to authenticated;
grant update (name, summary, steps, source_id, visibility) on public.frameworks to authenticated;
grant update (title, industry, summary, lessons, source_id, visibility) on public.mentor_experiences to authenticated;
grant update (title, body, example_type, principle_id, source_id, visibility) on public.learning_examples to authenticated;

revoke select on public.quiz_questions from authenticated, anon;
grant select (id, quiz_id, position, prompt, options, principle_id) on public.quiz_questions to authenticated;

revoke insert, update, delete on public.insights from authenticated;
grant update (status, snoozed_until, feedback) on public.insights to authenticated;
revoke insert, update, delete on public.briefings from authenticated;
revoke insert, update, delete on public.data_imports from authenticated;
