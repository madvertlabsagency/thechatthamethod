/**
 * Mirror of the database workflow in transition_knowledge(). The database is the
 * authority; this module drives which actions the UI offers and is unit-tested
 * against the same rules.
 */
export const KNOWLEDGE_STATUSES = [
  "draft", "ai_extracted", "editorial_review", "awaiting_mentor_approval", "approved", "published",
  "rejected", "requires_revision", "superseded", "retired", "withdrawn",
] as const;
export type KnowledgeStatus = (typeof KNOWLEDGE_STATUSES)[number];

export const STATUS_LABEL: Record<KnowledgeStatus, string> = {
  draft: "Draft",
  ai_extracted: "AI extracted",
  editorial_review: "Editorial review",
  awaiting_mentor_approval: "Awaiting mentor approval",
  approved: "Approved",
  published: "Published",
  rejected: "Rejected",
  requires_revision: "Requires revision",
  superseded: "Superseded",
  retired: "Retired",
  withdrawn: "Withdrawn",
};

type Actor = { editor: boolean; mentor: boolean };

const EDITOR_MOVES: Array<[KnowledgeStatus[], KnowledgeStatus]> = [
  [["draft", "ai_extracted", "requires_revision", "rejected"], "editorial_review"],
  [["draft"], "ai_extracted"],
  [["editorial_review"], "awaiting_mentor_approval"],
  [["editorial_review"], "draft"],
  [["approved"], "published"],
  [["published"], "retired"],
];
const MENTOR_MOVES: Array<[KnowledgeStatus[], KnowledgeStatus]> = [
  [["awaiting_mentor_approval"], "approved"],
  [["awaiting_mentor_approval"], "rejected"],
  [["awaiting_mentor_approval", "editorial_review"], "requires_revision"],
  [["approved", "published"], "withdrawn"],
];

const LIVE_WITHDRAWABLE: KnowledgeStatus[] = ["editorial_review", "awaiting_mentor_approval", "requires_revision", "rejected"];

/** `hasLiveVersion`: the principle has a published version still served while an edit is in review. */
export function allowedTransitions(from: KnowledgeStatus, actor: Actor, opts: { hasLiveVersion?: boolean } = {}): KnowledgeStatus[] {
  const out = new Set<KnowledgeStatus>();
  if (actor.mentor && opts.hasLiveVersion && LIVE_WITHDRAWABLE.includes(from)) out.add("withdrawn");
  if (actor.editor) for (const [froms, to] of EDITOR_MOVES) if (froms.includes(from)) out.add(to);
  if (actor.mentor) for (const [froms, to] of MENTOR_MOVES) if (froms.includes(from)) out.add(to);
  return [...out];
}

export const TRANSITION_LABEL: Partial<Record<KnowledgeStatus, string>> = {
  editorial_review: "Move to editorial review",
  ai_extracted: "Mark AI extracted",
  awaiting_mentor_approval: "Submit for mentor approval",
  draft: "Return to draft",
  approved: "Approve",
  rejected: "Reject",
  requires_revision: "Request revision",
  published: "Publish",
  retired: "Retire",
  withdrawn: "Withdraw approval",
};

/** Only these statuses may be used as mentor-specific authority. */
export function isAuthoritative(status: KnowledgeStatus) {
  return status === "published";
}
