import Link from "next/link";
import { ArrowRight, BookOpen, Brain, Gauge, Layers, MessageSquare, Scale, ShieldCheck, Swords, Upload } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { MentorPresence } from "@/components/brand/mentor-presence";
import { SampleConversation } from "@/components/marketing/sample-conversation";
import { UnitEconomicsDemo } from "@/components/marketing/unit-economics-demo";
import { getMentorPresentation } from "@/lib/mentor/branding";
import { getFlags } from "@/lib/flags";
import { cn } from "@/lib/utils";

function Section({ id, eyebrow, title, intro, children, className }: { id: string; eyebrow: string; title: string; intro?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("mx-auto max-w-6xl scroll-mt-20 px-4 py-20 md:px-6", className)}>
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-indigo-soft">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">{title}</h2>
      {intro && <p className="mt-4 max-w-2xl text-fg-2">{intro}</p>}
      <div className="mt-10">{children}</div>
    </section>
  );
}

const STEPS = [
  { icon: Upload, t: "Teachings are documented", d: "Authorized lectures, notes and course material are uploaded with their ownership and permissions recorded." },
  { icon: Layers, t: "Structured into principles", d: "Each principle records when it applies, when it does not, the reasoning, common mistakes and the original source." },
  { icon: ShieldCheck, t: "Approved by the mentor", d: "Nothing reaches users until the mentor approves it. Approvals are versioned and can be withdrawn." },
  { icon: MessageSquare, t: "Applied to your business", d: "The AI mentor answers from approved knowledge and your own business data, and shows its sources." },
];

const PRINCIPLE_FIELDS = ["Core principle", "When it applies", "When it does not apply", "Reasoning", "Common mistakes", "Practical example", "Metrics to watch", "Source and timestamp", "Confidence and approval"];

const JOURNEYS = [
  { t: "Idea to first sale", d: "Choosing a product, checking margins, building a simple store and running a first small, measured test." },
  { t: "Fixing unprofitable ads", d: "Finding your break-even point, separating creative problems from offer problems, and cutting losses early." },
  { t: "Ready to scale", d: "Checking audience capacity, operations and cash flow before increasing spend." },
];

const faq = (mentor: string | null) => [
  { q: mentor ? `Is this ${mentor} himself?` : "Am I talking to a real person?", a: "No. This is an AI system. It is grounded in teachings that the mentor has reviewed and approved, and it shows where each answer comes from. It never claims to be a person." },
  { q: "Where do the answers come from?", a: "First from approved principles and documented teachings, then from your own business data. General AI knowledge is labelled as such. If there is no approved teaching on a topic, the answer says so." },
  { q: "Who can see my business data and conversations?", a: "Only you and the people you invite to your workspace. Platform administrators do not get automatic access to your conversations or store data." },
  { q: "Does it connect to Shopify?", a: "Not yet. Manual business profiles are available now. A Shopify connection is planned and will be read-only by default." },
  { q: "Can I use it in Urdu or Roman Urdu?", a: "Yes. You can write in English, Urdu or Roman Urdu, and the mentor replies in the language you use." },
  { q: "How do I get access?", a: "The platform is in a private beta. Join the waitlist and you will receive an invitation when places open." },
];

