/**
 * CSV parsing and mapping for metric and order imports. Personal data columns in order exports
 * (email, names, addresses, phone numbers) are never read or stored.
 */
import { toMinor } from "@/lib/business/money";

/** RFC 4180 parser: quoted fields, escaped quotes, CRLF/LF, BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (h: string) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

function indexer(header: string[]) {
  const keys = header.map(norm);
  return (...names: string[]) => {
    for (const n of names) {
      const i = keys.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
}

export type ImportError = { row: number; message: string };

function parseDay(v: string): string | null {
  const t = v.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // DD/MM/YYYY (Pakistan, UK) — ambiguous US dates are rejected below
  if (m) {
    const [, a, b, y] = m;
    if (Number(a) > 12) return `${y}-${b.padStart(2, "0")}-${a.padStart(2, "0")}`;
    return null;
  }
  return null;
}

function num(v: string | undefined, field: string, row: number, errors: ImportError[]): number | null {
  if (v === undefined || v.trim() === "") return null;
  const cleaned = v.replace(/[,\s]/g, "").replace(/^(rs\.?|pkr|usd|gbp|eur|\$|£|€)/i, "");
  const n = cleaned === "" ? NaN : Number(cleaned);
  if (!Number.isFinite(n) || n < 0) {
    errors.push({ row, message: `${field}: "${v}" is not a valid non-negative number` });
    return NaN;
  }
  return n;
}

export const METRIC_COLUMNS = ["date", "revenue", "orders", "units", "ad_spend", "refunds", "refund_count", "cogs", "shipping_cost", "sessions", "new_customers"] as const;

/** Daily metrics CSV: one row per day. Header names are flexible (see METRIC_COLUMNS). */
export function mapMetricsCsv(text: string, currency: string) {
  const rows = parseCsv(text);
  const errors: ImportError[] = [];
  if (rows.length < 2) return { records: [], errors: [{ row: 1, message: "The file needs a header row and at least one data row" }] };
  const col = indexer(rows[0]);
  const ix = {
    day: col("date", "day"), revenue: col("revenue", "sales", "total_sales", "net_sales"), orders: col("orders", "order_count"),
    units: col("units", "units_sold", "quantity"), ad: col("ad_spend", "spend", "ads_spend", "amount_spent"),
    refunds: col("refunds", "refund_amount", "returns"), refundCount: col("refund_count", "refunded_orders"),
    cogs: col("cogs", "product_cost", "cost_of_goods"), ship: col("shipping_cost", "shipping"), sessions: col("sessions", "visits"),
    newCust: col("new_customers"), cur: col("currency"),
  };
  if (ix.day < 0) return { records: [], errors: [{ row: 1, message: "Missing a date column (date or day)" }] };
  const records: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  rows.slice(1).forEach((r, k) => {
    const line = k + 2;
    const before = errors.length;
    const day = parseDay(r[ix.day] ?? "");
    if (!day) { errors.push({ row: line, message: `Date "${r[ix.day]}" must be YYYY-MM-DD (or DD/MM/YYYY with day > 12)` }); return; }
    if (seen.has(day)) { errors.push({ row: line, message: `Duplicate date ${day} in file` }); return; }
    if (ix.cur >= 0 && r[ix.cur]?.trim() && r[ix.cur].trim().toUpperCase() !== currency) {
      errors.push({ row: line, message: `Currency ${r[ix.cur]} does not match the business currency ${currency}; convert before importing` });
      return;
    }
    const get = (i: number, f: string) => (i >= 0 ? num(r[i], f, line, errors) : null);
    const v = {
      revenue: get(ix.revenue, "revenue"), orders: get(ix.orders, "orders"), units: get(ix.units, "units"), ad: get(ix.ad, "ad_spend"),
      refunds: get(ix.refunds, "refunds"), refundCount: get(ix.refundCount, "refund_count"), cogs: get(ix.cogs, "cogs"), ship: get(ix.ship, "shipping_cost"),
      sessions: get(ix.sessions, "sessions"), newCust: get(ix.newCust, "new_customers"),
    };
    if (errors.length > before) return;
    seen.add(day);
    const money = (n: number | null) => (n === null ? null : toMinor(n, currency));
    const int = (n: number | null) => (n === null ? null : Math.round(n));
    records.push({
      day, currency, revenue_minor: money(v.revenue), orders: int(v.orders), units: int(v.units), ad_spend_minor: money(v.ad),
      refunds_minor: money(v.refunds), refund_count: int(v.refundCount), cogs_minor: money(v.cogs), shipping_cost_minor: money(v.ship),
      sessions: int(v.sessions), new_customers: int(v.newCust),
    });
  });
  return { records, errors };
}

