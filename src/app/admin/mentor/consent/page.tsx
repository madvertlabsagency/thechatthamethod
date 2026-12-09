import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { hasRole, requireRole } from "@/lib/auth/session";
import { getFlags } from "@/lib/flags";
import { getMentorPresentation } from "@/lib/mentor/branding";
import { formatDateTime } from "@/lib/utils";
import { ConsentForm, MentorProfileForm } from "../forms";

export const metadata = { title: "Mentor Profile & Consent" };

const TYPES = ["name", "likeness", "voice", "course_material", "public_copy", "public_launch"] as const;

export default async function ConsentPage() {
  const user = await requireRole(["platform_owner", "platform_admin", "mentor_reviewer"]);
  const supabase = await createClient();
  const { data: profile } = await supabase.from("mentor_profiles").select("*").eq("is_active", true).limit(1).maybeSingle();
  const { data: consents } = profile
    ? await supabase.from("mentor_consents").select("*").eq("mentor_profile_id", profile.id).order("created_at", { ascending: false })
    : { data: [] };
  const latest = Object.fromEntries(TYPES.map((t) => [t, (consents ?? []).find((c) => c.consent_type === t)]));
  const flags = await getFlags();
  const presentation = await getMentorPresentation();
  const canRecord = hasRole(user, ["platform_owner", "mentor_reviewer"]);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Mentor settings" title="Mentor Profile & Consent" description="Mentor name, likeness and voice appear only when the deployment flag, the runtime flag and recorded consent all allow it. Consent can be withdrawn at any time and takes effect immediately." />
      <Notice tone={presentation.branded ? "success" : "neutral"} title={`Current presentation: ${presentation.branded ? `branded as ${presentation.mentorName}` : "neutral AI identity"}`} className="mb-6">
        {presentation.reason}. Env ENABLE_MENTOR_BRANDING={String(flags.env.ENABLE_MENTOR_BRANDING)}, runtime flag mentor_branding={String(!!flags.db.mentor_branding)}.
      </Notice>
      <div className="grid gap-5 lg:grid-cols-2">
        <Surface className="p-5">
          <SectionTitle>Mentor profile</SectionTitle>
          <MentorProfileForm d={profile ?? {}} />
        </Surface>
        <Surface className="p-5">
          <SectionTitle>Current consent status</SectionTitle>
          <ul className="space-y-2 text-sm">
            {TYPES.map((t) => {
              const c = latest[t];
              return (
                <li key={t} className="flex items-center justify-between gap-2">
                  <span className="capitalize text-fg-2">{t.replace("_", " ")}</span>
                  {c ? <Badge tone={c.status === "granted" ? "success" : c.status === "withdrawn" ? "critical" : "warning"}>{c.status} · {formatDateTime(c.created_at)}</Badge> : <Badge>not recorded</Badge>}
                </li>
              );
            })}
          </ul>
        </Surface>
      </div>
      {profile && canRecord && (
        <Surface className="mt-5 p-5">
          <SectionTitle>Record a consent decision</SectionTitle>
          <ConsentForm profileId={profile.id} />
        </Surface>
      )}
      <Surface className="mt-5 p-5">
        <SectionTitle>Consent history (append-only)</SectionTitle>
        <ul className="space-y-2 text-sm">
          {(consents ?? []).map((c) => (
            <li key={c.id} className="border-b border-line pb-2 last:border-0">
              <span className="text-fg-3">{formatDateTime(c.created_at)}</span> · <span className="capitalize">{c.consent_type.replace("_", " ")}</span> → <Badge tone={c.status === "granted" ? "success" : c.status === "withdrawn" ? "critical" : "warning"}>{c.status}</Badge>
              {c.scope && <span className="text-fg-2"> · scope: {c.scope}</span>}
              <p className="mt-1 text-xs text-fg-2">Evidence: {c.evidence_note}</p>
            </li>
          ))}
          {!consents?.length && <li className="text-fg-3">No consent recorded. The platform uses a neutral AI identity.</li>}
        </ul>
      </Surface>
    </div>
  );
}
