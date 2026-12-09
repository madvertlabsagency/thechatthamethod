/**
 * Splits extracted text into retrieval chunks on meaningful boundaries
 * (headings → paragraphs → sentences), preserving page numbers.
 */
export type PageText = { page: number | null; text: string };
export type Chunk = { index: number; content: string; pageStart: number | null; pageEnd: number | null; tokenEstimate: number };

export function estimateTokens(text: string) {
  // ~4 chars/token for Latin script; Urdu script tokenizes denser.
  const urdu = text.match(/[؀-ۿ]/g)?.length ?? 0;
  return Math.ceil((text.length - urdu) / 4 + urdu / 2);
}

function splitUnits(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!normalized) return [];
  // Paragraph units; headings stay attached to the following paragraph.
  const paras = normalized.split(/\n\s*\n/);
  const units: string[] = [];
  let pendingHeading = "";
  for (const p of paras) {
    const t = p.trim();
    if (!t) continue;
    const isHeading = t.length < 90 && !/[.!?۔]$/.test(t) && t.split("\n").length === 1;
    if (isHeading) {
      pendingHeading = pendingHeading ? `${pendingHeading}\n${t}` : t;
      continue;
    }
    units.push(pendingHeading ? `${pendingHeading}\n${t}` : t);
    pendingHeading = "";
  }
  if (pendingHeading) units.push(pendingHeading);
  return units;
}

function splitLong(unit: string, maxTokens: number): string[] {
  if (estimateTokens(unit) <= maxTokens) return [unit];
  const sentences = unit.match(/[^.!?۔\n]+[.!?۔]*[\s\n]*/g) ?? [unit];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (estimateTokens(cur + s) > maxTokens && cur) {
      out.push(cur.trim());
      cur = "";
    }
    if (estimateTokens(s) > maxTokens) {
      // hard split very long run-on text
      const size = maxTokens * 4;
      for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size).trim());
      continue;
    }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function chunkPages(pages: PageText[], opts: { targetTokens?: number; maxTokens?: number } = {}): Chunk[] {
  const target = opts.targetTokens ?? 350;
  const max = opts.maxTokens ?? 600;
  type U = { text: string; page: number | null };
  const units: U[] = [];
  for (const p of pages) for (const u of splitUnits(p.text)) for (const piece of splitLong(u, max)) units.push({ text: piece, page: p.page });

  const chunks: Chunk[] = [];
  let buf: U[] = [];
  let bufTokens = 0;
  const flush = () => {
    if (!buf.length) return;
    const content = buf.map((u) => u.text).join("\n\n");
    const pagesIn = buf.map((u) => u.page).filter((p): p is number => p !== null);
    chunks.push({
      index: chunks.length,
      content,
      pageStart: pagesIn.length ? Math.min(...pagesIn) : null,
      pageEnd: pagesIn.length ? Math.max(...pagesIn) : null,
      tokenEstimate: estimateTokens(content),
    });
    buf = [];
    bufTokens = 0;
  };
  for (const u of units) {
    const t = estimateTokens(u.text);
    if (buf.length && bufTokens + t > target) flush();
    buf.push(u);
    bufTokens += t;
  }
  flush();
  return chunks;
}