export type OrderRecord = {
  external_id: string; order_number: string; ordered_at: string; currency: string;
  subtotal_minor: number; discount_minor: number; shipping_minor: number; tax_minor: number; total_minor: number; refunded_minor: number;
  financial_status: string | null; fulfillment_status: string | null; cancelled_at: string | null; fulfilled_at: string | null;
  lines: { title: string; sku: string | null; quantity: number; unit_price_minor: number }[];
};

function parseInstant(v: string): string | null {
  const t = v.trim();
  if (!t) return null;
  const d = new Date(t.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(:\d{2})?) ?([+-]\d{4})$/, "$1T$2$4"));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Orders CSV. Accepts the Shopify order export (one row per line item, repeated order "Name")
 * or a simple one-row-per-order file (order_id, date, total, ...).
 */
export function mapOrdersCsv(text: string, currency: string) {
  const rows = parseCsv(text);
  const errors: ImportError[] = [];
  if (rows.length < 2) return { orders: [], errors: [{ row: 1, message: "The file needs a header row and at least one data row" }] };
  const col = indexer(rows[0]);
  const ix = {
    id: col("name", "order_id", "order", "order_number", "id"), at: col("created_at", "date", "order_date", "processed_at"),
    cur: col("currency"), subtotal: col("subtotal"), discount: col("discount_amount", "discount", "discounts"), shipping: col("shipping"),
    tax: col("taxes", "tax"), total: col("total", "total_price", "amount"), refunded: col("refunded_amount", "refunded", "refund"),
    fin: col("financial_status", "payment_status"), ful: col("fulfillment_status"), cancelled: col("cancelled_at"), fulfilledAt: col("fulfilled_at"),
    li: col("lineitem_name", "product", "item"), qty: col("lineitem_quantity", "quantity", "qty"), price: col("lineitem_price", "price"), sku: col("lineitem_sku", "sku"),
  };
  if (ix.id < 0 || ix.at < 0 || ix.total < 0) return { orders: [], errors: [{ row: 1, message: "Needs order id (Name or order_id), date (Created at or date) and total columns" }] };
  const byId = new Map<string, OrderRecord>();
  rows.slice(1).forEach((r, k) => {
    const line = k + 2;
    const id = (r[ix.id] ?? "").trim();
    if (!id) { errors.push({ row: line, message: "Missing order id" }); return; }
    let o = byId.get(id);
    if (!o) {
      const at = parseInstant(r[ix.at] ?? "");
      const total = num(r[ix.total], "total", line, errors);
      if (!at) { errors.push({ row: line, message: `Order ${id}: date "${r[ix.at]}" not recognised (use ISO format)` }); return; }
      if (total === null || Number.isNaN(total)) { if (total === null) errors.push({ row: line, message: `Order ${id}: missing total` }); return; }
      const rowCur = ix.cur >= 0 ? (r[ix.cur] ?? "").trim().toUpperCase() : "";
      if (rowCur && rowCur !== currency) { errors.push({ row: line, message: `Order ${id}: currency ${rowCur} differs from business currency ${currency}` }); return; }
      const money = (i: number, f: string) => { const n = i >= 0 ? num(r[i], f, line, errors) : null; return n === null || Number.isNaN(n) ? 0 : toMinor(n, currency)!; };
      const ful = ix.ful >= 0 ? (r[ix.ful] ?? "").trim().toLowerCase() || null : null;
      o = {
        external_id: id, order_number: id, ordered_at: at, currency,
        subtotal_minor: money(ix.subtotal, "subtotal"), discount_minor: money(ix.discount, "discount"), shipping_minor: money(ix.shipping, "shipping"),
        tax_minor: money(ix.tax, "tax"), total_minor: toMinor(total, currency)!, refunded_minor: money(ix.refunded, "refunded"),
        financial_status: ix.fin >= 0 ? (r[ix.fin] ?? "").trim().toLowerCase() || null : null,
        fulfillment_status: ful === "unfulfilled" || ful === "pending" ? "unfulfilled" : ful === "partial" ? "partial" : ful === "fulfilled" ? "fulfilled" : ful,
        cancelled_at: ix.cancelled >= 0 ? parseInstant(r[ix.cancelled] ?? "") : null,
        fulfilled_at: ix.fulfilledAt >= 0 ? parseInstant(r[ix.fulfilledAt] ?? "") : null,
        lines: [],
      };
      byId.set(id, o);
    }
    if (ix.li >= 0 && (r[ix.li] ?? "").trim()) {
      const q = ix.qty >= 0 ? num(r[ix.qty], "quantity", line, errors) : 1;
      const p = ix.price >= 0 ? num(r[ix.price], "price", line, errors) : 0;
      if (q && !Number.isNaN(q) && q > 0) o.lines.push({ title: r[ix.li].trim().slice(0, 300), sku: ix.sku >= 0 ? (r[ix.sku] ?? "").trim() || null : null, quantity: Math.round(q), unit_price_minor: p && !Number.isNaN(p) ? toMinor(p, currency)! : 0 });
    }
  });
  return { orders: [...byId.values()], errors };
}
