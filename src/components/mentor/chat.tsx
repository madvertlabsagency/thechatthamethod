"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowUp, Bookmark, BookmarkCheck, ThumbsDown, ThumbsUp, Flag, Loader2, Square, Volume2, VolumeX } from "lucide-react";
import { speak, speechSupported, stopSpeaking } from "@/lib/voice/speech";
import { Markdown } from "@/components/ui/markdown";
import { Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/primitives";
import { MentorPresence, type PresenceState } from "@/components/brand/mentor-presence";
import { VoiceInput } from "@/components/brand/voice-input";
import { CitationChip, SourcesList, type UICitation } from "./citation-chip";
import { MENTOR_MODES } from "@/lib/mentor/modes";
import { cn } from "@/lib/utils";
import { sendFeedback, toggleSaved } from "@/app/(app)/app/mentor/actions";

export type UIMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  generation?: string | null;
  citations?: UICitation[];
  used?: string[];
  pending?: boolean;
};

type Props = {
  conversationId?: string;
  initialMessages: UIMessage[];
  businesses: { id: string; brand_name: string; is_demo: boolean }[];
  initialBusinessId?: string | null;
  initialMode?: string;
  initialSaved?: boolean;
  autoSend?: string;
  assistantName: string;
  mentorName: string;
  portraits: Partial<Record<PresenceState, string>>;
  aiConfigured: boolean;
};

