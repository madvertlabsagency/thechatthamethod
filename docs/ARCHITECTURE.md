# Architecture

```
Browser ──► Next.js 16 (Vercel or Node host)
              ├─ src/proxy.ts            session refresh + optimistic redirect for /app, /admin
              ├─ (marketing) (auth)      public pages, Supabase Auth (password, magic link, invite)
              ├─ (app)/app               user workspace (RLS client, user identity)
              ├─ admin/                  knowledge staff portal (requireRole + RLS)
              └─ api/
                   chat                  SSE mentor chat (same-origin check)
                   admin/knowledge/upload multipart upload → private storage → job queue
                   cron/process-jobs     Bearer CRON_SECRET worker
                   health, me/export
            ──► Supabase Postgres (RLS on every table) + Storage (private buckets) + Auth
            ──► Anthropic (optional)  ──► Embeddings provider (optional)
```

## Key decisions

- **Database is the authority.** Permissions are RLS policies and security-definer helpers (`is_knowledge_staff`, `can_access_business`, ...). The knowledge workflow is the `transition_knowledge` RPC; column-level grants stop clients writing `status`.
- **Two Supabase clients.** `createClient()` acts as the signed-in user (RLS applies). `createServiceClient()` is used only after an explicit authorization check, for writes that users must not do directly (messages, usage, audit).
- **Jobs without a persistent worker.** Ingestion jobs live in `ingestion_jobs` and are claimed with `SKIP LOCKED`. They run via `after()` right after upload, a scheduled cron route, and a manual "Run queue now" button. Retries use exponential backoff and a dead-letter state.
- **AI behind interfaces.** `ChatProvider` and `EmbeddingProvider` (`src/lib/ai/types.ts`). With no provider configured the app degrades to retrieval-only chat and keyword search, and says so.
- **Routing.** Routine chat uses `AI_CHAT_MODEL` (Haiku); decision-like questions route to `AI_REASONING_MODEL` (Opus) (`routeModel`).
- **Money** is integer minor units with an explicit currency; mixing currencies throws.

## Directory map

| Path | Contents |
| --- | --- |
| `src/lib/auth` | session, roles, `requireRole` (uses `forbidden()`) |
| `src/lib/knowledge` | validation, extraction, chunking, language and sensitive-data detection, ingestion jobs, retrieval, workflow mirror |
| `src/lib/mentor` | chat orchestration, citations, fallback, tools, branding |
| `src/lib/ai` | providers, prompts, budget |
| `src/lib/business` | money, calculators, schema |
| `src/components` | `ui/` primitives, `brand/`, `app/`, `admin/`, `mentor/`, `marketing/` |
