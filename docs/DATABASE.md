# Database

Migrations: `supabase/migrations/` (apply with `npx supabase db reset` locally or `npx supabase db push` to a linked project).

| Migration | Contents |
| --- | --- |
| `…0100_foundation` | enums, profiles, platform roles, organizations and members, RBAC tables, invitations, preferences, waitlist; helpers; new-user trigger (profile + personal workspace) |
| `…0200_knowledge` | mentor profile/consent/assets; sources, files, chunks, ingestion jobs, extracted items; concepts, principles, versions, conditions, relationships, citations, reviews, conflicts; Phase 2 tables; `transition_knowledge` RPC |
| `…0300_app` | businesses, goals, products; conversations, messages, citations, summaries, feedback, memories; flags, settings, audit logs, system jobs, notifications, deletion requests, entitlements; pricing, budgets, reservations, usage records; `reserve/finalize/release_ai_usage`; `search_knowledge`; private storage buckets |
| `…0400_reference_data` | roles and permissions, feature flags (all off), model pricing, budget limits ($20/month global), system settings |
| `…0500_platform_invites` | invitations may have no organization (beta sign-up permission only) |
| `…0600_phase2` | vault read policies and column grants; `transition_knowledge` for case studies, frameworks, experiences, examples; academy categories (22), modules, lessons, progress; quizzes with hidden answer columns and `submit_quiz_attempt`; decisions; debates and debate turns |
| `…0700_vault_edit_guard` | editing approved/published vault content returns it to editorial review; experiences and documented examples need a source to publish |

## Entity overview

```mermaid
erDiagram
  auth_users ||--|| profiles : has
  profiles ||--o{ platform_roles : granted
  organizations ||--o{ organization_members : has
  organizations ||--o{ businesses : owns
  businesses ||--o{ products : sells
  businesses ||--o{ business_goals : targets
  organizations ||--o{ conversations : contains
  conversations ||--o{ messages : has
  messages ||--o{ message_citations : cites
  message_citations }o--|| principle_versions : "approved version"
  knowledge_sources ||--o{ source_files : has
  source_files ||--o{ source_chunks : split_into
  knowledge_sources ||--o{ ingestion_jobs : processed_by
  knowledge_sources ||--o{ extracted_items : yields
  principles ||--o{ principle_versions : publishes
  principles ||--o{ knowledge_reviews : reviewed_in
  principles ||--o{ knowledge_conflicts : disputed_in
  mentor_profiles ||--o{ mentor_consents : records
  mentor_profiles ||--o{ mentor_assets : portraits
  usage_reservations ||--o| usage_records : finalized_as
```

## Row-level security summary

- **Tenant data** (`businesses`, `products`, `business_goals`, `conversations`, `messages`, `user_memories`): members of the owning organization or the conversation owner only. **No platform-staff bypass.** Messages and citations are written by the server.
- **Knowledge** (`knowledge_sources`, `principles`, drafts, jobs): knowledge staff only. End users read published content only through `search_knowledge` and `principle_versions` filtered by visibility.
- **Platform** (`feature_flags`, `budget_limits`, `ai_model_pricing`, `system_settings`): readable by staff, writable by `platform_owner`.
- **Usage RPCs** are not executable by `anon`/`authenticated`.

## Versioning

Publishing snapshots the principle into `principle_versions` and points `published_version_id` at it. Editing a published principle moves it back to review and bumps `version`; the last published version stays live until a new one is published or the mentor withdraws it. Withdraw/retire clears `published_version_id`, removing it from retrieval immediately. History is never deleted.
