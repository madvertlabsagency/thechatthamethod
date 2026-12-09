import { Badge, Notice, PageHeader, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { MENTOR_STATES } from "@/lib/mentor/branding";
import { formatDateTime } from "@/lib/utils";
import { AssetUploadForm } from "../forms";

export const metadata = { title: "Approved Assets" };

export default async function AssetsPage() {
  await requireRole(["platform_owner", "platform_admin", "mentor_reviewer"]);
  const supabase = await createClient();
  const { data: profile } = await supabase.from("mentor_profiles").select("id, display_name").eq("is_active", true).limit(1).maybeSingle();
  if (!profile) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
        <PageHeader eyebrow="Mentor settings" title="Approved Assets" />
        <Notice tone="warning">Create the mentor profile first (Mentor Profile & Consent).</Notice>
      </div>
    );
  }
  const { data: assets } = await supabase.from("mentor_assets").select("*").eq("mentor_profile_id", profile.id).eq("is_active", true);
  const byState = Object.fromEntries((assets ?? []).map((a) => [a.state, a]));
  const paths = (assets ?? []).map((a) => a.storage_path);
  const { data: signed } = paths.length ? await supabase.storage.from("mentor-assets").createSignedUrls(paths, 600) : { data: [] };
  const urlFor = (p: string) => signed?.find((s) => s.path === p)?.signedUrl;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Mentor settings" title="Approved Assets" description="Transparent portraits per presentation state. Replacing an image takes effect without code changes. Portraits are only shown to users when likeness consent is recorded." />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {MENTOR_STATES.map((st) => {
          const a = byState[st];
          const url = a ? urlFor(a.storage_path) : undefined;
          return (
            <li key={st}>
              <Surface className="flex h-full flex-col p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium capitalize">{st.replace("_", " ")}</p>
                  {a ? <Badge tone="success">active</Badge> : <Badge>empty</Badge>}
                </div>
                <div className="my-3 grid h-48 place-items-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(#151a2d_0%_25%,#101522_0%_50%)] bg-[length:16px_16px]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimisable */}
                  {url ? <img src={url} alt={`${st} portrait`} className="h-full object-contain" /> : <span className="text-xs text-fg-3">No image</span>}
                </div>
                {a && <p className="mb-2 text-[11px] text-fg-3">{a.width}×{a.height} · {formatDateTime(a.created_at)}</p>}
                <div className="mt-auto"><AssetUploadForm profileId={profile.id} state={st} /></div>
              </Surface>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
