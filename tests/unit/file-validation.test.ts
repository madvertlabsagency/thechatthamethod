import { describe, expect, it } from "vitest";
import { sha256Hex, sniffKind, validateUpload } from "@/lib/knowledge/file-validation";

const enc = (s: string) => new TextEncoder().encode(s);
const MB = 1024 * 1024;

describe("validateUpload", () => {
  it("accepts a real PDF", () => {
    const bytes = enc("%PDF-1.7\n...");
    expect(validateUpload({ name: "Lecture.PDF", type: "application/pdf", size: bytes.length, bytes }, 25 * MB)).toMatchObject({ ok: true, kind: "pdf" });
  });
  it("rejects a renamed executable", () => {
    const bytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03]);
    expect(validateUpload({ name: "notes.pdf", type: "application/pdf", size: 5, bytes }, 25 * MB).ok).toBe(false);
  });
  it("rejects unsupported extensions, empty and oversized files", () => {
    const bytes = enc("hello");
    expect(validateUpload({ name: "x.exe", type: "", size: 5, bytes }, MB).ok).toBe(false);
    expect(validateUpload({ name: "x.txt", type: "", size: 0, bytes }, MB).ok).toBe(false);
    expect(validateUpload({ name: "x.txt", type: "", size: 2 * MB, bytes }, MB).ok).toBe(false);
  });
  it("accepts text and docx containers", () => {
    expect(validateUpload({ name: "a.md", type: "", size: 5, bytes: enc("# Hi") }, MB).ok).toBe(true);
    expect(sniffKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]))).toBe("zip");
  });
  it("hashes deterministically", async () => {
    expect(await sha256Hex(enc("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
