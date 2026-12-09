import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { MotionProvider } from "@/components/brand/motion-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "The Chhatta Method", template: "%s · The Chhatta Method" },
  description: "Don't just learn eCommerce. Learn how to think eCommerce. An eCommerce intelligence and mentorship platform.",
  robots: { index: false, follow: false }, // private prototype until launch approvals are recorded
};

export const viewport: Viewport = { themeColor: "#080B14", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} dark`}>
      <body className="min-h-dvh bg-bg text-fg antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
          Skip to content
        </a>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
