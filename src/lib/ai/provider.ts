import "server-only";
import { env } from "@/lib/env";
import { AnthropicProvider } from "./anthropic";
import { OpenAIEmbeddings, VoyageEmbeddings } from "./embeddings";
import type { ChatProvider, EmbeddingProvider } from "./types";

let chat: ChatProvider | null | undefined;
let emb: EmbeddingProvider | null | undefined;

/** Returns the configured chat provider, or null when AI is not configured. */
export function getChatProvider(): ChatProvider | null {
  if (chat !== undefined) return chat;
  const e = env();
  chat = e.AI_PROVIDER === "anthropic" && e.AI_PROVIDER_API_KEY ? new AnthropicProvider(e.AI_PROVIDER_API_KEY) : null;
  return chat;
}

export function getEmbeddingProvider(): EmbeddingProvider | null {
  if (emb !== undefined) return emb;
  const e = env();
  if (e.AI_EMBEDDING_PROVIDER === "openai" && e.AI_EMBEDDING_API_KEY) {
    emb = new OpenAIEmbeddings(e.AI_EMBEDDING_MODEL, e.AI_EMBEDDING_API_KEY, e.AI_EMBEDDING_DIMENSIONS, e.AI_EMBEDDING_BASE_URL);
  } else if (e.AI_EMBEDDING_PROVIDER === "voyage" && e.AI_EMBEDDING_API_KEY) {
    emb = new VoyageEmbeddings(e.AI_EMBEDDING_MODEL, e.AI_EMBEDDING_API_KEY, e.AI_EMBEDDING_DIMENSIONS, e.AI_EMBEDDING_BASE_URL);
  } else emb = null;
  return emb;
}

/** Deterministic model routing: complex decisions → reasoning model, everything else → low-cost chat model. */
const DECISION_SIGNALS = [
  "scale", "scaling", "budget", "launch", "invest", "hire", "hiring", "pricing", "price", "supplier",
  "should i", "kya mujhe", "karun", "karoon", "decision", "faisla", "inventory", "new market", "expand", "strategy",
];
export function routeModel(message: string, opts: { forceReasoning?: boolean } = {}) {
  const e = env();
  const m = message.toLowerCase();
  const complex = opts.forceReasoning || message.length > 900 || DECISION_SIGNALS.some((s) => m.includes(s));
  return { model: complex ? e.AI_REASONING_MODEL : e.AI_CHAT_MODEL, tier: complex ? ("reasoning" as const) : ("chat" as const) };
}
