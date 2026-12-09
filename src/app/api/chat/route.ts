import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser, getMemberships } from "@/lib/auth/session";
import { ChatError, chatRequestSchema, maybeSummarize, runMentorChat, type ChatEvent } from "@/lib/mentor/chat";
import { log, newRequestId } from "@/lib/log";

export const maxDuration = 60;

export async function POST(request: Request) {
  const requestId = newRequestId();
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  // CSRF: same-origin check for this cookie-authenticated endpoint
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return Response.json({ error: "Cross-origin request blocked" }, { status: 403 });
  }
  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const memberships = await getMemberships();
  const org = memberships.find((m) => m.organization_id === user.activeOrganizationId) ?? memberships[0];
  if (!org) return Response.json({ error: "No workspace" }, { status: 403 });
  const supabase = await createClient();

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: ChatEvent) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
      try {
        const res = await runMentorChat({ supabase, user, orgId: org.organization_id, req: parsed.data, emit, signal: request.signal });
        after(() => maybeSummarize(res.conversationId, user.id, org.organization_id, res.messageCount));
      } catch (e) {
        const msg = e instanceof ChatError ? e.message : "Kuch ghalat ho gaya. Dobara try karein.";
        if (!(e instanceof ChatError)) log("error", "chat.failed", { requestId, error: (e as Error).message });
        emit({ type: "error", message: msg });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-request-id": requestId },
  });
}
