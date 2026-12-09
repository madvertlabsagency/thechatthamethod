"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { Mic, MicOff, Square } from "lucide-react";
import { cn } from "@/lib/utils";

type SpeechRecognitionLike = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
};

/**
 * Push-to-talk dictation using the browser's own speech recognition (no paid API).
 * Recording only starts on an explicit press, shows a visible indicator, and stops on
 * release/click. Full voice conversation (TTS playback, interruption) arrives in Phase 2.
 */
const noopSubscribe = () => () => {};
function speechSupported(): boolean {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function VoiceInput({ onTranscript, onStateChange, size = "lg", lang = "ur-PK" }: {
  onTranscript: (text: string, final: boolean) => void;
  onStateChange?: (s: "idle" | "listening" | "error") => void;
  size?: "lg" | "sm";
  lang?: string;
}) {
  const supported = useSyncExternalStore(noopSubscribe, speechSupported, () => null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<SpeechRecognitionLike | null>(null);


  function start() {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let text = "";
      let final = false;
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
        final = e.results[i].isFinal;
      }
      onTranscript(text, final);
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed" ? "Microphone permission denied" : "Voice input error");
      onStateChange?.("error");
    };
    r.onend = () => {
      setListening(false);
      onStateChange?.("idle");
    };
    rec.current = r;
    setError(null);
    r.start(); // browser asks for microphone permission on first use
    setListening(true);
    onStateChange?.("listening");
  }
  function stop() {
    rec.current?.stop();
  }

  const disabled = supported === false;
  const big = size === "lg";
  return (
    <div className="flex flex-col items-center gap-2">
      <motion.button
        type="button"
        onClick={listening ? stop : start}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={disabled ? "Voice input not supported in this browser" : listening ? "Stop recording" : "Start voice input"}
        title={disabled ? "Is browser mein voice input support nahi hai. Chrome ya Edge use karein." : undefined}
        whileTap={{ scale: 0.96 }}
        className={cn(
          "relative grid place-items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40",
          big ? "size-16" : "size-9",
          listening ? "border-critical/50 bg-critical/15 text-critical" : "border-line-strong bg-surface-2 text-fg hover:border-indigo/50 hover:text-white",
        )}
      >
        {listening && (
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full border border-critical/40"
            animate={{ scale: [1, 1.35], opacity: [0.7, 0] }}
            transition={{ duration: 1.4, repeat: Infinity }}
          />
        )}
        {disabled ? <MicOff className={big ? "size-6" : "size-4"} /> : listening ? <Square className={big ? "size-5" : "size-3.5"} /> : <Mic className={big ? "size-6" : "size-4"} />}
      </motion.button>
      {big && (
        <p className="text-xs text-fg-3" aria-live="polite">
          {error ?? (listening ? <span className="text-critical">Recording — bolna khatam ho to stop dabayein</span> : disabled ? "Voice input is browser mein available nahi" : "Push to talk")}
        </p>
      )}
    </div>
  );
}
