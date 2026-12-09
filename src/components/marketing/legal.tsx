import { Notice } from "@/components/ui/primitives";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 md:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-fg-3">Last updated {updated}</p>
      <Notice tone="warning" className="my-6" title="Draft for the private beta">This text describes how the prototype actually works. It must be reviewed by a qualified lawyer before public launch.</Notice>
      <div className="prose-mentor space-y-4 text-[15px] leading-relaxed text-fg-2 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-fg [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </article>
  );
}
