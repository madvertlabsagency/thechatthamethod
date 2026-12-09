import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth/session";
import { getFlags } from "@/lib/flags";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const [user, flags] = await Promise.all([getSessionUser(), getFlags()]);
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[radial-gradient(60%_50%_at_50%_0%,rgba(99,102,241,0.18),transparent_70%)]" />
      <header className="sticky top-0 z-30 border-b border-cyan/15 bg-[#04102b]/60 shadow-[0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-xl">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <Logo />
          <ul className="hidden items-center gap-6 text-sm text-fg-2 md:flex">
            <li><a className="hover:text-fg" href="#how">How it works</a></li>
            <li><a className="hover:text-fg" href="#principles">Principles</a></li>
            <li><a className="hover:text-fg" href="#intelligence">Intelligence</a></li>
            <li><a className="hover:text-fg" href="#academy">Academy</a></li>
            <li><a className="hover:text-fg" href="#faq">FAQ</a></li>
          </ul>
          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/app" className={buttonVariants({ size: "sm" })}>Open app</Link>
            ) : (
              <>
                <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Log in</Link>
                <Link href={flags.publicSignup ? "/signup" : "/waitlist"} className={buttonVariants({ size: "sm" })}>{flags.publicSignup ? "Get started" : "Request access"}</Link>
              </>
            )}
          </div>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="mt-24 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-fg-2 md:flex-row md:items-center md:justify-between md:px-6">
          <div className="space-y-2">
            <Logo />
            <p className="text-xs text-fg-3">Private prototype. Not affiliated with any platform shown. AI responses can be wrong; verify important decisions.</p>
          </div>
          <ul className="flex flex-wrap gap-5">
            <li><Link className="hover:text-fg" href="/privacy">Privacy</Link></li>
            <li><Link className="hover:text-fg" href="/terms">Terms</Link></li>
            <li><Link className="hover:text-fg" href="/ai-disclosure">AI disclosure</Link></li>
            <li><Link className="hover:text-fg" href="/waitlist">Waitlist</Link></li>
          </ul>
        </div>
      </footer>
    </div>
  );
}
