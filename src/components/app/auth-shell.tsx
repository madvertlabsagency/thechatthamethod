import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="atmosphere flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <Link href="/" className="text-sm text-fg-2 hover:text-fg">Back to site</Link>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-fg-2">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-fg-2">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

export function FormMessage({ state }: { state?: { error?: string; ok?: string } }) {
  if (!state) return null;
  if (state.error) return <p role="alert" className="rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-sm text-critical">{state.error}</p>;
  if (state.ok) return <p role="status" className="rounded-lg border border-success/25 bg-success/[0.07] px-3 py-2 text-sm text-success">{state.ok}</p>;
  return null;
}
