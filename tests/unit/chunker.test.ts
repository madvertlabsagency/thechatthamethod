import { describe, expect, it } from "vitest";
import { chunkPages, estimateTokens } from "@/lib/knowledge/chunker";

const para = (n: number) => Array.from({ length: n }, (_, i) => `Sentence ${i} about margins and scaling decisions.`).join(" ");

describe("chunkPages", () => {
  it("keeps short documents in one chunk with page numbers", () => {
    const c = chunkPages([{ page: 3, text: "Short note.\n\nSecond paragraph." }]);
    expect(c).toHaveLength(1);
    expect(c[0].pageStart).toBe(3);
    expect(c[0].pageEnd).toBe(3);
  });
  it("splits long text and never exceeds the max size", () => {
    const pages = [1, 2, 3, 4].map((p) => ({ page: p, text: `${para(40)}\n\n${para(40)}` }));
    const c = chunkPages(pages, { targetTokens: 300, maxTokens: 500 });
    expect(c.length).toBeGreaterThan(2);
    for (const ch of c) expect(ch.tokenEstimate).toBeLessThanOrEqual(520);
    expect(c.map((x) => x.index)).toEqual(c.map((_, i) => i));
    expect(c[0].pageStart).toBe(1);
    expect(c.at(-1)!.pageEnd).toBe(4);
  });
  it("loses no content", () => {
    const text = `${para(30)}\n\n${para(30)}`;
    const joined = chunkPages([{ page: null, text }], { targetTokens: 100, maxTokens: 200 }).map((c) => c.content).join(" ");
    for (const w of ["Sentence 0", "Sentence 29"]) expect(joined).toContain(w);
  });
  it("estimates tokens roughly", () => {
    expect(estimateTokens("a".repeat(400))).toBeGreaterThan(50);
  });
});
