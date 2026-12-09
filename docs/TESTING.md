# Testing

| Suite | Command | Needs | What it covers |
| --- | --- | --- | --- |
| Unit | `npm run test:unit` | nothing | calculators, money, chunker, language and sensitive-data detection, file validation, workflow rules, principle codes, citations and injection sanitising, fallback, env validation, cost maths |
| Integration | `npm run test:integration` | local Supabase (`npx supabase start`) | tenant isolation and RLS, staff cannot read tenant data, role permissions, workflow RPC (editor cannot approve, status not directly writable), publish → retrieval, edit keeps live version, withdrawal removes from retrieval, SHA-256 dedupe, concurrent budget reservations, finalize/release; Phase 2: vault publish rules and edit guard, quiz answer hiding and server grading, decisions and debates private to the owner, users cannot forge mentor debate turns |
| AI evaluation | `npm run test:eval` | `AI_PROVIDER_API_KEY` for the 6 LLM scenarios | 12 required scenarios (`tests/eval/scenarios.ts`) |
| End-to-end | `npm run build && npm run test:e2e` | local Supabase + seed; `PW_CHROME_PATH` if Playwright browsers cannot download | marketing sections and honest labels, live calculator, legal pages, invite-only signup and waitlist, auth redirect, admin upload, draft → review → mentor approval → publish → cited in chat → withdrawal, mobile overflow and drawer, axe WCAG A/AA scans; Phase 2: academy lesson completion and quiz grading, Decision Lab not-recommended path, new case study stays hidden as a draft |

## Last recorded run (9 Dec 2026, local)

- ESLint: 0 errors, 0 warnings. TypeScript: 0 errors. `next build`: succeeded.
- Unit + integration + eval: **89 passed, 6 skipped** (15 files) (the LLM scenarios; no API key).
- Playwright: **18 passed** (desktop + Pixel 7 emulation, system Chrome). One earlier run had a colour-contrast failure on `/` that did not reproduce on rerun; likely an axe scan during a fade-in animation.
- Additional axe scan of 14 signed-in app and admin pages: no serious or critical violations.

Not yet covered (features not built): debate sessions, metric imports, recommendation generation, Shopify webhooks, notification de-duplication.
