"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { MentorPresence, type PresenceState } from "@/components/brand/mentor-presence";
import { VoiceInput } from "@/components/brand/voice-input";
import { Select } from "@/components/ui/form";

const STARTERS: { label: string; prompt: string; needsBusiness?: boolean }[] = [
  { label: "Should I scale my Meta campaigns?", prompt: "Kya mujhe apni Meta campaigns scale karni chahiye? Mere numbers dekh kar batayein, aur jo information missing hai woh poochein.", needsBusiness: true },
  { label: "Audit my Shopify store", prompt: "Mere Shopify store ka audit karna hai. Shopify abhi connected nahi hai, to pehle batayein kaun si information aur screenshots chahiye, phir conversion aur offer ke hawale se checklist dein.", needsBusiness: true },
  { label: "Help me understand customer acquisition", prompt: "Customer acquisition ko basics se samjhayein: CAC, payback aur contribution margin ka taluq ek simple example se." },
  { label: "Review my offer", prompt: "Mera offer review karein. Pehle mujh se offer ki details poochein, phir weak points batayein.", needsBusiness: true },
  { label: "What mistakes am I making?", prompt: "Mere business profile ke hisaab se main kaun si common mistakes kar sakta hoon? Sirf woh batayein jo data se support hoti hain; baqi ke liye sawal poochein.", needsBusiness: true },
  { label: "Teach me email marketing flows", prompt: "Mujhe email marketing flows sikhayein: welcome, abandoned cart aur post-purchase flow ka maqsad aur structure." },
  { label: "Review yesterday's business performance", prompt: "Kal ki business performance review karni hai. Abhi koi store connected nahi, to batayein kaun se numbers chahiye aur un ko kaise compare karun.", needsBusiness: true },
  { label: "Challenge my new product idea", prompt: "Mere naye product idea ko challenge karein. Pehle idea ke baare mein sawal poochein, phir validation ke liye risks aur tests batayein." },
];

export function CommandComposer({ greetingName, greeting, businesses, portraits, mentorName, mentorTitle }: {
  greetingName: string;
  greeting: string;
  mentorTitle?: string | null;
  businesses: { id: string; brand_name: string; is_demo: boolean }[];
  portraits: Partial<Record<PresenceState, string>>;
  mentorName: string;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [businessId, setBusinessId] = useState(businesses[0]?.id ?? "");
  const [presence, setPresence] = useState<PresenceState>("welcome");

  const go = (q: string) => {
    if (!q.trim()) return;
    setPresence("thinking");
    const params = new URLSearchParams({ q });
    if (businessId) params.set("business", businessId);
    router.push(`/app/mentor?${params.toString()}`);
  };

  return (
    <section aria-labelledby="greeting" className="glass-strong relative overflow-hidden rounded-3xl px-5 pt-6 md:px-10 md:pt-10">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-[30rem] rounded-full border-t-2 border-cyan/40 [mask-image:linear-gradient(to_left,black,transparent_75%)]" />
      <div aria-hidden className="pointer-events-none absolute right-10 top-1/3 size-80 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.35),transparent_70%)] blur-2xl" />
      <div className="relative grid items-end gap-6 md:grid-cols-[1fr_auto]">
      <div className="pb-8">
        <div className="mb-6 flex justify-center md:hidden">
          <MentorPresence state={presence} portraits={portraits} name={mentorName} size="md" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan">Command Center</p>
        <h1 id="greeting" className="mt-2 font-display text-3xl font-extrabold leading-tight tracking-tight md:text-5xl">
          <span className="text-metal">Assalamualaikum,</span> <span className="text-electric">{greetingName}</span>
        </h1>
        <div className="glow-line mt-4 w-40" />
        <p className="mt-4 max-w-2xl text-balance text-base text-[#dbeafe] md:text-lg">{greeting}</p>
        <form className="mt-6" onSubmit={(e) => { e.preventDefault(); go(text); }}>
          <div className="glass flex flex-col gap-3 rounded-2xl p-3 md:flex-row md:items-center">
            <VoiceInput size="lg" onTranscript={(t) => setText(t)} onStateChange={(s) => setPresence(s === "listening" ? "listening" : "welcome")} />
            <div className="flex flex-1 items-center gap-2">
              <label htmlFor="cc-input" className="sr-only">Ask the mentor</label>
              <input
                id="cc-input"
                dir="auto"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Decision discuss karein, problem batayein, ya kuch seekhein…"
                className="h-12 flex-1 bg-transparent px-2 text-[15px] placeholder:text-fg-3 focus:outline-none"
              />
              <button type="submit" disabled={!text.trim()} className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo text-white disabled:opacity-40" aria-label="Start conversation">
                <ArrowUp className="size-5" />
              </button>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-fg-3">
            <label htmlFor="cc-business">Business:</label>
            <Select id="cc-business" value={businessId} onChange={(e) => setBusinessId(e.target.value)} className="h-8 w-auto min-w-44 text-xs">
              <option value="">None</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.brand_name}{b.is_demo ? " (demo)" : ""}</option>)}
            </Select>
          </div>
        </form>
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Conversation starters">
          {STARTERS.map((s) => (
            <li key={s.label}>
              <button
                onClick={() => go(s.prompt)}
                className="rounded-full border border-cyan/25 bg-white/[0.04] px-3 py-1.5 text-[13px] text-[#dbeafe] backdrop-blur transition-colors hover:border-cyan/60 hover:bg-cyan/[0.08] hover:text-fg"
              >
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="relative hidden flex-col items-center md:flex">
        <MentorPresence state={presence} portraits={portraits} name={mentorName} size="lg" className="md:h-[26rem] md:w-80" />
        {mentorTitle !== undefined && Object.keys(portraits).length > 0 && (
          <div className="glass absolute bottom-6 -left-16 rounded-xl px-3.5 py-2.5">
            <p className="font-display text-sm font-bold">{mentorName}</p>
            {mentorTitle && <p className="text-xs text-[#bfdbfe]">{mentorTitle}</p>}
          </div>
        )}
      </div>
      </div>
    </section>
  );
}
