/** Validates uploaded knowledge files by size, declared type AND magic bytes. */
export const ALLOWED_TYPES = {
  "application/pdf": { ext: [".pdf"], kind: "pdf" },
  "text/plain": { ext: [".txt"], kind: "text" },
  "text/markdown": { ext: [".md", ".markdown"], kind: "text" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { ext: [".docx"], kind: "docx" },
} as const;
export type AllowedMime = keyof typeof ALLOWED_TYPES;
export type FileKind = (typeof ALLOWED_TYPES)[AllowedMime]["kind"];

export type ValidationResult = { ok: true; mime: AllowedMime; kind: FileKind } | { ok: false; error: string };

function startsWith(bytes: Uint8Array, sig: number[]) {
  return sig.every((b, i) => bytes[i] === b);
}

export function sniffKind(bytes: Uint8Array): "pdf" | "zip" | "text" | "binary" {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "zip"; // docx container
  const head = bytes.subarray(0, Math.min(bytes.length, 4096));
  let ctrl = 0;
  for (const b of head) if (b === 0 || (b < 9 && b !== 0)) ctrl++;
  return ctrl === 0 ? "text" : "binary";
}

export function validateUpload(input: { name: string; type: string; size: number; bytes: Uint8Array }, maxBytes: number): ValidationResult {
  const name = input.name.toLowerCase();
  if (input.size <= 0) return { ok: false, error: "File is empty" };
  if (input.size > maxBytes) return { ok: false, error: `File exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit` };
  const entry = (Object.entries(ALLOWED_TYPES) as [AllowedMime, (typeof ALLOWED_TYPES)[AllowedMime]][]).find(([, v]) =>
    (v.ext as readonly string[]).some((e) => name.endsWith(e)),
  );
  if (!entry) return { ok: false, error: "Unsupported file type. Phase 1 accepts PDF, DOCX, TXT and Markdown." };
  const [mime, meta] = entry;
  const sniffed = sniffKind(input.bytes);
  const expected = meta.kind === "pdf" ? "pdf" : meta.kind === "docx" ? "zip" : "text";
  if (sniffed !== expected) return { ok: false, error: `File content does not match its .${name.split(".").pop()} extension` };
  return { ok: true, mime, kind: meta.kind };
}

export async function sha256Hex(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
