import { relatedExerciseIds } from "./history";
import { isWarmup, setTypeOf } from "./logic";
import type { Category, Exercise, Workout, WorkoutSet } from "./types";

export const COMPOUND_STEP_KG = 2.5;
export const ISOLATION_STEP_KG = 1.25;

/** Top of a rep target: "8-10" → 10, "10" → 10, "13–15 reps" → 15. */
export function topOfRange(target: string | number | undefined | null): number {
  if (typeof target === "number") return target > 0 ? Math.round(target) : 0;
  if (!target) return 0;
  const numbers = String(target).match(/\d+/g)?.map(Number) ?? [];
  return numbers.length ? Math.max(...numbers) : 0;
}

const COMPOUND = /(bench|press|squat|leg press|hip thrust|\brow\b|pulldown|pull ?down|pull-?up|chin-?up|deadlift|lunge|split squat|hack)/i;
const ISOLATION_HINT = /(fly|raise|curl|extension|pushdown|pull-?through|crunch|adductor|abductor|kickback|face pull|pec deck|shrug)/i;

/**
 * +2.5 kg for compounds (barbell, Smith, machine presses, squat, leg press,
 * hip thrust, rows, pulldown). +1.25 kg for isolation and cable lifts.
 * Rows and pulldowns on a cable still count as compounds.
 */
export function overloadStep(name: string, category: Category): number {
  if (ISOLATION_HINT.test(name) && !/leg press|chest press|shoulder press/i.test(name)) return ISOLATION_STEP_KG;
  if (COMPOUND.test(name)) return COMPOUND_STEP_KG;
  if (category === "Barbell" || category === "Smith") return COMPOUND_STEP_KG;
  return ISOLATION_STEP_KG;
}

/** Warm-ups and drop sets are not working sets for this rule. */
export function workingSetsForOverload<T extends Pick<WorkoutSet, "setType" | "toFailure">>(sets: T[]): T[] {
  return sets.filter((set) => !isWarmup(set) && setTypeOf(set) !== "drop");
}

export interface OverloadSuggestion {
  fromKg: number;
  toKg: number;
  stepKg: number;
  reps: number;
}

/**
 * Suggest the next weight only if every working set last session hit the top
 * of the rep range at one weight. Never changes a template.
 */
export function suggestOverload(input: {
  lastSets: Pick<WorkoutSet, "kg" | "reps" | "completed" | "setType" | "toFailure">[] | null;
  repsTarget: string | number | undefined | null;
  name: string;
  category: Category;
}): OverloadSuggestion | null {
  const top = topOfRange(input.repsTarget);
  if (!input.lastSets || top <= 0) return null;
  const working = workingSetsForOverload(input.lastSets.filter((set) => set.completed));
  if (working.length === 0) return null;
  const kg = working[0]!.kg;
  if (!(kg > 0)) return null;
  if (!working.every((set) => set.kg === kg && set.reps >= top)) return null;
  const stepKg = overloadStep(input.name, input.category);
  return { fromKg: kg, toKg: Math.round((kg + stepKg) * 100) / 100, stepKg, reps: top };
}

/** Last finished session's sets (with set types) for any of these exercise ids. */
export function lastSessionSets(
  exerciseId: string,
  relatedIds: readonly string[],
  before: number,
  workouts: readonly Workout[],
): WorkoutSet[] | null {
  const ids = new Set(relatedIds.length ? relatedIds : [exerciseId]);
  const done = (sets: WorkoutSet[]) => sets.some((set) => set.completed && set.reps > 0);
  const last = workouts
    .filter((w) => w.finishedAt != null && w.startedAt < before && w.exercises.some((e) => ids.has(e.exerciseId) && done(e.sets)))
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  if (!last) return null;
  const entry =
    last.exercises.find((e) => e.exerciseId === exerciseId && done(e.sets)) ??
    last.exercises.find((e) => ids.has(e.exerciseId) && done(e.sets));
  return entry ? entry.sets : null;
}

/** Sets the accepted weight on every working set that is not ticked yet. */
export function applyOverload<T extends Pick<WorkoutSet, "kg" | "completed" | "setType" | "toFailure">>(sets: T[], toKg: number): T[] {
  return sets.map((set) => (set.completed || isWarmup(set) || setTypeOf(set) === "drop" ? set : { ...set, kg: toKg }));
}

/** Suggestion for one exercise, reading his last session under this name or an alias. */
export function overloadFor(input: {
  exerciseId: string;
  repsTarget: string | number | undefined | null;
  exercises: readonly Exercise[];
  workouts: readonly Workout[];
  before: number;
}): OverloadSuggestion | null {
  const exercise = input.exercises.find((item) => item.id === input.exerciseId);
  if (!exercise) return null;
  const sets = lastSessionSets(input.exerciseId, relatedExerciseIds(input.exerciseId, input.exercises), input.before, input.workouts);
  return suggestOverload({ lastSets: sets, repsTarget: input.repsTarget, name: exercise.name, category: exercise.category });
}
