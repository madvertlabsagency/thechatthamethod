import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, SectionTitle, Stat, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { formatUsdMicro } from "@/lib/utils";
import { DeleteAccountForm, ProfileForm } from "./settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const dayStart = new Date(new Date().toISOString().slice(0, 10)).toISOString();
  const [{ data: profile }, { data: prefs }, { data: usage }] = await Promise.all([
    supabase.from("profiles").select("full_name, display_name, timezone, preferred_language").eq("id", user.id).single(),
    supabase.from("user_preferences").select("mentor_mode, reduced_motion").eq("user_id", user.id).maybeSingle(),
    supabase.from("usage_records").select("cost_micro_usd, input_tokens, output_tokens").eq("user_id", user.id).gte("created_at", dayStart),
  ]);
  const spent = (usage ?? []).reduce((n, u) => n + Number(u.cost_micro_usd), 0);
  const tokens = (usage ?? []).reduce((n, u) => n + u.input_tokens + u.output_tokens, 0);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader eyebrow="Personal" title="Settings" />
      <div className="space-y-5">
        <Surface className="p-6">
          <SectionTitle>Profile & preferences</SectionTitle>
          <ProfileForm
            timezones={Intl.supportedValuesOf("timeZone")}
            d={{
              full_name: profile?.full_name ?? profile?.display_name ?? "",
              timezone: profile?.timezone ?? "Asia/Karachi",
              preferred_language: profile?.preferred_language ?? "roman_ur",
              mentor_mode: prefs?.mentor_mode ?? "auto",
              reduced_motion: prefs?.reduced_motion ?? false,
            }}
          />
        </Surface>
        <Surface className="p-6">
          <SectionTitle>AI usage today (UTC)</SectionTitle>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Estimated cost" value={formatUsdMicro(spent)} />
            <Stat label="Tokens" value={tokens.toLocaleString()} />
          </div>
          <p className="mt-3 text-xs text-fg-3">Daily limits protect the private-beta budget. When a limit is reached, the mentor switches to retrieval-only answers.</p>
        </Surface>
        <Surface className="p-6">
          <SectionTitle>Your data</SectionTitle>
          <p className="mb-4 text-sm text-fg-2">Export everything we store about you: profile, businesses, conversations, citations and feedback.</p>
          <Button asChild variant="secondary"><a href="/api/me/export"><Download /> Download my data (JSON)</a></Button>
        </Surface>
        <Surface className="border-critical/20 p-6">
          <SectionTitle>Delete account</SectionTitle>
          <DeleteAccountForm />
        </Surface>
      </div>
    </div>
  );
}
