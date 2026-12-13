# Implementation status

Status vocabulary: **Not started** · **In progress** · **Implemented** · **Tested** · **Requires credentials** · **Requires external approval** · **Ready for production**.

"Tested" means covered by automated tests that were executed and passed (see [TESTING.md](TESTING.md)). Nothing here is **Ready for production** yet: no production deployment exists.

## Phase 1

| Feature | Status | Notes |
| --- | --- | --- |
| Application shell, navigation, design system, Urdu/RTL, reduced motion | Tested | e2e + axe; upcoming modules show their phase |
| Auth: password, magic link, reset, invite-only beta, waitlist | Tested | e2e for invite-only and waitlist; magic link and reset need production SMTP |
| Multi-tenant database with RLS | Tested | integration tests |
| Command Center | Implemented | honest empty states, deterministic recommended actions |
| Admin portal: dashboard, health, audit, users and invitations, settings, usage | Implemented | owner-only changes enforced by RLS; invitation links are shared manually (no email provider) |
| Knowledge upload (PDF, DOCX, TXT, MD, pasted text), validation, dedupe | Tested | |
| Text extraction with page numbers; language and sensitive-data detection; chunking | Tested | scanned PDFs need manual transcription (no OCR) |
| Background jobs with retry and dead-letter | Implemented | retry path not covered by an automated test |
| AI extraction of concepts and principles | Requires credentials | needs `AI_PROVIDER_API_KEY` |
| Principles editor, conditions, relationships, versions | Implemented | |
| Mentor review workflow and publishing | Tested | integration + e2e |
| Withdrawal and version updates | Tested | |
| Knowledge conflicts (user reports inaccurate answers) | Implemented | |
| Hybrid retrieval (keyword + trigram) | Tested | |
| Semantic retrieval (embeddings) | Requires credentials | needs embedding key |
| AI mentor chat with citations, modes, tools | Requires credentials | retrieval-only mode **Tested** without a key |
| Mentor branding, consent records, portrait management | Requires external approval | built; needs the mentor's recorded consent |
| Business profiles, products, goals, unit economics, break-even ROAS | Tested | calculators unit-tested; RLS tested |
| Usage limits and budget reservations | Tested | concurrency test |
| Browser voice dictation | Implemented | browser support varies |
| Data export and account deletion | Implemented | not covered by automated tests |
| Marketing site, privacy, terms, AI disclosure | Tested | legal text **Requires external approval** (lawyer review) |
| Seed data (fictional demo businesses, draft META-SCALE-001) | Implemented | |
| AI evaluation scenarios (12) | In progress | 6 deterministic checks pass; 6 LLM scenarios need an API key |
| Deployment (Vercel + Supabase) | Requires credentials | not deployed |

## Phase 2

| Feature | Status | Notes |
| --- | --- | --- |
| Decision Lab: 13 decision types, rule-based readiness (no percentages), risks, tests, break-even from profile | Tested | unit tests for the rules; e2e for a not-recommended decision |
| AI review of a decision (reasoning model, structured JSON, budget reserved) | Requires credentials | falls back to the rule-based assessment without a key |
| Decision Journal and outcome review | Implemented | |
| Mistake Vault (only from recorded decisions with worse or mixed outcomes) | Implemented | never invents mistakes |
| Debate Room: structured analysis, hypothetical examples labelled, contradictions go to Knowledge Conflicts | Implemented | AI analysis **Requires credentials**; principle-only fallback without a key; approved teachings are never edited by a debate |
| Academy: course manager, lessons linked to published principles, progress | Tested | e2e |
| Quiz builder and server-graded quizzes (answer keys hidden by column grants) | Tested | integration + e2e |
| Case Study Vault (filters, real vs hypothetical labels, source required to publish real cases) | Tested | integration |
| Frameworks & Playbooks, Experience Vault (source required), Story Engine examples | Tested | integration for workflow and edit guard |
| Editing approved/published vault content sends it back to editorial review | Tested | database trigger |
| "Prepare a question" drafts on experiences | Implemented | copy only; nothing is sent to anyone |
| Learning modes from a principle (teach me, quiz me, story, etc.) | Implemented | uses mentor chat modes; AI output **Requires credentials** |
| Voice replies with the device's own voice (speed, mute, stop) | Implemented | free browser speechSynthesis; quality and Urdu voices depend on the device; not the mentor's voice |
| Mentor reaction states after a reply | Tested | deterministic rules (warning language, mode, user thanks/progress); unit-tested |
| Concept Explorer, Q&A library, Relationship Vault | Not started | moved to Phase 3 |
| AI evaluation dashboard | Not started | eval suite runs from the CLI (`npm run test:eval`) |

