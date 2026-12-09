import Link from "next/link";
import { AuthShell } from "@/components/app/auth-shell";
import { Button } from "@/components/ui/button";
import { getFlags } from "@/lib/flags";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Register" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ invite?: string; email?: string }> }) {
  const { invite, email } = await searchParams;
  const flags = await getFlags();
  if (!flags.publicSignup && !invite) {
    return (
      <AuthShell title="Private beta" subtitle="The Chhatta Method abhi invite-only private beta mein hai.">
        <div className="space-y-4 text-sm text-fg-2">
          <p>Agar aap ke paas invitation link hai to usi link se register karein. Warna waitlist join karein; jagah khulne par aap ko invite bheja jayega.</p>
          <Button asChild className="w-full"><Link href="/waitlist">Join the waitlist</Link></Button>
          <p className="text-center">Pehle se account hai? <Link className="text-fg hover:underline" href="/login">Sign in</Link></p>
        </div>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Create your account" subtitle="Apna workspace banayein aur mentor se baat shuru karein." footer={<>Pehle se account hai? <Link className="text-fg hover:underline" href="/login">Sign in</Link></>}>
      <SignupForm invite={invite} email={email} />
    </AuthShell>
  );
}
