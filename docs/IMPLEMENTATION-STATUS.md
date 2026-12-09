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

## Later phases

| Feature | Phase | Status |
| --- | --- | --- |
| Academy, courses, quizzes | 2 | Not started |
| Debate room, decision lab | 2 | Not started |
| Case studies, frameworks, Q&A library, experience and relationship vaults | 2 | Not started (tables exist) |
| AI evaluation dashboard | 2 | Not started |
| Business memory, decision journal | 3 | Not started (tables exist for memories) |
| Manual/CSV metric imports, monitoring rules, daily briefing | 3 | Not started |
| Shopify integration and webhooks | 4 | Not started |
| Authorized custom voice, TTS | 5 | Not started; requires external approval |
| Mentor handover experience, public launch | 5 | Not started |