export default async function HomePage() {
  const [m, flags] = await Promise.all([getMentorPresentation(), getFlags()]);
  const primaryHref = flags.publicSignup ? "/signup" : "/waitlist";
  return (
    <>
      {/* 1. Hero */}
      <section aria-labelledby="hero-title" className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-16 md:grid-cols-[1.25fr_1fr] md:px-6 md:pt-24">
        <div>
          <Badge tone="indigo">Private beta · eCommerce Intelligence & Mentorship</Badge>
          <h1 id="hero-title" className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
            {m.branded ? "Welcome to My World." : <>Don&apos;t just learn eCommerce.<br /><span className="bg-gradient-to-r from-indigo via-violet to-cyan bg-clip-text text-transparent">Learn how to think eCommerce.</span></>}
          </h1>
          <p className="mt-5 text-lg text-fg">Real Skills. Real Principles. Real Business.</p>
          <p className="mt-3 max-w-xl text-fg-2">An intelligent environment to learn, think, build, operate and scale eCommerce businesses through documented experience, practical frameworks and intelligent mentorship.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={primaryHref} className={buttonVariants({ size: "lg" })}>Start a Conversation <ArrowRight className="size-4" /></Link>
            <a href="#how" className={buttonVariants({ size: "lg", variant: "outline" })}>Explore the Method</a>
          </div>
          {m.branded && m.title && <p className="mt-6 text-sm text-fg-3">Grounded in the approved teachings of {m.mentorName}, {m.title}. Responses are generated by AI.</p>}
        </div>
        <div className="relative flex justify-center">
          <MentorPresence state="welcome" portraits={m.portraits} name={m.assistantName} />
        </div>
      </section>

      {/* 2. Interactive demonstration */}
      <Section id="demo" eyebrow="See it work" title="Ask Before You Act." intro="A preview of how a mentorship conversation works: it asks for your numbers, does the arithmetic properly, and tells you plainly when a plan will lose money.">
        <SampleConversation assistantName={m.assistantName} />
      </Section>

      {/* 3. How it works */}
      <Section id="how" eyebrow="How The Chhatta Method works" title="Documented experience, not internet opinions." intro="Every answer traces back to teachings the mentor has reviewed. The AI is the interface; the knowledge is curated.">
        <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.t} className="bg-bg p-6">
              <s.icon className="size-5 text-indigo-soft" aria-hidden />
              <p className="mt-4 text-xs text-fg-3">Step {i + 1}</p>
              <p className="mt-1 font-medium">{s.t}</p>
              <p className="mt-2 text-sm text-fg-2">{s.d}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* 4. Principles Engine */}
      <Section id="principles" eyebrow="The Principles Engine" title="Principles with conditions, not slogans." intro="Advice that is right in one situation is wrong in another. Each principle records the conditions under which it applies, so the mentor can tell you when it does not fit your case.">
        <div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PRINCIPLE_FIELDS.map((f) => <li key={f} className="rounded-lg border border-line px-3 py-2 text-sm text-fg-2">{f}</li>)}
          </ul>
          <div className="rounded-2xl border border-line bg-surface p-6">
            <div className="flex items-center justify-between"><p className="font-mono text-xs text-fg-3">EXAMPLE-ADS-001</p><Badge tone="warning">Illustrative format</Badge></div>
            <p className="mt-3 text-lg font-medium">Know your break-even before raising ad spend</p>
            <p className="mt-2 text-sm text-fg-2">Before increasing ad spend, calculate the return on ad spend at which each order stops making money.</p>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="text-xs text-fg-3">Applies when</dt><dd className="text-fg-2">You are running paid ads and plan to increase the budget.</dd></div>
              <div><dt className="text-xs text-fg-3">Does not apply when</dt><dd className="text-fg-2">Ads are a deliberate loss leader with a measured repeat-purchase payback.</dd></div>
            </dl>
            <p className="mt-4 text-xs text-fg-3">This card shows the structure only. It is not a published teaching.</p>
          </div>
        </div>
      </Section>

      {/* 5. Business intelligence */}
      <Section id="intelligence" eyebrow="Business intelligence" title="Your numbers, calculated correctly." intro="Profit maths is done by deterministic calculators, never guessed by the AI. Try it with your own product.">
        <div className="rounded-2xl border border-line bg-surface p-5 md:p-7">
          <div className="mb-5 flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-sm font-medium"><Gauge className="size-4 text-cyan" aria-hidden /> Unit economics and break-even ROAS (USD)</p><Badge tone="success">Live calculator · runs in your browser</Badge></div>
          <UnitEconomicsDemo />
        </div>
      </Section>

      {/* 6. Academy */}
      <Section id="academy" eyebrow="Learning Academy" title="Learn the reasoning, then test it." intro="Lessons will be built from approved principles: explanations, worked examples and quizzes that check whether you can apply an idea, not just repeat it.">
        <div className="flex items-start gap-4 rounded-2xl border border-line p-6">
          <BookOpen className="mt-0.5 size-5 shrink-0 text-violet" aria-hidden />
          <div><p className="font-medium">Available now: &quot;Teach me this&quot; on every published principle</p><p className="mt-1 text-sm text-fg-2">Structured courses and quizzes are in development and will open to beta members in a later phase.</p></div>
        </div>
      </Section>

      {/* 7. Decision intelligence and debate */}
      <Section id="decisions" eyebrow="Decision intelligence" title="Challenge My Strategy." intro="Bring a decision, not just a question. The mentor weighs it against approved principles and your data, argues the other side when you need it, and tells you what evidence would change its view.">
        <div className="grid gap-4 md:grid-cols-3">
          {[{ i: Scale, t: "Ask before you act", d: "Check a decision against your margins and the relevant principles before money is spent." },
            { i: Swords, t: "Debate mode", d: "Defend your plan. The mentor pushes back with reasons and changes its view only on evidence." },
            { i: Brain, t: "Honest uncertainty", d: "When data is missing it asks for it. When teachings do not cover a case it says so." }].map((c) => (
            <div key={c.t} className="rounded-2xl border border-line p-6"><c.i className="size-5 text-indigo-soft" aria-hidden /><p className="mt-4 font-medium">{c.t}</p><p className="mt-2 text-sm text-fg-2">{c.d}</p></div>
          ))}
        </div>
      </Section>

      {/* 8. Business monitoring demonstration */}
      <Section id="monitoring" eyebrow="Business monitoring" title="Problems flagged before they get expensive." intro="With your data connected, the platform will compare performance to your own break-even points and goals.">
        <div className="overflow-hidden rounded-2xl border border-line">
          <div className="flex items-center justify-between border-b border-line bg-surface px-5 py-3"><p className="text-sm font-medium">Earthly Elementals · weekly check</p><Badge tone="warning">Fictional demo data</Badge></div>
          <ul className="divide-y divide-line text-sm">
            <li className="flex flex-wrap items-center justify-between gap-2 px-5 py-4"><span>ROAS 2.1 against a break-even of 2.6</span><Badge tone="critical">Below break-even</Badge></li>
            <li className="flex flex-wrap items-center justify-between gap-2 px-5 py-4"><span>Refund rate rose from 3% to 7%</span><Badge tone="warning">Investigate</Badge></li>
            <li className="flex flex-wrap items-center justify-between gap-2 px-5 py-4"><span>Best seller has 9 days of stock at current pace</span><Badge tone="warning">Reorder soon</Badge></li>
          </ul>
          <p className="border-t border-line px-5 py-3 text-xs text-fg-3">Example only. Automated monitoring arrives with store integrations in a later phase; today you can enter your figures manually.</p>
        </div>
      </Section>

      {/* 9. Example learning journeys */}
      <Section id="journeys" eyebrow="Example learning journeys" title="Where you are decides where you start.">
        <div className="grid gap-4 md:grid-cols-3">
          {JOURNEYS.map((j, i) => (
            <div key={j.t} className="rounded-2xl border border-line p-6"><p className="text-xs text-fg-3">Journey {i + 1}</p><p className="mt-1 font-medium">{j.t}</p><p className="mt-2 text-sm text-fg-2">{j.d}</p></div>
          ))}
        </div>
      </Section>

      {/* 10. About the methodology */}
      <Section id="about" eyebrow="About the methodology" title="Built on rules we do not bend.">
        <ul className="grid gap-3 text-sm text-fg-2 md:grid-cols-2">
          {["Only mentor-approved teachings are presented as the mentor's method.", "Sources are cited; general AI knowledge is labelled.", "Calculations use formulas, not AI guesses.", "No invented results, testimonials or endorsements.", "Your business data stays private to your workspace.", "The AI never claims to be a real person."].map((x) => (
            <li key={x} className="flex gap-3 rounded-lg border border-line px-4 py-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{x}</li>
          ))}
        </ul>
      </Section>

      {/* 11. FAQ */}
      <Section id="faq" eyebrow="Questions" title="Frequently asked questions">
        <div className="divide-y divide-line rounded-2xl border border-line">
          {faq(m.branded ? m.mentorName : null).map((f) => (
            <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{f.q}<span aria-hidden className="text-fg-3 transition-transform group-open:rotate-45">+</span></summary>
              <p className="mt-3 text-sm text-fg-2">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* 12. Login and registration */}
      <section aria-labelledby="cta-title" className="mx-auto max-w-6xl px-4 md:px-6">
        <div className="relative overflow-hidden rounded-3xl border border-line bg-surface px-6 py-14 text-center">
          <div aria-hidden className="absolute inset-0 -z-0 bg-[radial-gradient(50%_80%_at_50%_100%,rgba(139,92,246,0.18),transparent)]" />
          <div className="relative">
            <h2 id="cta-title" className="text-3xl font-semibold tracking-tight">Discuss Your Business.</h2>
            <p className="mx-auto mt-3 max-w-lg text-fg-2">{flags.publicSignup ? "Create an account and start your first conversation." : "The beta is invite-only. Join the waitlist, or log in if you already have an account."}</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href={primaryHref} className={buttonVariants({ size: "lg" })}>{flags.publicSignup ? "Create account" : "Join the waitlist"}</Link>
              <Link href="/login" className={buttonVariants({ size: "lg", variant: "outline" })}>Log in</Link>
            </div>
          </div>
        </div>
      </section>
      {/* 13. Privacy, terms and AI disclosure: footer links */}
    </>
  );
}
