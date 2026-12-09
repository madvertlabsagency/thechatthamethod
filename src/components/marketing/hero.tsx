import Link from "next/link";
import { ArrowRight, BarChart3, Brain, Cpu, Layers, Rocket, Settings2, ShoppingCart, Store, Target } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { NeutralOrb } from "@/components/brand/mentor-presence";
import type { MentorPresentation } from "@/lib/mentor/branding";
import { cn } from "@/lib/utils";

const CHIPS = [
  { icon: Cpu, label: "AI Strategy", href: "#intelligence" },
  { icon: Target, label: "Ad Decisions", href: "#demo" },
  { icon: BarChart3, label: "Profit Systems", href: "#intelligence" },
  { icon: Layers, label: "Store Growth", href: "#academy" },
];

const TILES = [
  { icon: Store, t: "Build", d: "Your Store" },
  { icon: Rocket, t: "Scale", d: "Your Revenue" },
  { icon: Settings2, t: "Automate", d: "Your Growth" },
];

/** Decorative bars: no values, no claims. */
function Bars({ className }: { className?: string }) {
  const h = [18, 26, 22, 34, 40, 52, 64, 78];
  return (
    <div aria-hidden className={cn("flex items-end gap-1.5", className)}>
      {h.map((v, i) => <span key={i} className="w-3 rounded-t-sm bg-gradient-to-t from-[#1d4ed8] to-cyan shadow-[0_0_12px_rgba(34,211,238,0.5)]" style={{ height: `${v}%` }} />)}
    </div>
  );
}

export function Hero({ m, primaryHref }: { m: MentorPresentation; primaryHref: string }) {
  const portrait = m.portraits.welcome ?? m.portraits.business_partner ?? null;
  const first = m.mentorName.split(" ")[0];
  return (
    <section aria-labelledby="hero-title" className="relative mx-auto max-w-7xl px-4 pb-10 pt-10 md:px-6 md:pt-14">
      <div aria-hidden className="pointer-events-none absolute left-1/2 -top-24 -z-10 h-[56rem] w-screen -translate-x-1/2 bg-[radial-gradient(55%_60%_at_70%_40%,rgba(37,99,235,0.55),transparent_70%),radial-gradient(40%_40%_at_10%_20%,rgba(47,107,255,0.35),transparent_70%),radial-gradient(30%_30%_at_30%_95%,rgba(139,92,246,0.3),transparent_70%)]" />
      {/* light arcs */}
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 size-[46rem] rounded-full border-t-2 border-cyan/40 opacity-70 blur-[1px] [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute -left-60 top-80 size-[40rem] rounded-full border-t border-violet/40 opacity-60 [mask-image:linear-gradient(to_right,black,transparent_70%)]" />

      <div className="relative grid items-center gap-8 lg:grid-cols-[1.05fr_1fr]">
        <div className="relative z-10">
          <h1 id="hero-title" className="font-display text-[2.5rem] font-extrabold leading-[1.04] tracking-tight sm:text-6xl xl:text-[4.4rem]">
            <span className="text-metal">Welcome to</span>
            <br />
            <span className="text-electric sm:whitespace-nowrap">{m.branded ? `${m.mentorName}’s` : "The Chhatta Method"}</span>
            <br />
            <span className="text-metal">World</span>
          </h1>
          <div className="glow-line mt-6 w-56" />
          <p className="mt-5 text-lg text-[#dbeafe] md:text-xl">Real eCommerce Skills. Real Systems. Real Growth.</p>
          <p className="mt-3 max-w-xl text-fg-2">An intelligent environment to learn, think, build, operate and scale eCommerce businesses through documented experience, practical frameworks and AI mentorship grounded in approved teachings.</p>

          <div className="mt-7 inline-flex items-center gap-3 rounded-full border border-cyan/50 bg-white/[0.04] px-5 py-2.5 shadow-[0_0_24px_-6px_rgba(34,211,238,0.7),inset_0_1px_0_rgba(255,255,255,0.15)] backdrop-blur">
            <Brain className="size-5 text-cyan" aria-hidden />
            <span className="font-display text-base font-semibold tracking-wide">Learn <span className="text-cyan">•</span> Think <span className="text-cyan">•</span> Scale</span>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={primaryHref} className={buttonVariants({ size: "lg" })}>Start a Conversation <ArrowRight className="size-4" /></Link>
            <a href="#how" className={buttonVariants({ size: "lg", variant: "outline" })}>Explore the Method</a>
          </div>

          <ul className="mt-9 grid max-w-lg grid-cols-3 gap-3">
            {TILES.map(({ icon: Icon, t, d }) => (
              <li key={t} className="glass flex flex-col items-center rounded-2xl px-2 py-4 text-center">
                <Icon className="size-8 text-cyan drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]" aria-hidden />
                <span className="mt-2 font-display text-base font-bold">{t}</span>
                <span className="text-xs text-fg-2">{d}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative order-first min-h-[400px] lg:order-none lg:min-h-[640px]">
          {/* backlight */}
          <div aria-hidden className="absolute left-[42%] top-[40%] size-[38rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.55),rgba(37,99,235,0.35)_40%,transparent_70%)] blur-2xl" />
          {portrait ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
            <img src={portrait} alt={`${m.mentorName}, shown with recorded consent. Answers on this platform are generated by AI.`}
              className="portrait-glow absolute bottom-0 left-[42%] h-[96%] max-w-none -translate-x-1/2 object-contain object-bottom [mask-image:linear-gradient(to_bottom,black_82%,transparent)]" />
          ) : (
            <div className="absolute inset-0 grid place-items-center"><NeutralOrb state="welcome" size="lg" className="scale-150" /></div>
          )}

          <div className="glass-strong absolute -right-2 top-0 hidden w-60 rounded-2xl p-4 sm:block">
            <p className="font-display text-sm font-semibold text-[#dbeafe]">Ask Before You Act</p>
            <p className="mt-1 text-xs text-fg-2">Break-even ROAS, margins and risks are calculated, not guessed.</p>
            <Bars className="mt-3 h-16" />
          </div>

          <ul className="absolute right-0 top-48 hidden w-52 space-y-2.5 md:block">
            {CHIPS.map(({ icon: Icon, label, href }) => (
              <li key={label}><a href={href} className="glass flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors hover:border-cyan/50">
                <Icon className="size-5 text-cyan" aria-hidden />{label}</a></li>
            ))}
          </ul>

          <div aria-hidden className="glass-strong absolute bottom-16 right-4 hidden size-20 rotate-[-8deg] place-items-center rounded-3xl md:grid">
            <ShoppingCart className="size-9 text-cyan drop-shadow-[0_0_12px_rgba(34,211,238,0.9)]" />
          </div>

          {m.branded && (
            <div className="glass absolute bottom-6 left-0 max-w-[15rem] rounded-2xl p-4">
              <p className="font-display text-lg font-bold leading-tight">{m.mentorName}</p>
              {m.title && <p className="text-sm text-[#bfdbfe]">{m.title}</p>}
              <div className="glow-line mt-2 w-24" />
              <p className="mt-2 text-[11px] leading-snug text-fg-2">Ask {first}: an AI mentor grounded in his approved teachings. Responses are generated by AI.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
