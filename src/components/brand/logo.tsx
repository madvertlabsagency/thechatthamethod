import { useId } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  const id = `lg-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#2f6bff" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#071330" stroke="rgba(125,211,252,0.45)" />
      <path d="M21.5 11.2A7 7 0 1 0 21.5 20.8" fill="none" stroke={`url(#${id})`} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="21.6" cy="16" r="1.7" fill="#22D3EE" />
    </svg>
  );
}

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-md" aria-label="The Chhatta Method home">
      <LogoMark />
      {!compact && (
        <span className="font-display text-[15px] font-bold tracking-tight">
          The Chhatta <span className="text-[#93c5fd]">Method</span>
        </span>
      )}
    </Link>
  );
}
