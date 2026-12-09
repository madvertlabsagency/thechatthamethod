/** Lightweight language detection for Urdu (Arabic script), Roman Urdu and English. */
const ROMAN_URDU_MARKERS = [
  "hai", "hain", "nahi", "nahin", "kya", "kyun", "kaise", "kaisay", "mein", "main", "ka", "ki", "ke", "ko",
  "se", "aur", "bhi", "agar", "lekin", "kyunke", "chahiye", "karna", "karo", "karein", "hota", "hoti",
  "wala", "wali", "acha", "accha", "theek", "bohat", "bahut", "zyada", "kam", "pehle", "baad", "yeh", "woh",
  "aap", "hum", "tum", "apna", "apni", "kar", "raha", "rahi", "sakte", "sakta", "bhai", "chalo", "samajh",
];
const ROMAN_SET = new Set(ROMAN_URDU_MARKERS);

export type DetectedLanguage = "ur" | "roman_ur" | "en" | "mixed" | "unknown";

export function detectLanguage(text: string): DetectedLanguage {
  const sample = text.slice(0, 20000);
  const letters = sample.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 3) return "unknown";
  const arabicScript = sample.match(/[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g)?.length ?? 0;
  const arabicRatio = arabicScript / letters;
  if (arabicRatio > 0.6) return "ur";

  const words = sample.toLowerCase().match(/[a-z]+/g) ?? [];
  if (!words.length) return arabicRatio > 0.2 ? "ur" : "unknown";
  const roman = words.filter((w) => ROMAN_SET.has(w)).length / words.length;
  if (arabicRatio > 0.15) return "mixed";
  if (roman >= 0.12) return "roman_ur";
  if (roman >= 0.04) return "mixed";
  return "en";
}

export function isRtl(text: string) {
  return detectLanguage(text) === "ur";
}
