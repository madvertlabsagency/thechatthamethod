import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <div className="atmosphere grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-xl border border-line bg-surface"><ShieldX className="size-5 text-fg-2" /></div>
        <h1 className="mt-5 text-xl font-semibold">Access restricted</h1>
        <p className="mt-2 text-sm text-fg-2">Is section ke liye aap ke account par zaroori role nahi hai.</p>
        <Button asChild variant="secondary" className="mt-6"><Link href="/app">Back to app</Link></Button>
      </div>
    </div>
  );
}
