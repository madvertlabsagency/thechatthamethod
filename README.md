# The Chhatta Method

**eCommerce Intelligence & Mentorship Platform.** *Don't just learn eCommerce. Learn how to think eCommerce.*

A multi-tenant SaaS that turns a mentor's documented, **mentor-approved** teachings into a structured principles engine and an AI mentor that answers with citations, applied to each user's own business data.

> Private prototype. Mentor name and likeness are shown only when `ENABLE_MENTOR_BRANDING` is on **and** consent is recorded in the admin portal. The AI never claims to be a real person.

## Stack

- Next.js 16 (App Router, Turbopack, `src/proxy.ts`), React 19, Tailwind CSS 4, Motion
- Supabase: Postgres + RLS, Auth, Storage, pgvector, full-text and trigram search
- Anthropic Claude via `@anthropic-ai/sdk` (optional), OpenAI-compatible or Voyage embeddings (optional)
- Vitest (unit, integration, eval) and Playwright + axe (end-to-end, accessibility)

## Quick start (local)

Requirements: Node 22+, Docker.

```bash
npm install
npx supabase start                    # local Postgres, Auth, Storage
cp .env.example .env.local            # fill Supabase values from `npx supabase status`
npx supabase db reset                 # apply migrations
SEED_ADMIN_PASSWORD=choose-one npm run seed   # founder admin + fictional demo data
npm run dev                           # http://localhost:3000
```

Log in with `SEED_ADMIN_EMAIL` (default `founder@chhatta.local`). The seed account has `platform_owner`, `mentor_reviewer` and `knowledge_editor` for local development only.

Without AI keys the app runs in an honest degraded mode: chat answers are **retrieval-only** (clearly labelled), AI extraction is skipped (principles are created manually) and search is keyword-based.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint, TypeScript |
| `npm run test:unit` | Pure logic tests |
| `npm run test:integration` | RLS, workflow, retrieval, budgets against local Supabase |
| `npm run test:eval` | AI evaluation scenarios (LLM ones run only with `AI_PROVIDER_API_KEY`) |
| `npm run test:e2e` | Playwright (set `PW_CHROME_PATH` to use an installed Chrome) |
| `npm run seed` | Idempotent local seed |
| `npm run admin:grant -- <email> <role...>` | Grant platform roles |
| `npm run db:reset` | Re-apply migrations locally |

## Documentation

See [`docs/`](docs): product vision, architecture, database, AI intelligence, ingestion, mentor approval, security, cost controls, deployment, testing, **implementation status** and the public launch checklist. Development rules for AI agents live in [`CLAUDE.md`](CLAUDE.md).
