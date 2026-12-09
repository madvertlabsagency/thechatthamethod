"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center px-6">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold">Kuch ghalat ho gaya</h1>
        <p className="mt-2 text-sm text-fg-2">Error reference: <span className="font-mono">{error.digest ?? "n/a"}</span></p>
        <Button onClick={reset} variant="secondary" className="mt-6">Try again</Button>
      </div>
    </div>
  );
}