export function MentorChat(props: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<UIMessage[]>(props.initialMessages);
  const [conversationId, setConversationId] = useState(props.conversationId);
  const [input, setInput] = useState("");
  const [businessId, setBusinessId] = useState<string | null>(props.initialBusinessId ?? null);
  const [mode, setMode] = useState(props.initialMode ?? "auto");
  const [busy, setBusy] = useState(false);
  const [presence, setPresence] = useState<PresenceState>("welcome");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(props.initialSaved ?? false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [rate, setRate] = useState(1);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const voiceRef = useRef({ autoSpeak, rate });
  voiceRef.current = { autoSpeak, rate };
  const lastReaction = useRef<PresenceState>("listening");

  const speakMessage = useCallback((id: string, text: string) => {
    if (speak(text, { rate: voiceRef.current.rate, onEnd: () => setSpeakingId((cur) => (cur === id ? null : cur)) })) setSpeakingId(id);
  }, []);
  const stopVoice = useCallback(() => { stopSpeaking(); setSpeakingId(null); }, []);
  useEffect(() => () => stopSpeaking(), []);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const sentAuto = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      setError(null);
      setBusy(true);
      setPresence("thinking");
      stopSpeaking();
      setSpeakingId(null);
      setInput("");
      const userMsg: UIMessage = { id: `u-${Date.now()}`, role: "user", content: message };
      const asstId = `a-${Date.now()}`;
      setMessages((m) => [...m, userMsg, { id: asstId, role: "assistant", content: "", pending: true }]);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      let convId = conversationId;
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId, message, businessId, mode }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error ?? "Request failed");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const events = buf.split("\n\n");
          buf = events.pop() ?? "";
          for (const raw of events) {
            if (!raw.startsWith("data: ")) continue;
            const ev = JSON.parse(raw.slice(6));
            if (ev.type === "meta") {
              convId = ev.conversationId;
              setConversationId(ev.conversationId);
              setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, citations: ev.citations, generation: ev.generation } : x)));
            } else if (ev.type === "delta") {
              setPresence("teaching");
              setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, content: x.content + ev.text } : x)));
            } else if (ev.type === "done") {
              const finalId = ev.messageId || asstId;
              setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, id: finalId, content: ev.text, used: ev.usedMarkers, pending: false } : x)));
              lastReaction.current = (ev.reaction as PresenceState) ?? "listening";
              if (voiceRef.current.autoSpeak) speakMessage(finalId, ev.text);
            } else if (ev.type === "error") {
              throw new Error(ev.message);
            }
          }
        }
        if (convId && convId !== props.conversationId) router.replace(`/app/mentor/${convId}`, { scroll: false });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
        setMessages((m) => m.filter((x) => !(x.id === asstId && !x.content)).map((x) => (x.id === asstId ? { ...x, pending: false } : x)));
      } finally {
        setBusy(false);
        setPresence(lastReaction.current);
        lastReaction.current = "listening";
        abortRef.current = null;
      }
    },
    [busy, businessId, conversationId, mode, props.conversationId, router, speakMessage],
  );

  useEffect(() => {
    if (props.autoSend && !sentAuto.current) {
      sentAuto.current = true;
      void send(props.autoSend);
    }
  }, [props.autoSend, send]);

  const empty = messages.length === 0;

  const hasPortrait = Object.keys(props.portraits).length > 0;
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-dvh">
    <div className="flex min-w-0 flex-1 flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-cyan/15 bg-[#04102b]/40 px-4 py-2.5 backdrop-blur md:px-6">
        <div className="flex items-center gap-2">
          <MentorPresence state={presence} portraits={props.portraits} name={props.mentorName} size="sm" />
          <div>
            <p className="text-sm font-medium leading-tight">{props.assistantName}</p>
            <p className="text-[11px] leading-tight text-fg-3">AI interpretation of approved teachings</p>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="business">Business</label>
          <Select id="business" value={businessId ?? ""} onChange={(e) => setBusinessId(e.target.value || null)} className="h-8 w-auto min-w-40 text-xs">
            <option value="">No business attached</option>
            {props.businesses.map((b) => (
              <option key={b.id} value={b.id}>{b.brand_name}{b.is_demo ? " (demo)" : ""}</option>
            ))}
          </Select>
          <label className="sr-only" htmlFor="mode">Mentor mode</label>
          <Select id="mode" value={mode} onChange={(e) => setMode(e.target.value)} className="h-8 w-auto text-xs">
            {MENTOR_MODES.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </Select>
          <VoiceControls autoSpeak={autoSpeak} setAutoSpeak={(v) => { setAutoSpeak(v); if (!v) stopVoice(); }} rate={rate} setRate={setRate} />
          {conversationId && (
            <button
              onClick={async () => { setSaved(!saved); await toggleSaved(conversationId, !saved); }}
              className="grid size-8 place-items-center rounded-md border border-line text-fg-2 hover:text-fg"
              aria-label={saved ? "Remove from saved" : "Save conversation"}
              aria-pressed={saved}
            >
              {saved ? <BookmarkCheck className="size-4 text-indigo-soft" /> : <Bookmark className="size-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
          {!props.aiConfigured && (
            <div className="mb-6 rounded-lg border border-warning/25 bg-warning/[0.06] px-4 py-3 text-sm text-fg-2">
              <span className="font-medium text-warning">Retrieval-only mode.</span> AI provider configure nahi hai: mentor approved knowledge base se seedha material dikhayega, AI-generated jawab nahi.
            </div>
          )}
          {empty && (
            <div className="flex flex-col items-center pt-6 text-center">
              <MentorPresence state="welcome" portraits={props.portraits} name={props.mentorName} size="md" className={hasPortrait ? "xl:hidden" : undefined} />
              <h1 className="mt-6 font-display text-3xl font-extrabold tracking-tight"><span className="text-metal">Ask Before</span> <span className="text-electric">You Act</span></h1>
              <p className="mt-2 max-w-md text-sm text-fg-2">Apna sawal, decision ya problem likhein. Mentor approved principles retrieve kar ke jawab dega aur har mentor-specific baat ka source batayega.</p>
            </div>
          )}
          <ul className="space-y-6">
            {messages.map((m) => (
              <motion.li key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                {m.role === "user" ? (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md border border-cyan/25 bg-[linear-gradient(135deg,rgba(47,107,255,0.35),rgba(34,211,238,0.12))] px-4 py-2.5 text-[15px] leading-relaxed shadow-[0_8px_30px_-12px_rgba(34,211,238,0.5)]" dir="auto">{m.content}</div>
                  </div>
                ) : (
                  <AssistantMessage message={m} speaking={speakingId === m.id} onSpeak={() => speakMessage(m.id, m.content)} onStop={stopVoice} />
                )}
              </motion.li>
            ))}
          </ul>
          {error && <p role="alert" className="mt-4 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-sm text-critical">{error}</p>}
          <div ref={endRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-cyan/15 bg-[#04102b]/50 px-4 py-3 backdrop-blur md:px-6">
        <form
          className="mx-auto flex max-w-3xl items-end gap-2"
          onSubmit={(e) => { e.preventDefault(); void send(input); }}
        >
          <VoiceInput size="sm" onTranscript={(t) => setInput(t)} onStateChange={(s) => setPresence(s === "listening" ? "listening" : "welcome")} />
          <div className="relative flex-1">
            <label htmlFor="composer" className="sr-only">Message</label>
            <textarea
              id="composer"
              dir="auto"
              value={input}
              maxLength={4000}
              rows={1}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
              placeholder="Apna sawal likhein… (Shift+Enter for new line)"
              className="max-h-40 min-h-11 w-full resize-none rounded-xl border border-line bg-bg-2 px-4 py-2.5 text-[15px] leading-relaxed placeholder:text-fg-3 focus:border-indigo/50 focus:outline-none focus:ring-2 focus:ring-indigo/20"
            />
          </div>
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()} className="grid size-11 place-items-center rounded-xl border border-line-strong bg-surface-2" aria-label="Stop generating">
              <Square className="size-4" />
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()} className="grid size-11 place-items-center rounded-xl bg-indigo text-white transition-opacity disabled:opacity-40" aria-label="Send">
              <ArrowUp className="size-5" />
            </button>
          )}
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-fg-3">
          AI mentor ghalti kar sakta hai. Mentor-specific claims ke saath source marker hota hai; baqi AI interpretation hai.
        </p>
      </div>
    </div>
    {hasPortrait && (
      <aside aria-label="Mentor" className="relative hidden w-[22rem] shrink-0 flex-col items-center justify-end overflow-hidden border-l border-cyan/15 bg-[linear-gradient(180deg,rgba(47,107,255,0.18),rgba(3,10,31,0.2))] xl:flex">
        <div aria-hidden className="absolute left-1/2 top-1/3 size-80 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.4),transparent_70%)] blur-2xl" />
        <div className="glass absolute left-4 right-4 top-5 rounded-2xl px-4 py-3">
          <p className="font-display text-base font-bold">{props.mentorName}</p>
          <div className="glow-line mt-1.5 w-16" />
          <p className="mt-1.5 text-[11px] leading-snug text-fg-2">AI mentor grounded in approved teachings. Replies are AI-generated.</p>
        </div>
        <MentorPresence state={presence} portraits={props.portraits} name={props.mentorName} size="lg" className="h-[34rem] w-[22rem] md:h-[34rem] md:w-[22rem]" />
      </aside>
    )}
    </div>
  );
}

