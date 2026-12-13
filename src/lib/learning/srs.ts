/**
 * Spaced repetition (SM-2 variant, 4 grades). Pure and deterministic.
 * grade: 0 = again (forgot), 1 = hard, 2 = good, 3 = easy.
 */
export type SrsState = { ease: number; intervalDays: number; repetitions: number; lapses: number };
export type Grade = 0 | 1 | 2 | 3;

export const NEW_CARD: SrsState = { ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };
const MIN_EASE = 1.3;
const MAX_EASE = 3.5;
const DAY = 86_400_000;

export function schedule(prev: SrsState, grade: Grade, now: Date): SrsState & { dueAt: Date } {
  let { ease, intervalDays, repetitions, lapses } = prev;
  if (grade === 0) {
    lapses += 1;
    repetitions = 0;
    ease = Math.max(MIN_EASE, ease - 0.2);
    // Forgotten cards come back in 10 minutes, the same session.
    return { ease: round2(ease), intervalDays: 0, repetitions, lapses, dueAt: new Date(now.getTime() + 10 * 60_000) };
  }
  ease = Math.min(MAX_EASE, Math.max(MIN_EASE, ease + [0, -0.15, 0, 0.15][grade]));
  if (repetitions === 0) intervalDays = grade === 3 ? 3 : 1;
  else if (repetitions === 1) intervalDays = grade === 1 ? 2 : grade === 3 ? 6 : 4;
  else intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * (grade === 1 ? 1.2 : grade === 3 ? ease * 1.3 : ease)));
  intervalDays = Math.min(intervalDays, 365);
  repetitions += 1;
  return { ease: round2(ease), intervalDays, repetitions, lapses, dueAt: new Date(now.getTime() + intervalDays * DAY) };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
