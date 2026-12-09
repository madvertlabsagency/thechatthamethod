import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ChatProvider, TokenUsage } from "./types";

export class AnthropicProvider implements ChatProvider {
  readonly name = "anthropic";
  private client: Anthropic;
  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, maxRetries: 2 });
  }

  async streamWithTools(opts: Parameters<ChatProvider["streamWithTools"]>[0]) {
    const messages: Anthropic.MessageParam[] = opts.messages.map((m) => ({ role: m.role, content: m.content }));
    const tools: Anthropic.Tool[] = opts.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.input_schema as Anthropic.Tool.InputSchema,
    }));
    const usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
    let text = "";
    let stopReason: string | null = null;
    let model = opts.model;
    const maxRounds = opts.maxToolRounds ?? 3;

    for (let round = 0; round <= maxRounds; round++) {
      const stream = this.client.messages.stream(
        {
          model: opts.model,
          max_tokens: opts.maxTokens,
          // Stable system prompt is cached; volatile context lives in messages.
          system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
          messages,
          tools: round < maxRounds && tools.length ? tools : undefined,
          output_config: { effort: opts.effort ?? "low" },
        },
        { signal: opts.signal },
      );
      stream.on("text", (delta) => {
        text += delta;
        opts.onText(delta);
      });
      const final = await stream.finalMessage();
      model = final.model;
      stopReason = final.stop_reason;
      usage.inputTokens += final.usage.input_tokens + (final.usage.cache_creation_input_tokens ?? 0);
      usage.outputTokens += final.usage.output_tokens;
      usage.cacheReadTokens += final.usage.cache_read_input_tokens ?? 0;

      if (final.stop_reason === "refusal") break;
      if (final.stop_reason !== "tool_use") break;

      const calls = final.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      messages.push({ role: "assistant", content: final.content });
      const results = await Promise.all(
        calls.map(async (c) => {
          try {
            const r = await opts.runTool(c.name, c.input);
            return { type: "tool_result" as const, tool_use_id: c.id, content: r.content, is_error: r.isError };
          } catch (e) {
            return { type: "tool_result" as const, tool_use_id: c.id, content: `Tool error: ${(e as Error).message}`, is_error: true };
          }
        }),
      );
      messages.push({ role: "user", content: results });
      if (text && !text.endsWith("\n")) {
        text += "\n\n";
        opts.onText("\n\n");
      }
    }
    return { text, usage, model, stopReason };
  }

  async completeJson<T>(opts: Parameters<ChatProvider["completeJson"]>[0]) {
    const res = await this.client.messages.create({
      model: opts.model,
      max_tokens: opts.maxTokens,
      system: opts.system,
      messages: [{ role: "user", content: opts.prompt }],
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: opts.schema },
      },
    });
    if (res.stop_reason === "refusal") throw new Error("Model declined the extraction request");
    const textBlock = res.content.find((b): b is Anthropic.TextBlock => b.type === "text");
    if (!textBlock) throw new Error("No JSON returned");
    return {
      data: JSON.parse(textBlock.text) as T,
      usage: {
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
        cacheReadTokens: res.usage.cache_read_input_tokens ?? 0,
      },
      model: res.model,
    };
  }
}
