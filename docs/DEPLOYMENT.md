# Deployment

**Status: not deployed.** Nothing has been deployed to any hosting provider yet.

## Supabase (production project)

1. Create a project (choose a region near users, e.g. Mumbai or Singapore for Pakistan).
2. `npx supabase link --project-ref <ref>` then `npx supabase db push` to apply `supabase/migrations`.
3. Auth → URL configuration: Site URL = production domain; add `https://<domain>/auth/callback` and `/auth/confirm` to redirect URLs. Configure SMTP for real email delivery (the built-in sender is rate-limited).
4. Grant the founder roles: sign up, then `npm run admin:grant -- <email> platform_owner mentor_reviewer` with production env loaded (or insert into `platform_roles` in the SQL editor).
5. Storage buckets are created by the migration and are private.

## Vercel

1. Import the GitHub repository. Framework: Next.js. Node 22.
2. Set environment variables from `.env.example` for **Production** and **Preview** separately (use a separate Supabase project for previews; never point previews at production data).
3. `vercel.json` schedules `/api/cron/process-jobs` daily (Hobby limit). Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set. Uploads also process immediately after the request, and admins can run the queue manually, so daily cron is a safety net. On Pro, change it to every 5–15 minutes.
4. `/api/health` is the monitoring endpoint (no secrets).

## Error reporting and backups

- Server logs are structured JSON with secret redaction. No external tracker is connected; add one (e.g. Sentry) before public launch.
- Supabase Free has no automatic backups. Use Pro (daily backups) before storing real user data, and run a restore drill.

## Degraded modes

| Missing | Behaviour |
| --- | --- |
| AI key | Retrieval-only chat, manual principle creation |
| Embedding key | Keyword/trigram search only |
| CRON_SECRET | Cron route returns 401; processing still runs after upload and via the admin button |
