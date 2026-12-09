/**
 * Browser text-to-speech for mentor replies. Uses the device's own neutral system voices
 * (speechSynthesis): no audio is sent to a server, nothing is billed, and it never imitates
 * the mentor's voice. A cloned voice would need recorded consent and is not implemented.
 */
export function speechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

/** Remove markdown, citation markers and URLs so the voice reads clean sentences. */
export function speakableText(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[(S|P|B)\d+\]/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/^\s*\|.*\|\s*$/gm, "")
    .replace(/[*_`>~]/g, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
}

function pickVoice(text: string) {
  const voices = window.speechSynthesis.getVoices();
  const urduScript = /[؀-ۿ]/.test(text);
  const prefs = urduScript ? ["ur-PK", "ur-IN", "ur", "hi-IN"] : ["en-IN", "en-PK", "en-GB", "en-US", "en"];
  for (const p of prefs) {
    const v = voices.find((x) => x.lang.toLowerCase().startsWith(p.toLowerCase()));
    if (v) return v;
  }
  return undefined;
}

export function speak(text: string, opts: { rate?: number; onEnd?: () => void } = {}) {
  if (!speechSupported()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const clean = speakableText(text);
  if (!clean) return false;
  // Long replies are split into sentences; some engines stop after ~15s per utterance.
  const parts = clean.match(/[^.!?۔]+[.!?۔]?/g) ?? [clean];
  const voice = pickVoice(clean);
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part.trim());
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }
    u.rate = opts.rate ?? 1;
    if (i === parts.length - 1) {
      u.onend = () => opts.onEnd?.();
      u.onerror = () => opts.onEnd?.();
    }
    synth.speak(u);
  });
  return true;
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}
