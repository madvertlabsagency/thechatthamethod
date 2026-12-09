"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronsLeft, ChevronsRight, Menu, Shield, X, LogOut, Eye, EyeOff } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { navGroups } from "./nav-config";

export function Sidebar({ assistantName, userName, email, isStaff }: { assistantName: string; userName: string; email: string; isStaff: boolean }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showUpcoming, setShowUpcoming] = useState(true);

  useEffect(() => {
    setCollapsed(localStorage.getItem("tcm.sidebar.collapsed") === "1");
    setShowUpcoming(localStorage.getItem("tcm.sidebar.upcoming") !== "0");
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("tcm.sidebar.collapsed", c ? "0" : "1");
      return !c;
    });
  };
  const toggleUpcoming = () => {
    setShowUpcoming((s) => {
      localStorage.setItem("tcm.sidebar.upcoming", s ? "0" : "1");
      return !s;
    });
  };

  const groups = navGroups(assistantName);
  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));

  const nav = (compact: boolean) => (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-2.5 pb-4">
      {groups.map((g) => {
        const items = g.items.filter((it) => it.available || showUpcoming);
        if (!items.length) return null;
        return (
          <div key={g.label} className="mt-5 first:mt-2">
            {!compact && <p className="mb-1.5 px-2.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-fg-3">{g.label}</p>}
            <ul className="space-y-0.5">
              {items.map((it) => {
                const Icon = it.icon;
                const active = it.available && isActive(it.href);
                const content = (
                  <>
                    <Icon className={cn("size-4 shrink-0", active ? "text-cyan" : "text-fg-3 group-hover:text-fg-2")} aria-hidden />
                    {!compact && <span className="truncate">{it.label}</span>}
                    {!compact && !it.available && <span className="ml-auto rounded border border-line px-1 text-[10px] text-fg-3">P{it.phase}</span>}
                  </>
                );
                return (
                  <li key={it.key}>
                    {it.available ? (
                      <Link
                        href={it.href}
                        aria-current={active ? "page" : undefined}
                        title={compact ? it.label : undefined}
                        className={cn(
                          "group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors",
                          active ? "bg-[linear-gradient(90deg,rgba(34,211,238,0.18),rgba(47,107,255,0.08))] text-fg shadow-[inset_0_0_0_1px_rgba(125,211,252,0.25)]" : "text-fg-2 hover:bg-white/[0.05] hover:text-fg",
                        )}
                      >
                        {active && <motion.span layoutId="nav-active" className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-cyan shadow-[0_0_10px_rgba(34,211,238,0.9)]" />}
                        {content}
                      </Link>
                    ) : (
                      <span
                        aria-disabled="true"
                        title={`${it.label} — arrives in Phase ${it.phase}`}
                        className="flex h-8 cursor-default items-center gap-2.5 rounded-md px-2.5 text-[13px] text-fg-3/80"
                      >
                        {content}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  const footer = (compact: boolean) => (
    <div className="border-t border-line p-2.5">
      {isStaff && (
        <Link href="/admin" className="mb-1 flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-fg-2 hover:bg-white/[0.03] hover:text-fg" title="Admin portal">
          <Shield className="size-4 text-fg-3" aria-hidden />
          {!compact && "Admin portal"}
        </Link>
      )}
      {!compact && (
        <button onClick={toggleUpcoming} className="mb-1 flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] text-fg-3 hover:bg-white/[0.03] hover:text-fg-2">
          {showUpcoming ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          {showUpcoming ? "Hide upcoming modules" : "Show upcoming modules"}
        </button>
      )}
      <div className={cn("flex items-center gap-2.5 rounded-md px-2 py-2", compact && "justify-center")}>
        <div className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo to-violet text-xs font-semibold" aria-hidden>
          {userName.slice(0, 1).toUpperCase()}
        </div>
        {!compact && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{userName}</p>
            <p className="truncate text-[11px] text-fg-3">{email}</p>
          </div>
        )}
        {!compact && (
          <form action="/auth/signout" method="post">
            <button type="submit" className="grid size-7 place-items-center rounded-md text-fg-3 hover:bg-white/[0.05] hover:text-fg" aria-label="Sign out" title="Sign out">
              <LogOut className="size-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-cyan/15 bg-[#04102b]/85 px-4 backdrop-blur md:hidden">
        <Link href="/app" className="flex items-center gap-2" aria-label="Command Center">
          <LogoMark className="size-6" />
          <span className="text-sm font-semibold">The Chhatta Method</span>
        </Link>
        <button onClick={() => setMobileOpen(true)} className="grid size-9 place-items-center rounded-md hover:bg-white/[0.05]" aria-label="Open navigation" aria-expanded={mobileOpen}>
          <Menu className="size-5" />
        </button>
      </div>
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-cyan/15 bg-[#04102b] md:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
            >
              <div className="flex h-14 items-center justify-between px-4">
                <LogoMark className="size-6" />
                <button onClick={() => setMobileOpen(false)} className="grid size-9 place-items-center rounded-md hover:bg-white/[0.05]" aria-label="Close navigation">
                  <X className="size-5" />
                </button>
              </div>
              {nav(false)}
              {footer(false)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Desktop */}
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-cyan/15 bg-[#04102b]/55 backdrop-blur-xl transition-[width] duration-200 md:flex", collapsed ? "w-[60px]" : "w-64")}>
        <div className={cn("flex h-14 items-center", collapsed ? "justify-center" : "justify-between px-4")}>
          <Link href="/app" className="flex items-center gap-2.5 rounded-md" aria-label="Command Center">
            <LogoMark className="size-6" />
            {!collapsed && <span className="text-[14px] font-semibold tracking-tight">The Chhatta Method</span>}
          </Link>
          {!collapsed && (
            <button onClick={toggle} className="grid size-7 place-items-center rounded-md text-fg-3 hover:bg-white/[0.05] hover:text-fg" aria-label="Collapse sidebar">
              <ChevronsLeft className="size-4" />
            </button>
          )}
        </div>
        {collapsed && (
          <button onClick={toggle} className="mx-auto mb-1 grid size-7 place-items-center rounded-md text-fg-3 hover:bg-white/[0.05] hover:text-fg" aria-label="Expand sidebar">
            <ChevronsRight className="size-4" />
          </button>
        )}
        {nav(collapsed)}
        {footer(collapsed)}
      </aside>
    </>
  );
}
