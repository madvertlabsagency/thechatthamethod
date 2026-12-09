# Security

- **Tenant isolation:** RLS on every table; business and conversation data limited to workspace members/owners with **no staff bypass**. Verified by `tests/integration/rls.test.ts`.
- **Least privilege:** service-role client only after `requireUser`/`requireRole`; usage RPCs not executable by end users; status columns not client-writable.
- **Secrets:** server-only modules (`import "server-only"`); env validated with zod; structured logs redact keys and tokens; `.env*` ignored by git.
- **Auth:** Supabase Auth (password, magic link), invite-only beta via single-use hashed tokens (7-day expiry), `getClaims` in the proxy, `getUser` for authorization.
- **Headers:** CSP, `X-Frame-Options`/`frame-ancestors 'none'`, `nosniff`, strict referrer policy, permissions policy (microphone self only).
- **Uploads:** extension + magic-byte validation, size limits, SHA-256 dedupe, private buckets, signed URLs only.
- **Prompt injection:** retrieved content wrapped and sanitised; system prompt instructs the model to treat it as data; invented citation markers stripped.
- **Cron:** Bearer secret with timing-safe comparison. Chat and upload APIs check same-origin.
- **Audit:** approvals, publishing, consent, role, flag, budget and pricing changes, uploads and deletions are logged.
- **Data rights:** users can export (`/api/me/export`) and delete their account.

Before public launch: external penetration test, dependency audit, Supabase security advisor review, backup restore drill.