function AssistantMessage({ message, speaking, onSpeak, onStop }: { message: UIMessage; speaking: boolean; onSpeak: () => void; onStop: () => void }) {
  const citations = message.citations ?? [];
  const byMarker = Object.fromEntries(citations.map((c) => [c.marker, c]));
  const [rated, setRated] = useState<string | null>(null);
  const generated = message.generation === "ai";
  return (
    <div className="group glass rounded-2xl rounded-tl-md px-4 py-3">
      <div className="mb-1.5 flex items-center gap-2">
        {message.generation && message.generation !== "ai" && (
          <Badge tone="warning">{message.generation === "budget_fallback" ? "Budget limit: retrieval only" : message.generation === "error" ? "Generation failed: retrieval only" : "Retrieval only, not AI-generated"}</Badge>
        )}
        {generated && <Badge tone="indigo">AI-generated</Badge>}
      </div>
      {message.pending && !message.content ? (
        <div className="flex items-center gap-2 text-sm text-fg-3"><Loader2 className="size-4 animate-spin" /> Approved knowledge retrieve ho rahi hai…</div>
      ) : (
        <div dir="auto">
          <Markdown text={message.content} onCite={(mk) => <CitationChip citation={byMarker[mk]} />} />
        </div>
      )}
      {!message.pending && <SourcesList citations={citations} used={message.used} />}
      {!message.pending && message.id && !message.id.startsWith("a-") && (
        <div className="mt-2 flex items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
          {([
            ["helpful", ThumbsUp, "Helpful"],
            ["not_helpful", ThumbsDown, "Not helpful"],
            ["inaccurate", Flag, "Report inaccuracy"],
          ] as const).map(([key, Icon, label]) => (
            <button
              key={key}
              onClick={async () => { setRated(key); await sendFeedback(message.id, key); }}
              className={cn("grid size-7 place-items-center rounded-md text-fg-3 hover:bg-white/[0.05] hover:text-fg", rated === key && "text-indigo-soft")}
              aria-label={label}
              title={label}
              aria-pressed={rated === key}
            >
              <Icon className="size-3.5" />
            </button>
          ))}
          <SpeakButton speaking={speaking} onSpeak={onSpeak} onStop={onStop} />
          {rated && <span className="text-[11px] text-fg-3">Feedback saved</span>}
        </div>
      )}
    </div>
  );
}

