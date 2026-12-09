/** Detects potentially sensitive information in uploaded source material before publishing. */
export type SensitiveFinding = { type: string; sample: string; index: number };

const PATTERNS: Array<{ type: string; re: RegExp }> = [
  { type: "email", re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { type: "phone", re: /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,4}\)?[\s-]?)\d{3}[\s-]?\d{4}\b/g },
  { type: "pk_cnic", re: /\b\d{5}-\d{7}-\d\b/g },
  { type: "payment_card", re: /\b(?:\d[ -]?){13,19}\b/g },
  { type: "iban", re: /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g },
  { type: "api_key", re: /\b(?:sk|pk|rk|shpat|shpss|xox[abp])[-_][A-Za-z0-9_-]{16,}\b/g },
  { type: "url_with_token", re: /https?:\/\/\S+[?&](?:token|key|signature|sig)=\S+/gi },
];

function luhn(num: string) {
  const digits = num.replace(/\D/g, "");
  if (digits.length < 13) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function mask(s: string) {
  if (s.length <= 4) return "****";
  return s.slice(0, 2) + "*".repeat(Math.max(2, s.length - 4)) + s.slice(-2);
}

export function detectSensitive(text: string, limit = 50): SensitiveFinding[] {
  const out: SensitiveFinding[] = [];
  for (const { type, re } of PATTERNS) {
    for (const m of text.matchAll(re)) {
      if (type === "payment_card" && !luhn(m[0])) continue;
      out.push({ type, sample: mask(m[0]), index: m.index ?? 0 });
      if (out.length >= limit) return out;
    }
  }
  return out.sort((a, b) => a.index - b.index);
}
