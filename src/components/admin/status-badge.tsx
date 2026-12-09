import { Badge, type Tone } from "@/components/ui/primitives";
import { STATUS_LABEL, type KnowledgeStatus } from "@/lib/knowledge/workflow";

const TONE: Record<KnowledgeStatus, Tone> = {
  draft: "neutral", ai_extracted: "violet", editorial_review: "cyan", awaiting_mentor_approval: "warning",
  approved: "indigo", published: "success", rejected: "critical", requires_revision: "warning",
  superseded: "neutral", retired: "neutral", withdrawn: "critical",
};

export function StatusBadge({ status }: { status: string }) {
  const s = status as KnowledgeStatus;
  return <Badge tone={TONE[s] ?? "neutral"}>{STATUS_LABEL[s] ?? status}</Badge>;
}

export function JobBadge({ status }: { status: string }) {
  const tone: Tone = status === "succeeded" ? "success" : status === "running" ? "cyan" : status === "queued" ? "neutral" : status === "cancelled" ? "neutral" : "critical";
  return <Badge tone={tone}>{status}</Badge>;
}