const noopSubscribe = () => () => {};
function useSpeechSupported() {
  return useSyncExternalStore(noopSubscribe, speechSupported, () => false);
}

function SpeakButton({ speaking, onSpeak, onStop }: { speaking: boolean; onSpeak: () => void; onStop: () => void }) {
  const supported = useSpeechSupported();
  if (!supported) return null;
  return (
    <button
      onClick={speaking ? onStop : onSpeak}
      className={cn("grid size-7 place-items-center rounded-md text-fg-3 hover:bg-white/[0.05] hover:text-fg", speaking && "text-indigo-soft")}
      aria-label={speaking ? "Stop reading aloud" : "Read aloud"}
      title={speaking ? "Stop reading aloud" : "Read aloud (device voice)"}
    >
      {speaking ? <Square className="size-3.5" /> : <Volume2 className="size-3.5" />}
    </button>
  );
}

function VoiceControls({ autoSpeak, setAutoSpeak, rate, setRate }: { autoSpeak: boolean; setAutoSpeak: (v: boolean) => void; rate: number; setRate: (v: number) => void }) {
  const supported = useSpeechSupported();
  if (!supported) return null;
  return (
    <div className="flex items-center gap-1">
      <button
        onClick={() => setAutoSpeak(!autoSpeak)}
        className="grid size-8 place-items-center rounded-md border border-line text-fg-2 hover:text-fg"
        aria-label={autoSpeak ? "Mute spoken replies" : "Read replies aloud"}
        aria-pressed={autoSpeak}
        title={autoSpeak ? "Spoken replies on (device voice, not the mentor's voice)" : "Spoken replies off"}
      >
        {autoSpeak ? <Volume2 className="size-4 text-indigo-soft" /> : <VolumeX className="size-4" />}
      </button>
      {autoSpeak && (
        <>
          <label className="sr-only" htmlFor="voice-rate">Speech speed</label>
          <Select id="voice-rate" value={String(rate)} onChange={(e) => setRate(Number(e.target.value))} className="h-8 w-auto text-xs">
            {[0.8, 1, 1.2, 1.4].map((r) => <option key={r} value={r}>{r}x</option>)}
          </Select>
        </>
      )}
    </div>
  );
}
