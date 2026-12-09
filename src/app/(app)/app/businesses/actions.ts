"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireActiveOrg } from "@/lib/auth/session";
import { businessFormSchema } from "@/lib/business/schema";
import { audit } from "@/lib/audit";

export type BusinessFormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

function parse(form: FormData) {
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  return businessFormSchema.safeParse(raw);
}
function fieldErrors(err: z.ZodError) {
  return Object.fromEntries(err.issues.map((i) => [String(i.path[0]), i.message]));
}

export async function createBusiness(_: BusinessFormState, form: FormData): Promise<BusinessFormState> {
  const { user, membership } = await requireActiveOrg();
  const parsed = parse(form);
  if (!parsed.success) return { error: "Kuch fields theek karein.", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .insert({ ...parsed.data, organization_id: membership.organization_id, created_by: user.id })
    .select("id")
    .single();
  if (error || !data) return { error: membership.role === "student" || membership.role === "read_only" ? "Aap ke role ko business banane ki ijazat nahi." : "Business save nahi hua." };
  await audit({ actorId: user.id, action: "business.created", targetType: "business", targetId: data.id, organizationId: membership.organization_id });
  revalidatePath("/app/businesses");
  redirect(`/app/businesses/${data.id}`);
}

export async function updateBusiness(id: string, _: BusinessFormState, form: FormData): Promise<BusinessFormState> {
  const { user } = await requireActiveOrg();
  const parsed = parse(form);
  if (!parsed.success) return { error: "Kuch fields theek karein.", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("businesses").update(parsed.data).eq("id", z.string().uuid().parse(id)).select("id, organization_id").maybeSingle();
  if (error || !data) return { error: "Update nahi hua (access check karein)." };
  await audit({ actorId: user.id, action: "business.updated", targetType: "business", targetId: id, organizationId: data.organization_id });
  revalidatePath(`/app/businesses/${id}`);
  redirect(`/app/businesses/${id}`);
}

export async function deleteBusiness(id: string) {
  const { user } = await requireActiveOrg();
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").delete().eq("id", z.string().uuid().parse(id)).select("id, organization_id").maybeSingle();
  if (data) await audit({ actorId: user.id, action: "business.deleted", targetType: "business", targetId: id, organizationId: data.organization_id });
  revalidatePath("/app/businesses");
  redirect("/app/businesses");
}
