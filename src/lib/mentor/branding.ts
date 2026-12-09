import "server-only";
import { cache } from "react";
import { getFlags } from "@/lib/flags";
import { createServiceClient } from "@/lib/supabase/server";

export const MENTOR_STATES = [
  "welcome", "listening", "thinking", "teaching", "warning", "appreciation", "serious", "business_partner",
] as const;
export type MentorState = (typeof MENTOR_STATES)[number];

export type MentorPresentation = {
  branded: boolean;
  /** Shown name: the mentor's name only when branding is authorised. */
  mentorName: string;
  assistantName: string;
  title: string | null;
  portraits: Partial<Record<MentorState, string>>;
  reason: string;
};

/**
 * Mentor name and likeness are shown only when the deployment flag, the runtime flag,
 * AND recorded name + likeness consents are all present. Otherwise a neutral AI identity.
 */
export const getMentorPresentation = cache(async (): Promise<MentorPresentation> => {
  const flags = await getFlags();
  const svc = createServiceClient();
  const neutral: MentorPresentation = {
    branded: false,
    mentorName: "the mentor",
    assistantName: "AI Mentor",
    title: null,
    portraits: {},
    reason: "",
  };
  if (!flags.mentorBrandingRequested) return { ...neutral, reason: "Mentor branding flag is off" };

  const [{ data: nameOk }, { data: likenessOk }, { data: profile }] = await Promise.all([
    svc.rpc("mentor_consent_granted", { kind: "name" }),
    svc.rpc("mentor_consent_granted", { kind: "likeness" }),
    svc.from("mentor_profiles").select("id, display_name, public_title").eq("is_active", true).limit(1).maybeSingle(),
  ]);
  if (!profile || !nameOk) return { ...neutral, reason: "Name consent not recorded" };

  const portraits: MentorPresentation["portraits"] = {};
  if (likenessOk) {
    const { data: assets } = await svc
      .from("mentor_assets")
      .select("state, storage_path")
      .eq("mentor_profile_id", profile.id)
      .eq("is_active", true);
    if (assets?.length) {
      const { data: signed } = await svc.storage
        .from("mentor-assets")
        .createSignedUrls(assets.map((a) => a.storage_path), 60 * 60);
      assets.forEach((a, i) => {
        const url = signed?.[i]?.signedUrl;
        if (url) portraits[a.state as MentorState] = url;
      });
    }
  }
  return {
    branded: true,
    mentorName: profile.display_name,
    assistantName: `Ask ${profile.display_name.split(" ")[0]}`,
    title: profile.public_title,
    portraits,
    reason: likenessOk ? "Name and likeness consent recorded" : "Name consent recorded; likeness consent missing",
  };
});
