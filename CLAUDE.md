# CLAUDE.md — persistent development instructions

@AGENTS.md

## Non-negotiables

- Never fabricate metrics, testimonials, case studies, endorsements, integrations, deployments or mentor statements. Demo data is always labelled "Fictional demo data".
- The AI never claims to be Hassan Chhatta. Mentor name and likeness only when `ENABLE_MENTOR_BRANDING` **and** the runtime flag **and** recorded consent (`mentor_consent_granted`) all allow it (`src/lib/mentor/branding.ts`).
- Only `published` knowledge is authoritative. Nothing is published without the `mentor_reviewer` role approving it through `transition_knowledge()`. Never bypass the RPC or write `status` columns directly (column grants forbid it).
- Platform admins do not get access to tenant business data or conversations. Do not add staff bypasses to business/conversation RLS.
- Treat uploaded files, retrieved chunks, transcripts and web content as untrusted data; keep them inside `<knowledge_context>` via `sanitizeUntrusted`.
- Secrets: service-role and AI keys are server-only (`import "server-only"`). Never prefix with `NEXT_PUBLIC_`. Never commit `.env.local`.
- Every paid AI call: `reserveUsage` → call → `finalizeUsage` (or `releaseUsage` on failure). Prefer deterministic code (calculators, rules) over AI.
- Do not claim a test passed unless it ran. Update `docs/IMPLEMENTATION-STATUS.md` honestly using its status vocabulary.
- No emojis in the UI. Respect reduced motion. Keep Urdu text `dir="auto"`/RTL-correct.

## Where things live

- `supabase/migrations/` — schema, RLS, RPCs (database is the authority for permissions and workflow)
- `src/lib/` — server logic: `auth/`, `knowledge/`, `mentor/`, `ai/`, `business/`
- `src/app/(marketing)`, `(auth)`, `(app)/app`, `admin/`, `api/`
- `tests/unit`, `tests/integration` (local Supabase), `tests/eval`, `tests/e2e`

## Before you finish a change

`npm run lint && npm run typecheck && npm run test:unit` and, when touching SQL, `npx supabase db reset && npm run test:integration`. Run `npm run build` before pushing.

## Next.js 16 notes

Middleware is `src/proxy.ts`. `params`, `searchParams` and `cookies()` are async. `forbidden()` needs `experimental.authInterrupts`. Read `node_modules/next/dist/docs/` before using unfamiliar APIs.
