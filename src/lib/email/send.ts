import "server-only";
import { env } from "@/lib/env";

/**
 * Briefing delivery. Default provider: Klaviyo. The app records a "Chhatta Daily Briefing" event on the
 * recipient's Klaviyo profile, and a metric-triggered flow in Klaviyo sends the email using the event properties.
 * Alternative: Resend (direct transactional email) when EMAIL_PROVIDER=resend.
 */
export const BRIEFING_METRIC = "Chhatta Daily Briefing";

export function emailProvider(): "klaviyo" | "resend" | null {
  const e = env();
  if (e.EMAIL_PROVIDER === "resend") return e.RESEND_API_KEY && e.EMAIL_FROM ? "resend" : null;
  return e.KLAVIYO_PRIVATE_KEY ? "klaviyo" : null;
}
export function emailConfigured() {
  return emailProvider() !== null;
}

export async function sendEmail(to: string, subject: string, text: string, html: string, properties: Record<string, unknown> = {}) {
  const p = emailProvider();
  if (!p) return false;
  if (p === "klaviyo") {
    const r = await fetch("https://a.klaviyo.com/api/events/", {
      method: "POST",
      headers: { Authorization: `Klaviyo-API-Key ${env().KLAVIYO_PRIVATE_KEY}`, revision: "2026-07-15", "content-type": "application/vnd.api+json", accept: "application/vnd.api+json" },
      body: JSON.stringify({ data: { type: "event", attributes: {
        properties: { subject, text, html, ...properties },
        metric: { data: { type: "metric", attributes: { name: BRIEFING_METRIC } } },
        profile: { data: { type: "profile", attributes: { email: to } } },
      } } }),
    });
    if (!r.ok) throw new Error(`Klaviyo event failed (${r.status})`);
    return true;
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env().RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env().EMAIL_FROM, to: [to], subject, text, html }),
  });
  if (!r.ok) throw new Error(`Email send failed (${r.status})`);
  return true;
}
