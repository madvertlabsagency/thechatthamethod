import "server-only";
import { cache } from "react";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";

/** A feature is on only when BOTH the deployment env flag and the runtime DB flag are on. */
export const getFlags = cache(async () => {
  const e = env();
  const { data } = await createServiceClient().from("feature_flags").select("key, enabled");
  const db = Object.fromEntries((data ?? []).map((f) => [f.key, f.enabled])) as Record<string, boolean>;
  return {
    publicSignup: e.ENABLE_PUBLIC_SIGNUP && !!db.public_signup,
    mentorBrandingRequested: e.ENABLE_MENTOR_BRANDING && !!db.mentor_branding,
    voice: e.ENABLE_VOICE && !!db.voice,
    shopify: e.ENABLE_SHOPIFY && !!db.shopify,
    env: {
      ENABLE_PUBLIC_SIGNUP: e.ENABLE_PUBLIC_SIGNUP,
      ENABLE_MENTOR_BRANDING: e.ENABLE_MENTOR_BRANDING,
      ENABLE_VOICE: e.ENABLE_VOICE,
      ENABLE_SHOPIFY: e.ENABLE_SHOPIFY,
    },
    db,
  };
});
