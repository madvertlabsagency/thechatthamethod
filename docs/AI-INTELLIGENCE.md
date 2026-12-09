# AI intelligence

## Chat pipeline (`src/lib/mentor/chat.ts`)

1. Authenticate; rate limit (8 messages/minute/user); load or create the conversation through RLS.
2. Load business context (only a business the user can access), the last 12 turns and the running summary.
3. **Retrieve** with `search_knowledge` (hybrid: full-text + trigram + vector, fused by reciprocal rank). Only published principle versions and chunks of published sources with recorded rights, filtered by the caller's visibility.
4. Build citations `[P#]` (approved principle), `[S#]` (approved source excerpt), `[B1]` (business data). Retrieved text is wrapped in `<knowledge_context>` and sanitised so it cannot close the wrapper.
5. **Reserve budget** (`reserve_ai_usage`), then stream from the provider with tools:
   `search_approved_knowledge`, `get_business_context`, `calculate_contribution_margin`, `calculate_break_even_roas` (all deterministic and zod-validated).
6. Strip citation markers that were never provided, store the used ones in `message_citations`, finalise usage with actual tokens.
7. If AI is not configured, the budget is exhausted, or the provider fails: a **retrieval-only answer** that is clearly labelled as not AI-generated.

## System prompt

`src/lib/ai/prompts/mentor-system.ts`, versioned (`MENTOR_PROMPT_VERSION`). It encodes: knowledge priority order, response labels, never claiming to be the mentor, asking for missing data before recommending, not inventing case studies, contacts or statistics, treating retrieved content as untrusted, replying in the user's language (English, Urdu, Roman Urdu). Changing it requires running the evaluation suite.

## Model routing

| Use | Variable | Default |
| --- | --- | --- |
| Routine chat | `AI_CHAT_MODEL` | `claude-haiku-5-5` |
| Decision-like questions (scale, budget, pricing, launch, …) or long messages | `AI_REASONING_MODEL` | `claude-opus-5-5` |
| Extraction from sources | `AI_EXTRACTION_MODEL` | `claude-haiku-5-5` |

Effort is set to `low` for chat and extraction to control cost and latency. The system prompt is cached (prompt caching) to cut repeat input cost.

## Modes

Fatherly Mentor, Friendly Business Partner, Strict Business Coach, Teacher, Strategic Advisor, Examiner, Execution Advisor, Research Assistant, or Auto. Modes change tone and structure, never the knowledge rules.

## Evaluation

`tests/eval/scenarios.ts` lists the 12 required scenarios with expected behaviours. Deterministic ones run in CI; LLM-graded ones run when `AI_PROVIDER_API_KEY` is set (`npm run test:eval`, a few cents per run with Haiku).
