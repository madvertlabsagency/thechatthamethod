"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { FileText, Loader2, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Badge, Surface } from "@/components/ui/primitives";
import { SOURCE_TYPES } from "@/lib/knowledge/upload-meta";
import { cn } from "@/lib/utils";

type Result = { name: string; status: "queued" | "duplicate" | "rejected"; sourceId?: string; error?: string };

export function UploadForm({ maxMb }: { maxMb: number }) {
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => {
    if (!list) return;
    setFiles((f) => [...f, ...Array.from(list)].slice(0, 20));
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResults(null);
    const fd = new FormData(e.currentTarget);
    fd.delete("files");
    files.forEach((f) => fd.append("files", f));
    try {
      const res = await fetch("/api/admin/knowledge/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      setResults(json.results);
      setFiles([]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Surface className="p-6">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
          className={cn("flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors", drag ? "border-indigo/60 bg-indigo/[0.06]" : "border-line-strong")}
        >
          <UploadCloud className="size-7 text-fg-3" aria-hidden />
          <p className="mt-3 text-sm">Drag & drop files, or <button type="button" onClick={() => inputRef.current?.click()} className="text-indigo-soft underline-offset-4 hover:underline">browse</button></p>
          <p className="mt-1 text-xs text-fg-3">PDF, DOCX, TXT, Markdown · up to {maxMb} MB each · bulk upload up to 20 files</p>
          <input ref={inputRef} type="file" multiple accept=".pdf,.docx,.txt,.md,.markdown" className="sr-only" onChange={(e) => add(e.target.files)} aria-label="Choose files" />
        </div>
        {files.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {files.map((f, i) => (
              <li key={i} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
                <FileText className="size-4 text-fg-3" aria-hidden />
                <span className="flex-1 truncate">{f.name}</span>
                <span className="text-xs text-fg-3">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
                <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="text-fg-3 hover:text-fg"><X className="size-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5">
          <Field label="Or paste text / transcript" htmlFor="pasted_text" hint="Useful for notes, transcriptions of handwritten pages, or Q&A">
            <Textarea id="pasted_text" name="pasted_text" className="min-h-32" dir="auto" />
          </Field>
        </div>
      </Surface>

      <Surface className="grid gap-4 p-6 md:grid-cols-2">
        <Field label="Title" htmlFor="title"><Input id="title" name="title" required placeholder="e.g. Advanced Meta Scaling — Lecture 7" /></Field>
        <Field label="Source type" htmlFor="source_type">
          <Select id="source_type" name="source_type" defaultValue="pdf">{SOURCE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Field label="Source date" htmlFor="source_date"><Input id="source_date" name="source_date" type="date" /></Field>
        <Field label="Lecture number" htmlFor="lecture_number"><Input id="lecture_number" name="lecture_number" /></Field>
        <Field label="Ownership" htmlFor="ownership" hint="Who owns this material?"><Input id="ownership" name="ownership" placeholder="e.g. Hassan Chhatta / course provider" /></Field>
        <Field label="Rights status" htmlFor="rights_status" hint="Sources cannot be published until rights are recorded">
          <Select id="rights_status" name="rights_status" defaultValue="unknown">
            <option value="unknown">Unknown</option>
            <option value="owned">Owned by us</option>
            <option value="licensed">Licensed</option>
            <option value="permission_recorded">Permission recorded</option>
          </Select>
        </Field>
        <Field label="Visibility" htmlFor="visibility" hint="Paid course material should stay internal or restricted">
          <Select id="visibility" name="visibility" defaultValue="internal">
            <option value="internal">Internal (staff only)</option>
            <option value="restricted">Restricted (granted users)</option>
            <option value="members">Members</option>
            <option value="public">Public</option>
          </Select>
        </Field>
        <Field label="Permissions note" htmlFor="permissions_note"><Input id="permissions_note" name="permissions_note" /></Field>
        <Field label="Description" htmlFor="description" className="md:col-span-2"><Textarea id="description" name="description" /></Field>
      </Surface>

      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      {results && (
        <Surface className="p-5">
          <p className="mb-3 text-sm font-medium">Upload results</p>
          <ul className="space-y-2 text-sm">
            {results.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <Badge tone={r.status === "queued" ? "success" : r.status === "duplicate" ? "warning" : "critical"}>{r.status}</Badge>
                <span>{r.name}</span>
                {r.error && <span className="text-fg-3">— {r.error}</span>}
                {r.sourceId && <Link className="ml-auto text-indigo-soft hover:underline" href={`/admin/knowledge/sources/${r.sourceId}`}>Open source</Link>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-fg-3">Extraction runs in the background. Track progress in the Processing Queue.</p>
        </Surface>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />}{busy ? "Uploading…" : "Upload & process"}</Button>
      </div>
    </form>
  );
}
