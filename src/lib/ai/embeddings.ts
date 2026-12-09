import "server-only";
import type { EmbeddingProvider } from "./types";

/** OpenAI-compatible /embeddings endpoint (OpenAI, or any compatible gateway via base URL). */
export class OpenAIEmbeddings implements EmbeddingProvider {
  readonly name = "openai";
  constructor(
    readonly model: string,
    private apiKey: string,
    private dimensions: number,
    private baseUrl = "https://api.openai.com/v1",
  ) {}
  async embed(texts: string[]) {
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, input: texts, dimensions: this.dimensions }),
    });
    if (!res.ok) throw new Error(`Embedding request failed (${res.status})`);
    const json = (await res.json()) as { data: { embedding: number[]; index: number }[]; usage?: { total_tokens: number } };
    const vectors = json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
    return { vectors, tokens: json.usage?.total_tokens ?? 0 };
  }
}

/** Voyage AI embeddings (multilingual models handle Urdu / Roman Urdu queries). */
export class VoyageEmbeddings implements EmbeddingProvider {
  readonly name = "voyage";
  constructor(
    readonly model: string,
    private apiKey: string,
    private dimensions: number,
    private baseUrl = "https://api.voyageai.com/v1",
  ) {}
  async embed(texts: string[], kind: "query" | "document") {
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, input: texts, input_type: kind, output_dimension: this.dimensions }),
    });
    if (!res.ok) throw new Error(`Embedding request failed (${res.status})`);
    const json = (await res.json()) as { data: { embedding: number[]; index: number }[]; usage?: { total_tokens: number } };
    return { vectors: json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding), tokens: json.usage?.total_tokens ?? 0 };
  }
}
