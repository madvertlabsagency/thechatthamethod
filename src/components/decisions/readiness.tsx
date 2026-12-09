import { Badge, type Tone } from "@/components/ui/primitives";
import { READINESS_LABEL, type Readiness } from "@/lib/decisions/checklists";

const TONE: Record<Readiness, Tone> = { ready: "success", proceed_cautiously: "warning", needs_information: "warning", needs_validation: "indigo", high_risk: "critical", not_recommended: "critical" };
export function ReadinessBadge({ r }: { r: string | null }) {
  if (!r) return <Badge>not assessed</Badge>;
  return <Badge tone={TONE[r as Readiness] ?? "neutral"}>{READINESS_LABEL[r as Readiness] ?? r}</Badge>;
}
export const FINAL_LABEL: Record<string, string> = { proceed: "Proceed", proceed_with_test: "Proceed with a test", postpone: "Postponed", reject: "Rejected" };
export const OUTCOME_LABEL: Record<string, string> = { better: "Better than expected", as_expected: "As expected", mixed: "Mixed", worse: "Worse than expected" };
