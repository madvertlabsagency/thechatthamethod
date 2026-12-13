import Link from "next/link";
import { Layers } from "lucide-react";
import { EmptyState, Notice, PageHeader, Stat, Surface } from "@/components/ui/primitives";
import { FlashcardSession, type SessionCard } from "@/components/learning/flashcard-session";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { applyPrompt, principleCards, type StudyCard } from "@/lib/learning/cards";

export const metadata = { title: "Flashcards" };
const NEW_PER_SESSION = 15;

export default async function FlashcardsPage({ searchParams }: { searchParams: Promise<{ topic?: string; business?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/app/flashcards");
  const supabase = await createClient();
  const [{ data: versions }, { data: stored }, { data: reviews }, { data: businesses }] = await Promise.all([
    supabase.from("principle_versions").select("principle_id, code, title, category, content").is("superseded_at", null),
    supabase.from("flashcards").select("id, front, back, topic, knowledge_sources(title)"),
    supabase.from("card_reviews").select("card_key, due_at, repetitions, lapses").eq("user_id", user.id),
    supabase.from("businesses").select("id, brand_name, product_category, products_summary, business_stage, country, is_demo").is("archived_at", null).order("created_at"),
  ]);
  const all: StudyCard[] = [
    ...(versions ?? []).flatMap((v) => principleCards(v as Parameters<typeof principleCards>[0])),
    ...(stored ?? []).map((f) => ({
      key: `f:${f.id}`, front: f.front, back: f.back, topic: f.topic,
      origin: { kind: "flashcard" as const, sourceTitle: (f.knowledge_sources as unknown as { title: string } | null)?.title ?? null },
    })),
  ];
  const topics = [...new Set(all.map((c) => c.topic).filter((t): t is string => !!t))].sort();
  const pool = sp.topic ? all.filter((c) => c.topic === sp.topic) : all;
  const byKey = new Map((reviews ?? []).map((r) => [r.card_key, r]));
  const now = new Date().getTime();
  const due = pool.filter((c) => { const r = byKey.get(c.key); return r && Date.parse(r.due_at) <= now; });
  const fresh = pool.filter((c) => !byKey.has(c.key)).slice(0, NEW_PER_SESSION);
  const learned = pool.filter((c) => (byKey.get(c.key)?.repetitions ?? 0) >= 2).length;
  const biz = (businesses ?? []).find((b) => b.id === sp.business) ?? (businesses ?? []).find((b) => !b.is_demo) ?? null;
  const session: SessionCard[] = [...due, ...fresh].map((c) => ({
    key: c.key, front: c.front, back: c.back, topic: c.topic, isNew: !byKey.has(c.key),
    originLabel: c.origin.kind === "principle" ? `Approved principle ${c.origin.code}` : `Approved source${c.origin.sourceTitle ? `: ${c.origin.sourceTitle}` : ""}`,
    principleCode: c.origin.kind === "principle" ? c.origin.code : null,
    applyHref: `/app/mentor?${new URLSearchParams({ q: applyPrompt(c, biz), ...(biz ? { business: biz.id } : {}) }).toString()}`,
  }));
  const upcoming = (reviews ?? []).filter((r) => Date.parse(r.due_at) > now).sort((a, b) => a.due_at.localeCompare(b.due_at))[0];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Learning" title="Flashcards" description="Cards come only from approved principles and published lecture sources. Hard cards come back sooner and easy ones later, so you keep revising the ones you forget." />
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Due now" value={due.length} />
        <Stat label="New in this session" value={fresh.length} />
        <Stat label="Learned (2+ correct)" value={`${learned} / ${pool.length}`} />
        <Stat label="Examples use" value={biz ? biz.brand_name : "No business"} hint={biz ? undefined : "Add a business to get examples about your product"} />
      </div>
      {topics.length > 1 && (
        <nav aria-label="Topics" className="mb-5 flex flex-wrap gap-2 text-xs">
          <Link href="/app/flashcards" className={`rounded-full border px-3 py-1 ${!sp.topic ? "border-cyan-300/60 text-fg" : "border-line text-fg-2 hover:text-fg"}`}>All</Link>
          {topics.map((t) => <Link key={t} href={`/app/flashcards?topic=${encodeURIComponent(t)}`} className={`rounded-full border px-3 py-1 ${sp.topic === t ? "border-cyan-300/60 text-fg" : "border-line text-fg-2 hover:text-fg"}`} dir="auto">{t}</Link>)}
        </nav>
      )}
      {!all.length ? (
        <EmptyState icon={<Layers className="size-6" />} title="No approved cards yet">
          Cards appear here after lecture notes are uploaded, their principles are approved by the mentor reviewer, and the source is published.
        </EmptyState>
      ) : session.length ? (
        <FlashcardSession cards={session} />
      ) : (
        <Surface className="p-6 text-center">
          <p className="font-medium">Is waqt koi card due nahi.</p>
          <p className="mt-1 text-sm text-fg-2">{upcoming ? `Next review: ${new Date(upcoming.due_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })} (PKT).` : "Sab cards ho gaye."}</p>
        </Surface>
      )}
      <Notice className="mt-6" tone="neutral" title="How examples work">
        &quot;Apply to my business&quot; opens the mentor with this card and your business details. The mentor explains it with your product, labels anything beyond the approved notes as AI Interpretation, then asks you a question. That uses one AI message from your budget.
      </Notice>
    </div>
  );
}
