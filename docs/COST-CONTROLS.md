# Cost controls

Target: **under $20/month** during the prototype.

## Enforcement

`reserve_ai_usage` takes an advisory lock and refuses a call if `spent + reserved + estimate` would exceed any of: global monthly cap ($20), per-workspace daily ($1), per-user daily ($0.50). Actual cost is recorded by `finalize_ai_usage`; failures release the reservation. Limits and model prices are editable by the platform owner (Admin → AI Usage, System Settings). Concurrency is tested (20 parallel reservations never exceed the cap).

When a limit is hit the user gets a labelled retrieval-only answer, never a silent failure.

## Estimates (list prices checked 9 Dec 2026)

| Item | Price | Typical cost |
| --- | --- | --- |
| Chat on Haiku 5.5 (~9k input incl. cached prompt, ~600 output) | $0.10 / $0.50 per MTok | ≈ $0.001 per message |
| Chat routed to Opus 5.5 (decision questions) | $4 / $20 per MTok | ≈ $0.04–0.06 per message |
| Extraction on Haiku (24k-token cap per source) | | ≈ $0.003–0.01 per source |
| Embeddings (text-embedding-3-small) | $0.02 per MTok | < $0.01 per 100 pages |
| Supabase | Free: 500 MB database, no automatic backups, pauses after 1 week idle. Pro from $25/month | $0 now; $25/month for production |
| Vercel | Hobby: free, crons limited to once per day (±59 min); Vercel's fair-use terms restrict Hobby to personal, non-commercial use. Pro: $20 per developer seat/month, per-minute crons | $0 now; $20/month for commercial launch |

**Recommendation:** if decision questions are frequent, set `AI_REASONING_MODEL=claude-sonnet-5-5` ($2 / $10) to roughly halve their cost.

Deterministic first: profit calculations, eligibility, workflow and monitoring rules are code, not model calls. Browser speech recognition is free.
