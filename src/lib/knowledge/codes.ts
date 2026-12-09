/** Principle code helpers, e.g. "Meta Ads" + "Scaling" → META-SCALE-001. */
export function codePrefix(category: string, subcategory?: string | null) {
  const part = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean)[0]?.slice(0, 5) ?? "";
  return [part(category) || "GEN", subcategory ? part(subcategory) : ""].filter(Boolean).join("-");
}

export function nextCode(prefix: string, existing: string[]) {
  const nums = existing.filter((c) => c.startsWith(`${prefix}-`)).map((c) => Number(c.slice(prefix.length + 1))).filter(Number.isFinite);
  const n = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(n).padStart(3, "0")}`;
}
