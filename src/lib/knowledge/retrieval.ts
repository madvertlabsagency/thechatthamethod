import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getEmbeddingProvider } from "@/lib/ai/provider";
import { log } from "@/lib/log";

export type RetrievedItem = {
  kind: "principle" | "chunk";
  itemId: string;
  principleId: string | null;
  sourceId: string | null;
  code: string | null;
  title: string;
  category: string | null;
  reference: string | null;
  content: string;
  score: number;
};

/** Queries shorter than this rarely retrieve meaningfully; keep the threshold low for Roman Urdu. */
const MIN_SCORE = 0.005;

/**
 * Hybrid retrieval over approved + published knowledge only. Visibility is enforced in
 * the database function using the *caller's* identity (pass the user's RLS client).
 */
export async function searchKnowledge(
  supabase: SupabaseClient,
  query: string,
  opts: { limit?: number; category?: string } = {},
): Promise<{ items: RetrievedItem[]; usedEmbeddings: boolean; embeddingTokens: number }> {
  let embedding: number[] | null = null;
  let embeddingTokens = 0;
  const provider = getEmbeddingProvider();
  if (provider) {
    try {
      const r = await provider.embed([query.slice(0, 2000)], "query");
      embedding = r.vectors[0] ?? null;
      embeddingTokens = r.tokens;
    } catch (e) {
      log("warn", "retrieval.embedding_failed", { error: (e as Error).message });
    }
  }
  const { data, error } = await supabase.rpc("search_knowledge", {
    query_text: query,
    query_embedding: embedding ? JSON.stringify(embedding) : null,
    match_count: opts.limit ?? 6,
    category_filter: opts.category ?? null,
    min_score: MIN_SCORE,
  });
  if (error) {
    log("error", "retrieval.failed", { error: error.message });
    return { items: [], usedEmbeddings: false, embeddingTokens };
  }
  const items = (data ?? []).map((r: Record<string, unknown>) => ({
    kind: r.kind as RetrievedItem["kind"],
    itemId: r.item_id as string,
    principleId: (r.principle_id as string) ?? null,
    sourceId: (r.source_id as string) ?? null,
    code: (r.code as string) ?? null,
    title: r.title as string,
    category: (r.category as string) ?? null,
    reference: (r.reference as string) ?? null,
    content: r.content as string,
    score: Number(r.score),
  }));
  return { items, usedEmbeddings: Boolean(embedding), embeddingTokens };
}
