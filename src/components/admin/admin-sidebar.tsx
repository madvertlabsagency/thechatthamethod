"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X, ArrowLeft } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

type Item = { label: string; href: string; available: boolean; phase?: number };
const GROUPS: { label: string; items: Item[] }[] = [
  { label: "Overview", items: [
    { label: "Admin Dashboard", href: "/admin", available: true },
    { label: "Platform Activity", href: "/admin/audit", available: true },
    { label: "System Health", href: "/admin/health", available: true },
  ] },
  { label: "Knowledge", items: [
    { label: "Knowledge Upload", href: "/admin/knowledge/upload", available: true },
    { label: "Source Library", href: "/admin/knowledge/sources", available: true },
    { label: "Processing Queue", href: "/admin/knowledge/queue", available: true },
    { label: "Principles", href: "/admin/principles", available: true },
    { label: "Review Queue", href: "/admin/review", available: true },
    { label: "Knowledge Conflicts", href: "/admin/review#conflicts", available: true },
    { label: "Extracted Concepts", href: "#", available: false, phase: 2 },
    { label: "Case Studies", href: "/admin/vault/case-studies", available: true },
    { label: "Frameworks", href: "/admin/vault/frameworks", available: true },
    { label: "Q&A Library", href: "#", available: false, phase: 2 },
    { label: "Experience Vault", href: "/admin/vault/experiences", available: true },
    { label: "Story Engine", href: "/admin/vault/examples", available: true },
    { label: "Relationship Vault", href: "#", available: false, phase: 2 },
  ] },
  { label: "Academy", items: [
    { label: "Course Manager", href: "/admin/academy", available: true },
    { label: "Quiz Builder", href: "/admin/academy", available: true },
  ] },
  { label: "Mentor settings", items: [
    { label: "Mentor Profile & Consent", href: "/admin/mentor/consent", available: true },
    { label: "Approved Assets", href: "/admin/mentor/assets", available: true },
    { label: "Response Rules", href: "/admin/mentor/rules", available: true },
    { label: "Voice Configuration", href: "#", available: false, phase: 4 },
    { label: "AI Evaluation", href: "#", available: false, phase: 3 },
  ] },
  { label: "Platform", items: [
    { label: "Users & Roles", href: "/admin/users", available: true },
    { label: "AI Usage & Cost Controls", href: "/admin/usage", available: true },
    { label: "Audit Logs", href: "/admin/audit", available: true },
    { label: "System Settings", href: "/admin/settings", available: true },
    { label: "Integration Management", href: "#", available: false, phase: 4 },
  ] },
];

export function AdminSidebar({ roles }: { roles: string[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 pb-6">
      {GROUPS.map((g) => (
        <div key={g.label} className="mt-5">
          <p className="mb-1.5 px-2 text-[10.5px] font-medium uppercase tracking-[0.16em] text-fg-3">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const active = it.available && (it.href === "/admin" ? pathname === "/admin" : pathname.startsWith(it.href.split("#")[0]) && it.href !== "#");
              return (
                <li key={it.label}>
                  {it.available ? (
                    <Link href={it.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                      className={cn("flex h-8 items-center rounded-md px-2 text-[13px]", active ? "bg-white/[0.06] text-fg" : "text-fg-2 hover:bg-white/[0.03] hover:text-fg")}>
                      {it.label}
                    </Link>
                  ) : (
                    <span aria-disabled className="flex h-8 items-center justify-between rounded-md px-2 text-[13px] text-fg-3/80">
                      {it.label}<span className="rounded border border-line px-1 text-[10px]">P{it.phase}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
  const header = (
    <div className="px-4 pb-2 pt-4">
      <div className="flex items-center gap-2.5">
        <LogoMark className="size-6" />
        <div>
          <p className="text-[13px] font-semibold leading-tight">Admin Portal</p>
          <p className="text-[11px] leading-tight text-fg-3">{roles.map((r) => r.replace(/_/g, " ")).join(", ")}</p>
        </div>
      </div>
      <Link href="/app" className="mt-4 flex items-center gap-1.5 text-xs text-fg-2 hover:text-fg"><ArrowLeft className="size-3.5" /> Back to app</Link>
    </div>
  );
  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/85 px-4 backdrop-blur md:hidden">
        <span className="text-sm font-semibold">Admin Portal</span>
        <button onClick={() => setOpen(true)} aria-label="Open admin navigation" className="grid size-9 place-items-center rounded-md hover:bg-white/[0.05]"><Menu className="size-5" /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="relative flex w-72 flex-col border-r border-line bg-bg-2">
            <button onClick={() => setOpen(false)} aria-label="Close" className="absolute right-3 top-3 grid size-8 place-items-center rounded-md hover:bg-white/[0.05]"><X className="size-4" /></button>
            {header}{nav}
          </aside>
        </div>
      )}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-[#0b0f1b] md:flex">{header}{nav}</aside>
    </>
  );
}
