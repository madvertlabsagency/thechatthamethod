import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, FlaskConical, HelpCircle, History } from "lucide-react";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Markdown } from "@/components/ui/markdown";
import { AiReviewButton, RecordDecisionForm, ReviewOutcomeForm, UpdateAnswersForm } from "@/components/decisions/decision-forms";
import { FINAL_LABEL, ReadinessBadge } from "@/components/decisions/readiness";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { DECISION_TYPES, recurringMistakes, type Answer, type Assessment, type PastDecision } from "@/lib/decisions/checklists";
import { breakEvenRoas } from "@/lib/business/calculators";
import { fromMinor } from "@/lib/business/money";
import { aiConfigured } from "@/lib/env";
import { formatDate } from "@/lib/utils";

function List({ items, icon, empty }: { items: string[]; icon: React.ReactNode; empty: string }) {
  return items.length ? (
    <ul className="space-y-2 text-sm text-fg-2">{items.map((x) => <li key={x} className="flex gap-2"><span className="mt-0.5 shrink-0">{icon}</span>{x}</li>)}</ul>
  ) : <p className="text-sm text-fg-3">{empty}</p>;
}

export default async function DecisionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: d } = await supabase.from("decisions").select("*").eq("id", id).maybeSingle();
  if (!d) notFound();
  const a = d.assessment as Assessment;
  const [{ data: versions }, { data: biz }, { data: past }] = await Promise.all([
    d.principle_version_ids.length ? supabase.from("principle_versions").select("id, code, title, content").in("id", d.principle_version_ids) : Promise.resolve({ data: [] as { id: string; code: string; title: string; content: Record<string, unknown> }[] }),
    d.business_id ? supabase.from("businesses").select("brand_name, currency, is_demo, average_order_value_minor, avg_product_cost_minor, avg_shipping_cost_minor, payment_processing_pct, return_rate_pct").eq("id", d.business_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("decisions").select("id, title, decision_type, created_at, answers, outcome_rating, lessons").neq("id", id).eq("status", "reviewed"),
  ]);
  const warnings = recurringMistakes(d.decision_type, d.answers as Record<string, Answer>, (past ?? []) as PastDecision[]);
  let unit: ReturnType<typeof breakEvenRoas> | null = null;
  if (biz?.average_order_value_minor && biz.avg_product_cost_minor != null) {
    try {
      unit = breakEvenRoas({ price: fromMinor(biz.average_order_value_minor, biz.currency)!, productCost: fromMinor(biz.avg_product_cost_minor, biz.currency)!, shippingCost: fromMinor(biz.avg_shipping_cost_minor, biz.currency) ?? 0, paymentFeePct: Number(biz.payment_processing_pct ?? 0), returnRatePct: Number(biz.return_rate_pct ?? 0) });
    } catch { unit = null; }
  }
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow={`Decision Lab · ${DECISION_TYPES[d.decision_type]?.label}`} title={d.title}
        description={<>{biz ? <>{biz.brand_name}{biz.is_demo && <Badge tone="warning" className="ml-2">Fictional demo data</Badge>} · </> : null}{formatDate(d.created_at)}</>} />
      {warnings.length > 0 && (
        <Notice tone="warning" className="mb-5" title="From your own Decision Journal">
          <ul className="space-y-1">{warnings.map((w) => <li key={w.decisionId}><Link className="underline" href={`/app/decision-lab/${w.decisionId}`}>{formatDate(w.date)}</Link>: {w.message}</li>)}</ul>
        </Notice>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Surface className="p-5">
          <SectionTitle aside={<ReadinessBadge r={d.readiness} />}>Readiness assessment</SectionTitle>
          <p className="text-sm text-fg-2"><span className="text-fg">Why: </span>{a.rule}</p>
          <p className="mt-1 text-xs text-fg-3">{a.counts.yes} yes · {a.counts.no} no · {a.counts.unknown} not sure, out of {a.counts.total} checks. Rule order: two critical No → not recommended; one critical No → high risk; critical unknown → more information; open testable assumption → validation; any other No/unknown → proceed cautiously; all Yes → ready.</p>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <div><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Risks</p><List items={a.risks} icon={<AlertTriangle className="size-4 text-critical" />} empty="No risks flagged by your answers." /></div>
            <div><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Positive factors</p><List items={a.positives} icon={<CheckCircle2 className="size-4 text-success" />} empty="None confirmed yet." /></div>
            <div><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Missing information</p><List items={a.missingInformation} icon={<HelpCircle className="size-4 text-warning" />} empty="Nothing missing." /></div>
            <div><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Recommended tests</p><List items={a.recommendedTests} icon={<FlaskConical className="size-4 text-indigo-soft" />} empty="No tests needed by the checklist." /></div>
          </div>
        </Surface>
        <div className="space-y-5">
          {unit && (
            <Surface className="p-5">
              <SectionTitle>From your business profile</SectionTitle>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-fg-3">Contribution margin</dt><dd className="tabular-nums">{biz!.currency} {unit.contributionMarginPerOrder}</dd></div>
                <div><dt className="text-xs text-fg-3">Break-even ROAS</dt><dd className="tabular-nums">{unit.breakEvenRoas ?? "not profitable"}</dd></div>
              </dl>
              <p className="mt-2 text-[11px] text-fg-3">Calculated from averages you entered. {unit.formula}</p>
            </Surface>
          )}
          <Surface className="p-5">
            <SectionTitle>Relevant approved principles</SectionTitle>
            {versions?.length ? (
              <ul className="space-y-3 text-sm">{versions.map((v) => (
                <li key={v.id}><Link href={`/app/principles/${v.code}`} className="font-medium hover:underline">{v.code} · {v.title}</Link><p className="text-xs text-fg-2">{String((v.content as Record<string, unknown>)?.simplified_explanation ?? "").slice(0, 220)}</p></li>
              ))}</ul>
            ) : <p className="text-sm text-fg-3">No approved principle matched this decision yet. The checklist above is general business logic.</p>}
          </Surface>
          <Surface className="p-5">
            <SectionTitle>AI review</SectionTitle>
            {d.ai_analysis ? (<><Badge tone="indigo" className="mb-2">AI interpretation</Badge><Markdown text={d.ai_analysis} /></>) : <p className="mb-3 text-sm text-fg-3">{aiConfigured() ? "Optional: alternatives and an action plan. Uses AI budget." : "AI is not configured. The checklist assessment is complete on its own."}</p>}
            {aiConfigured() && <div className="mt-3"><AiReviewButton id={d.id} /></div>}
          </Surface>
        </div>
      </div>
      <Surface className="mt-5 p-5">
        <SectionTitle>Update your answers</SectionTitle>
        <UpdateAnswersForm id={d.id} type={d.decision_type} answers={d.answers as Record<string, Answer>} />
      </Surface>
      <Surface className="mt-5 p-5">
        <SectionTitle aside={d.final_decision ? <Badge tone="indigo">{FINAL_LABEL[d.final_decision]}</Badge> : null}>Your decision</SectionTitle>
        <RecordDecisionForm id={d.id} d={d} />
      </Surface>
      {d.status !== "draft" && (
        <Surface className="mt-5 p-5">
          <SectionTitle aside={<History className="size-4 text-fg-3" />}>Review the outcome</SectionTitle>
          <ReviewOutcomeForm id={d.id} d={d} />
        </Surface>
      )}
    </div>
  );
}
