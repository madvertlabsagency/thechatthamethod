import Link from "next/link";
import { PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { CHECKLISTS, TOOLS } from "@/lib/business/tools";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Business Simulators" };

export default async function Simulators() {
  await requireUser("/app/simulators");
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Business" title="Business Simulators" description="Fixed formulas with the working shown. No AI and no cost; results are only as good as the numbers you enter." />
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((t) => (
          <Link key={t.key} href={`/app/simulators/${t.key}`} className="glass rounded-2xl p-4 transition-colors hover:border-cyan-300/50">
            <p className="font-medium">{t.title}</p>
            <p className="mt-1 text-sm text-fg-2">{t.description}</p>
          </Link>
        ))}
      </div>
      <SectionTitle>Checklists</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-3">
        {Object.entries(CHECKLISTS).map(([k, c]) => (
          <Surface key={k} className="p-5">
            <p className="font-medium">{c.title}</p>
            <p className="mb-3 text-xs text-fg-3">{c.description}</p>
            <ul className="space-y-2 text-sm">{c.items.map((i) => <li key={i}><label className="flex gap-2"><input type="checkbox" className="mt-1 accent-cyan-400" />{i}</label></li>)}</ul>
          </Surface>
        ))}
      </div>
    </div>
  );
}
