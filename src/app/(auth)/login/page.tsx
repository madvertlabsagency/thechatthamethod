import Link from "next/link";
import { AuthShell } from "@/components/app/auth-shell";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <AuthShell title="Welcome back" subtitle="Assalamualaikum. Apne account mein sign in karein." footer={<>Account nahi hai? <Link className="text-fg hover:underline" href="/signup">Register</Link></>}>
      {sp.error && <p role="alert" className="mb-4 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-sm text-critical">Link invalid ya expire ho chuka hai.</p>}
      <LoginForm next={sp.next ?? "/app"} />
    </AuthShell>
  );
}
