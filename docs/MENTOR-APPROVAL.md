# Mentor approval

```
Draft ─► AI extracted ─► Editorial review ─► Awaiting mentor approval ─► Approved ─► Published
                                 │                     │      │                         │
                                 ▼                     ▼      ▼                         ▼
                         Requires revision         Rejected  Requires revision     Withdrawn / Retired
```

| Who | Can |
| --- | --- |
| `knowledge_editor`, `platform_admin`, `platform_owner` | create and edit drafts, move to review, submit for approval, publish **approved** items, retire |
| `mentor_reviewer` | approve, reject, request revision, **withdraw** (including a live version while an edit is in review) |

Enforced in the database (`transition_knowledge`), mirrored in `src/lib/knowledge/workflow.ts` for the UI. Every transition writes `knowledge_reviews` and `audit_logs` with the reviewer and time.

- Editing a published principle sends it back to editorial review and bumps its version; the previously published version keeps serving until replaced or withdrawn.
- Withdrawal removes the item from retrieval immediately. Past answers keep their historical citations.
- Users can flag an answer as inaccurate; this opens a **knowledge conflict** for staff review.
- AI-generated diagnostic questions are stored separately (`ai_diagnostic_extensions`) from the original teaching.

## Consent and likeness

Admin → **Mentor Profile & Consent** records append-only consent decisions (name, likeness, voice, course material, public copy, public launch) with evidence. Branding appears only when `ENABLE_MENTOR_BRANDING`, the runtime flag, and name consent are all present; portraits additionally need likeness consent. **No consent is recorded by the seed script.**
