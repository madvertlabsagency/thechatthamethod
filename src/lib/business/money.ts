/** Money helpers. Amounts are integer minor units in an explicit ISO-4217 currency. */
const ZERO_DECIMAL = new Set(["JPY", "KRW", "VND", "CLP", "ISK", "UGX", "XAF", "XOF"]);

export function minorUnitDigits(currency: string) {
  return ZERO_DECIMAL.has(currency.toUpperCase()) ? 0 : 2;
}

export function toMinor(amount: number | string | null | undefined, currency: string): number | null {
  if (amount === null || amount === undefined || amount === "") return null;
  const n = typeof amount === "string" ? Number(amount.replace(/,/g, "")) : amount;
  if (!Number.isFinite(n)) throw new Error("Invalid amount");
  return Math.round(n * 10 ** minorUnitDigits(currency));
}

export function fromMinor(minor: number | null | undefined, currency: string): number | null {
  if (minor === null || minor === undefined) return null;
  return minor / 10 ** minorUnitDigits(currency);
}

export function formatMoney(minor: number | null | undefined, currency: string) {
  if (minor === null || minor === undefined) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: minorUnitDigits(currency) }).format(
    fromMinor(minor, currency)!,
  );
}

/** Refuses to add amounts in different currencies instead of silently mixing them. */
export function addMoney(a: { minor: number; currency: string }, b: { minor: number; currency: string }) {
  if (a.currency !== b.currency) throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  return { minor: a.minor + b.minor, currency: a.currency };
}
