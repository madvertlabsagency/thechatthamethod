"use client";
import { MotionConfig } from "motion/react";

/** Respects the OS reduced-motion setting and the in-app preference (data-reduced-motion). */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
