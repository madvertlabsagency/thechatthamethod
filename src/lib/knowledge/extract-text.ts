import "server-only";
import type { PageText } from "./chunker";
import type { FileKind } from "./file-validation";

export type ExtractionResult = {
  pages: PageText[];
  pageCount: number | null;
  status: "extracted" | "needs_manual";
  note?: string;
};

/** Extracts text with page numbers preserved where the format has pages. */
export async function extractText(kind: FileKind, bytes: Uint8Array): Promise<ExtractionResult> {
  if (kind === "text") {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return { pages: [{ page: null, text }], pageCount: null, status: "extracted" };
  }
  if (kind === "docx") {
    const mammoth = await import("mammoth");
    const { value, messages } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return {
      pages: [{ page: null, text: value }],
      pageCount: null,
      status: value.trim() ? "extracted" : "needs_manual",
      note: messages.length ? messages.map((m) => m.message).slice(0, 5).join("; ") : undefined,
    };
  }
  // PDF
  const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text, totalPages } = await pdfText(pdf, { mergePages: false });
  const pages = (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
  const chars = pages.reduce((n, p) => n + p.text.trim().length, 0);
  // Scanned PDFs have no text layer. We do not silently discard them: flag for OCR/manual entry.
  if (chars < 20 * Math.max(1, totalPages)) {
    return {
      pages,
      pageCount: totalPages,
      status: "needs_manual",
      note: "Little or no embedded text found (likely scanned). OCR arrives in Phase 5; paste a transcription in the review screen.",
    };
  }
  return { pages, pageCount: totalPages, status: "extracted" };
}
