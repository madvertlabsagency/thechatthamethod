import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="atmosphere grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <p className="font-mono text-sm text-fg-3">404</p>
        <h1 className="mt-2 text-xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-fg-2">Yeh page maujood nahi ya aap ko is ki access nahi.</p>
        <Button asChild variant="secondary" className="mt-6"><Link href="/">Go home</Link></Button>
      </div>
    </div>
  );
}
