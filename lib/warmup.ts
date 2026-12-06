import { BAR_KG } from "./plates";
import type { Category, WorkoutSet } from "./types";

export interface WarmupRung {
  kg: number;
  reps: number;
  label: string;
}

/** Loading step used to round warm-up weights for each kind of kit. */
export function warmupStep(category: Category | string | undefined): number {
  if (category === "Dumbbell" || category === "Kettlebell") return 2;
  if (category === "Cable") return 1.25;
  return 2.5;
}

function roundDown(kg: number, step: number): number {
  return Math.floor(kg / step + 1e-9) * step;
}

/**
 * Bar, then about 50%, 70% and 90% of the first working weight.
 * The bar rung is for barbell lifts only. Rungs that are not lighter than the
 * working weight, or not heavier than the rung before, are dropped.
 */
export function warmupLadder(workKg: number, category: Category | string | undefined): WarmupRung[] {
  if (!(workKg > 0)) return [];
  const step = warmupStep(category);
  const barbell = category === "Barbell";
  const rungs: WarmupRung[] = [];
  if (barbell && workKg > BAR_KG) rungs.push({ kg: BAR_KG, reps: 10, label: "Bar" });
  for (const [pct, reps] of [
    [0.5, 8],
    [0.7, 5],
    [0.9, 2],
  ] as const) {
    let kg = roundDown(workKg * pct, step);
    if (barbell) kg = Math.max(kg, BAR_KG);
    const prev = rungs[rungs.length - 1]?.kg ?? 0;
    if (kg <= 0 || kg >= workKg || kg <= prev) continue;
    rungs.push({ kg: Math.round(kg * 100) / 100, reps, label: `${Math.round(pct * 100)}%` });
  }
  return rungs;
}

/** First working (non-warm-up) set weight, or 0. */
export function firstWorkingKg(sets: readonly WorkoutSet[]): number {
  const first = sets.find((set) => set.setType !== "warmup");
  return first?.kg ?? 0;
}

/**
 * Puts the ladder in front of the first working set as warm-up sets. Unticked
 * warm-ups already there are replaced; ticked ones are kept.
 */
export function withWarmupLadder(
  sets: readonly WorkoutSet[],
  category: Category | string | undefined,
  newId: () => string,
): WorkoutSet[] {
  const kept = sets.filter((set) => set.setType !== "warmup" || set.completed);
  const ladder = warmupLadder(firstWorkingKg(kept), category).map<WorkoutSet>((rung) => ({
    id: newId(),
    kg: rung.kg,
    reps: rung.reps,
    completed: false,
    setType: "warmup",
  }));
  const at = kept.findIndex((set) => set.setType !== "warmup");
  if (at < 0) return [...kept, ...ladder];
  return [...kept.slice(0, at), ...ladder, ...kept.slice(at)];
}
