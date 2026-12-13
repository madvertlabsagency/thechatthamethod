import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import type { BriefingContent } from "./briefing";
import { dayInZone } from "./series";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Emails each opted-in user today's briefings for the businesses they belong to. At most once per user per day. */
export async function sendBriefingEmails() {
  if (!emailConfigured()) return { skipped: "email not configured" };
  const svc = createServiceClient();
  const { data: prefs } = await svc.from("user_preferences").select("user_id, timezone, briefing_email_last_sent").eq("briefing_email", true).limit(500);
  let sent = 0;
  for (const p of prefs ?? []) {
    const today = dayInZone(new Date(), p.timezone ?? "Asia/Karachi");
    if (p.briefing_email_last_sent === today) continue;
    try {
      const [{ data: prof }, { data: mem }] = await Promise.all([
        svc.from("profiles").select("email").eq("id", p.user_id).single(),
        svc.from("organization_members").select("organization_id").eq("user_id", p.user_id),
      ]);
      if (!prof?.email || !mem?.length) continue;
      const { data: biz } = await svc.from("businesses").select("id, brand_name, is_demo").in("organization_id", mem.map((m) => m.organization_id)).is("archived_at", null);
      const parts: { name: string; c: BriefingContent }[] = [];
      for (const b of biz ?? []) {
        if (b.is_demo) continue;
        const { data: br } = await svc.from("briefings").select("content").eq("business_id", b.id).eq("for_date", today).maybeSingle();
        if (br) parts.push({ name: b.brand_name, c: br.content as BriefingContent });
      }
      if (!parts.length) continue;
      const url = `${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/app/briefing`;
      const text = parts.map(({ name, c }) => `${name}\n${c.headline}\n${c.actions.map((a, i) => `${i + 1}. ${a}`).join("\n")}`).join("\n\n") + `\n\nOpen: ${url}`;
      const html = parts.map(({ name, c }) => `<h2 style="font-family:sans-serif">${esc(name)}</h2><p style="font-family:sans-serif">${esc(c.headline)}</p><ol style="font-family:sans-serif">${c.actions.map((a) => `<li>${esc(a)}</li>`).join("")}</ol>`).join("") + `<p style="font-family:sans-serif"><a href="${url}">Open the full briefing</a></p>`;
      await sendEmail(prof.email, `Daily briefing ${today}`, text, html, { date: today, url, businesses: parts.map(({ name, c }) => ({ name, headline: c.headline, actions: c.actions })) });
      await svc.from("user_preferences").update({ briefing_email_last_sent: today }).eq("user_id", p.user_id);
      sent++;
    } catch (e) {
      log("error", "briefing.email_failed", { userId: p.user_id, error: (e as Error).message });
    }
  }
  return { sent };
}
