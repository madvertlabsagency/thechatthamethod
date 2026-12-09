export type ChatRole = "user" | "assistant";
export type ChatTurn = { role: ChatRole; content: string };

export type ToolSpec = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
};

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "done"; stopReason: string | null; usage: TokenUsage; model: string };

export type TokenUsage = { inputTokens: number; outputTokens: number; cacheReadTokens: number };

export type ToolResult = { id: string; content: string; isError?: boolean };

export interface ChatProvider {
  readonly name: string;
  /**
   * Runs a tool loop: streams text, invokes `runTool` for tool calls, and continues
   * until the model stops or `maxToolRounds` is reached.
   */
  streamWithTools(opts: {
    model: string;
    system: string;
    messages: ChatTurn[];
    tools: ToolSpec[];
    maxTokens: number;
    effort?: "low" | "medium" | "high";
    maxToolRounds?: number;
    runTool: (name: string, input: unknown) => Promise<{ content: string; isError?: boolean }>;
    onText: (text: string) => void;
    signal?: AbortSignal;
  }): Promise<{ text: string; usage: TokenUsage; model: string; stopReason: string | null }>;

  /** Single structured JSON completion (used by extraction). */
  completeJson<T>(opts: {
    model: string;
    system: string;
    prompt: string;
    schema: Record<string, unknown>;
    maxTokens: number;
  }): Promise<{ data: T; usage: TokenUsage; model: string }>;
}

export interface EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  embed(texts: string[], kind: "query" | "document"): Promise<{ vectors: number[][]; tokens: number }>;
}