## Phase 3 (business intelligence)

| Feature | Status | Notes |
| --- | --- | --- |
| Manual daily metrics + metrics CSV import | Tested | e2e saves a day; unit tests for CSV mapping; empty is not zero |
| Orders CSV import (Shopify export or simple), no customer PII stored | Tested | unit tests for mapping; Orders page shows KPIs, top products, inventory with days-of-cover |
| Performance Analytics (30 days vs prior 30, daily charts with gaps, table view) | Tested | e2e + axe |
| Monitoring rules (11 deterministic rules, per-business thresholds and cooldowns) + War Room triage | Tested | unit tests for rules; e2e for page and settings |
| Opportunity Center (ranked, qualitative impact) | Implemented | ranking unit-tested; page smoke-tested |
| Daily Briefing (deterministic) + history + time zone setting | Tested | e2e generates one |
| Daily server run of monitoring + briefings | Implemented | Vercel Cron once a day (Hobby limit); not continuous |
| Business Simulators (13 calculators, saved scenarios, 3 checklists) | Tested | unit tests for formulas; e2e saves a scenario |
| Experiments, Action Center, Notifications (in-app) | Tested | e2e adds a task and an experiment |
| Command Center: real briefing headline, open warnings, pending decisions | Implemented | |
| Strategy Builder pages | Not started | engine and schema exist (`src/lib/intel/strategy.ts`) |
| Briefing by email, browser push | Requires credentials | needs an email provider key (e.g. Resend) |

## Phase 4 (live integrations, added 13 Dec 2026)

| Feature | Status | Notes |
| --- | --- | --- |
| Encrypted token storage (AES-256-GCM), single-use OAuth state, token column never readable by browser roles | Tested | unit (round trip, tamper) + integration (column grants, RLS) |
| Shopify OAuth connect (HMAC-verified), products/orders sync (60 days, then incremental), webhooks (orders, products, uninstall, compliance) | Tested locally / Requires credentials | webhook route e2e-tested with a signed payload (verify, no PII, dedupe, bad signature 401); OAuth and API sync need a real app and store |
| Meta Ads OAuth (ads_read), ad account choice, daily sync of ad sets, audiences, exclusions, 7-day frequency/spend, post IDs into Meta Funnel Check | Implemented / Requires credentials | mapping unit-tested (lookalike tiers, retargeting, exclusions, budget change); live calls untested until META_APP_ID/SECRET exist |
| Klaviyo flows (per-business read-only key) + flow coverage check | Implemented / Requires credentials | coverage unit-tested; API untested without a key |
| Briefing emails (Klaviyo event → flow by default; Resend optional) | Implemented / Requires credentials | needs KLAVIYO_PRIVATE_KEY and a flow in Klaviyo |
| Daily cron: integration sync → monitoring → briefings → emails | Implemented | once a day on Vercel Hobby; Shopify webhooks give real-time orders |

## Learning drill and Meta funnel check (added 13 Dec 2026)

| Feature | Status | Notes |
| --- | --- | --- |
| Explicit Data API grants (migration 0900) | Tested | new Supabase projects grant nothing by default; reproduced the `permission denied` failure locally, fixed, 32/32 integration tests |
| Flashcards from published principles (generated) and from a source's extracted concepts / Q&A / mistakes (stored) | Tested | no AI call; learners see source cards only after the source is published (integration test) |
| Spaced repetition (SM-2 variant, 4 grades) with per-user private state | Tested | unit tests for scheduling; RLS test for privacy; e2e reveal and grade |
| "Apply to my business" tutor | Implemented | opens the mentor with the card and the business details; one budget-guarded AI message; answer quality depends on approved knowledge |
| Meta Funnel Check (manual ad-set entry, deterministic rules) | Tested | rules: TOF exclusions, early retargeting, retargeting without TOF, lookalike overlap and source size, scaling step and saturation, small retargeting scaling, engagement post ID reuse, retargeting repeating TOF ad; each finding states its basis |
| Meta Ads API connection (pull campaigns automatically) | Requires credentials | needs a Meta app with ads_read, app review and the owner's OAuth approval |
| Rule thresholds tied to approved principles | Not started | thresholds are labelled defaults until matching principles are approved |

## Later phases

| Feature | Phase | Status |
| --- | --- | --- |
| Concept Explorer, Q&A library, Relationship Vault, AI evaluation dashboard | 3 | Not started |
| Business memory in mentor context | 3 | Implemented (30-day totals, open alerts, experiments, strategies) |
| Authorized custom voice, TTS | 5 | Not started; requires external approval |
| Mentor handover experience, public launch | 5 | Not started |
