import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type BizOption = { id: string; brand_name: string; is_demo: boolean; currency: string };

/** Businesses the user can see, and the one selected by ?business= (or the first). */
export async function selectBusiness(supabase: SupabaseClient, param?: string) {
  const { data } = await supabase.from("businesses").select("id, brand_name, is_demo, currency").is("archived_at", null).order("created_at");
  const businesses = (data ?? []) as BizOption[];
  const current = businesses.find((b) => b.id === param) ?? businesses[0] ?? null;
  return { businesses, current };
}

export async function userTimeZone(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from("user_preferences").select("timezone").eq("user_id", userId).maybeSingle();
  return (data?.timezone as string | undefined) ?? "Asia/Karachi";
}
