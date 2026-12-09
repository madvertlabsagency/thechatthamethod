"use client";
import { useActionState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { VAULT, type VaultKind } from "@/lib/vault/config";
import { createVaultItem, linkSource, updateVaultItem, type VState } from "./actions";

export function VaultForm({ kind, id, values }: { kind: VaultKind; id?: string; values?: Record<string, string | boolean> }) {
  const [state, action] = useActionState(id ? updateVaultItem.bind(null, kind, id) : createVaultItem.bind(null, kind), undefined as VState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      {VAULT[kind].fields.map((f) => {
        const v = values?.[f.name];
        const wide = f.type === "textarea" || f.type === "lines" || f.type === "metrics" || f.type === "checkbox";
        if (f.type === "checkbox") return (
          <label key={f.name} className="flex items-start gap-2 text-sm md:col-span-2">
            <input type="checkbox" name={f.name} defaultChecked={Boolean(v)} className="mt-1 accent-indigo" />
            <span>{f.label}{f.hint && <span className="block text-xs text-fg-3">{f.hint}</span>}</span>
          </label>
        );
        return (
          <Field key={f.name} label={f.label} htmlFor={`f-${f.name}`} hint={f.hint} className={wide ? "md:col-span-2" : undefined}>
            {f.type === "select" ? (
              <Select id={`f-${f.name}`} name={f.name} defaultValue={String(v ?? f.options?.[0] ?? "")}>{f.options!.map((o) => <option key={o} value={o}>{o}</option>)}</Select>
            ) : f.type === "text" || f.type === "codes" ? (
              <Input id={`f-${f.name}`} name={f.name} required={f.required} dir="auto" defaultValue={String(v ?? "")} />
            ) : (
              <Textarea id={`f-${f.name}`} name={f.name} required={f.required} dir="auto" className={f.type === "textarea" ? "min-h-24" : "min-h-20 font-mono text-xs"} defaultValue={String(v ?? "")} />
            )}
          </Field>
        );
      })}
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">{id ? "Save" : `Create ${VAULT[kind].label.toLowerCase()}`}</SubmitButton></div>
    </form>
  );
}

export function LinkSourceForm({ kind, id, sources }: { kind: VaultKind; id: string; sources: { id: string; title: string }[] }) {
  const [state, action] = useActionState(linkSource.bind(null, kind, id), undefined as VState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="Source" htmlFor="source_id"><Select id="source_id" name="source_id" className="max-w-xs">{sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</Select></Field>
      {kind === "case_study" && <Field label="Reference (timestamp/page)" htmlFor="reference"><Input id="reference" name="reference" /></Field>}
      <SubmitButton size="sm" variant="secondary">Link source</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
