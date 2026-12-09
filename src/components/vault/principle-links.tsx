import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

/** Links to the published versions of the given principles. */
export async function PrincipleLinks({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  const supabase = await createClient();
  // principle_versions RLS only returns the live published version of each readable principle.
  const { data: vs } = await supabase.from("principle_versions").select("code, title").in("principle_id", ids).is("superseded_at", null);
  if (!vs?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {vs.map((v) => <li key={v.code}><Link href={`/app/principles/${v.code}`} className="inline-flex rounded-full border border-indigo/30 bg-indigo/[0.08] px-2.5 py-1 text-xs text-indigo-soft hover:bg-indigo/15">{v.code} · {v.title}</Link></li>)}
    </ul>
  );
}
