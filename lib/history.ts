import { formatKg, formatSet } from "./format";
import type { Exercise, Workout, WorkoutSet } from "./types";

export type PerUnit = "side" | "hand" | "arm";

/**
 * Names that are the same lift, including older library names and Coach's
 * shorter template names. History under any name in a group counts for every
 * name in that group. Compared after normalising case and punctuation.
 */
export const HISTORY_ALIAS_GROUPS: readonly (readonly string[])[] = [
  ["Incline DB press (neutral)", "Incline Bench Press (Dumbbell)", "Incline Dumbbell Press", "Incline DB Press"],
  ["Neutral-grip DB bench press", "Bench Press (Dumbbell)", "DB bench", "Dumbbell Bench Press"],
  ["Lateral Raise (Cable)", "Cable Lateral Raise", "Cable lateral raise"],
  ["Lateral Raise (Dumbbell)", "DB Lateral Raise", "DB lateral raise"],
  ["Lat Pulldown (Cable)", "Lat Pulldown", "Lat Pull Down"],
  ["Seated Row (Cable)", "Seated Cable Row", "Cable Row", "Seated Row"],
  ["Face Pull (Cable)", "Face Pull", "Cable Face Pull"],
  ["Leg Press (Machine)", "Leg Press"],
  ["Leg Extension (Machine)", "Leg Extension"],
  ["Hip Adductor (Machine)", "Hip Adductor"],
  ["Bicep Curl (Barbell)", "EZ Bar Curl", "Barbell Curl", "EZ Curl"],
  ["Pec Deck (Machine)", "Pec Deck"],
  ["Shoulder Press (Dumbbell)", "DB Shoulder Press"],
  ["Hammer Curl (Dumbbell)", "DB Hammer Curl"],
  ["Overhead Triceps Extension (Dumbbell)", "DB Overhead Triceps Extension"],
  ["Single Arm Row (Dumbbell)", "Single-Arm DB Row", "Single Arm DB Row"],
  ["Romanian Deadlift (Barbell)", "Romanian Deadlift", "RDL"],
  ["Reverse pec deck", "Reverse Fly (Pec Deck)", "Reverse Pec Deck"],
  ["Calf Press (Leg Press)", "Calf Raise (Leg Press)"],
  ["Captain's Chair Leg Raise", "Hanging Leg Raise"],
  [
    "Triceps Pushdown (Cable)",
    "Triceps Extension (Cable)",
    "Triceps Pushdown",
    "Triceps Extension",
    "Tricep Pushdown",
    "Cable Triceps Extension",
  ],
  ["Bench Press (Barbell)", "Bench Press", "Barbell Bench Press", "Flat Bench Press"],
  ["Bench Press (Smith)", "Smith bench press", "Smith Bench Press"],
  ["Squat (Barbell)", "Squat", "Barbell Squat", "Back Squat"],
  ["Hip Thrust (Barbell)", "Hip Thrust", "Barbell Hip Thrust"],
  ["Seated Leg Curl", "Seated Leg Curl (Machine)"],
  ["Cable Crunch", "Cable Crunch (Cable)"],
  ["Iso-Lateral Incline Press", "Iso Lateral Incline Press", "Isolateral Incline Press"],
  ["Incline Smith Press", "Smith Incline Press", "Smith incline press"],
  ["Shoulder Press (Machine)", "plate-loaded shoulder press", "Plate-loaded shoulder press"],
  ["Chest Press (Machine)", "Machine chest press", "Chest Press Machine"],
  ["Incline Bench Press (Barbell)", "Incline barbell bench", "Incline Barbell Bench"],
];

export interface CoachBaseline {
  names: readonly string[];
  kg: number;
  per?: PerUnit;
}

/**
 * Coach's current working weights. Used as the fallback "previous" only when
 * he has no real log for the lift or an alias. Edit this table when Coach
 * sends new numbers. Do not invent workout history from these.
 */
export const COACH_BASELINES: readonly CoachBaseline[] = [
  { names: ["Bench Press (Barbell)", "Bench Press", "Barbell Bench Press", "Flat Bench Press"], kg: 65 },
  { names: ["Iso-Lateral Incline Press", "Iso Lateral Incline Press", "Isolateral Incline Press"], kg: 20, per: "side" },
  {
    names: ["Incline DB press (neutral)", "Incline Bench Press (Dumbbell)", "Incline Dumbbell Press", "Incline DB Press"],
    kg: 24,
    per: "hand",
  },
  {
    names: ["Neutral-grip DB bench press", "Bench Press (Dumbbell)", "DB bench", "Dumbbell Bench Press"],
    kg: 24,
    per: "hand",
  },
  { names: ["Lat Pulldown (Cable)", "Lat Pulldown", "Lat Pull Down"], kg: 54 },
  { names: ["Seated Row (Cable)", "Seated Cable Row", "Cable Row", "Seated Row"], kg: 50 },
  { names: ["Lateral Raise (Cable)", "Cable Lateral Raise", "Cable lateral raise"], kg: 6.25 },
  { names: ["Face Pull (Cable)", "Face Pull"], kg: 13.75 },
  {
    names: [
      "Triceps Extension (Cable)",
      "Triceps Pushdown (Cable)",
      "Triceps Pushdown",
      "Triceps Extension",
      "Tricep Pushdown",
    ],
    kg: 23.75,
  },
  { names: ["Bicep Curl (Barbell)", "EZ Bar Curl", "Barbell Curl", "EZ Curl"], kg: 30 },
  { names: ["Shoulder Press (Machine)", "plate-loaded shoulder press", "Plate-loaded shoulder press"], kg: 30 },
  { names: ["Pec Deck (Machine)", "Pec Deck"], kg: 57.5 },
  { names: ["Squat (Barbell)", "Squat", "Barbell Squat", "Back Squat"], kg: 90 },
  { names: ["Hip Thrust (Barbell)", "Hip Thrust", "Barbell Hip Thrust"], kg: 65 },
  { names: ["Leg Press (Machine)", "Leg Press"], kg: 105 },
  { names: ["Seated Leg Curl", "Seated Leg Curl (Machine)"], kg: 60 },
  { names: ["Leg Extension (Machine)", "Leg Extension"], kg: 65 },
  { names: ["Hip Adductor (Machine)", "Hip Adductor"], kg: 85 },
  { names: ["Cable Crunch", "Cable Crunch (Cable)"], kg: 23.75 },
  { names: ["Chest Press (Machine)", "Machine chest press", "Chest Press Machine"], kg: 50 },
  { names: ["Shoulder Press (Dumbbell)", "DB Shoulder Press"], kg: 14, per: "hand" },
  { names: ["Overhead Triceps Extension (Dumbbell)", "DB Overhead Triceps Extension"], kg: 10 },
  { names: ["Hammer Curl (Dumbbell)", "DB Hammer Curl"], kg: 12, per: "hand" },
  { names: ["Single Arm Row (Dumbbell)", "Single-Arm DB Row", "Single Arm DB Row"], kg: 18 },
  { names: ["Romanian Deadlift (Barbell)", "Romanian Deadlift", "RDL"], kg: 50 },
  { names: ["Reverse pec deck", "Reverse Fly (Pec Deck)", "Reverse Pec Deck"], kg: 30 },
  { names: ["Calf Press (Leg Press)", "Calf Raise (Leg Press)"], kg: 60 },
  // Total, including the bar.
  { names: ["Incline Smith Press", "Smith Incline Press", "Smith incline press"], kg: 55 },
];

/** Case, spacing and punctuation do not matter: "Iso-Lateral" equals "iso lateral". */
export function normaliseName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function indexGroups(groups: readonly (readonly string[])[]): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const group of groups) {
    const keys = group.map(normaliseName);
    for (const key of keys) index.set(key, keys);
  }
  return index;
}

const ALIAS_INDEX = indexGroups(HISTORY_ALIAS_GROUPS);

export function equivalentNames(name: string): string[] {
  const key = normaliseName(name);
  const group = ALIAS_INDEX.get(key);
  return group ? [...group] : [key];
}

export function namesAreEquivalent(a: string, b: string): boolean {
  return equivalentNames(a).includes(normaliseName(b));
}

const BASELINE_INDEX = (() => {
  const index = new Map<string, CoachBaseline>();
  for (const row of COACH_BASELINES) {
    for (const name of row.names) index.set(normaliseName(name), row);
  }
  return index;
})();

export function coachBaseline(name: string): CoachBaseline | null {
  return BASELINE_INDEX.get(normaliseName(name)) ?? null;
}

export function relatedExerciseIds(exerciseId: string, exercises: readonly Exercise[]): string[] {
  const named = exercises.find((item) => item.id === exerciseId);
  const keys = new Set(named ? equivalentNames(named.name) : []);
  const ids = exercises.filter((item) => item.id === exerciseId || keys.has(normaliseName(item.name))).map((item) => item.id);
  if (!ids.includes(exerciseId)) ids.unshift(exerciseId);
  return ids;
}

/** Ids whose names are equivalent to this one, plus the exact id. */
export function relatedIdsForName(name: string, exercises: readonly Exercise[]): string[] {
  const keys = new Set(equivalentNames(name));
  return exercises.filter((item) => keys.has(normaliseName(item.name))).map((item) => item.id);
}

function isWarmup(set: { setType?: string; toFailure?: boolean }): boolean {
  return set.setType === "warmup";
}

function usableSets(sets: WorkoutSet[]): { kg: number; reps: number }[] {
  return sets
    .filter((set) => set.completed && set.reps > 0 && !isWarmup(set))
    .map((set) => ({ kg: set.kg, reps: set.reps }));
}

/**
 * Last finished session's working sets for this exercise, including logs
 * stored under an equivalent name. Exact id is preferred when both appear.
 */
export function previousLoggedSets(
  exerciseId: string,
  before: number,
  workouts: readonly Workout[],
  relatedIds?: readonly string[],
): { kg: number; reps: number }[] | null {
  const ids = new Set(relatedIds?.length ? relatedIds : [exerciseId]);
  const prior = workouts
    .filter((workout) => workout.finishedAt != null && workout.startedAt < before)
    .filter((workout) =>
      workout.exercises.some((entry) => ids.has(entry.exerciseId) && usableSets(entry.sets).length > 0),
    )
    .sort((a, b) => b.startedAt - a.startedAt);
  const last = prior[0];
  if (!last) return null;
  const entry =
    last.exercises.find((item) => item.exerciseId === exerciseId && usableSets(item.sets).length > 0) ??
    last.exercises.find((item) => ids.has(item.exerciseId) && usableSets(item.sets).length > 0);
  if (!entry) return null;
  const sets = usableSets(entry.sets);
  return sets.length ? sets : null;
}

export function lastLoggedBest(
  exerciseId: string,
  workouts: readonly Workout[],
  relatedIds?: readonly string[],
): { kg: number; reps: number } | null {
  const sets = previousLoggedSets(exerciseId, Number.POSITIVE_INFINITY, workouts, relatedIds);
  if (!sets) return null;
  return sets.reduce((best, set) => (set.kg * set.reps > best.kg * best.reps ? set : best));
}

/** Best completed working weight ever on this lift or an alias. Used as a floor for estimates. */
export function relatedHistoryFloorKg(
  exerciseIdOrName: { id?: string; name?: string },
  workouts: readonly Workout[],
  exercises: readonly Exercise[],
): number {
  const ids = new Set<string>();
  if (exerciseIdOrName.id) {
    for (const id of relatedExerciseIds(exerciseIdOrName.id, exercises)) ids.add(id);
  }
  if (exerciseIdOrName.name) {
    for (const id of relatedIdsForName(exerciseIdOrName.name, exercises)) ids.add(id);
  }
  let max = 0;
  for (const workout of workouts) {
    if (workout.finishedAt == null) continue;
    for (const entry of workout.exercises) {
      if (!ids.has(entry.exerciseId)) continue;
      for (const set of usableSets(entry.sets)) {
        if (set.kg > max) max = set.kg;
      }
    }
  }
  return max;
}

export type PreviousOrigin = "log" | "baseline";

export interface PreviousSession {
  sets: { kg: number; reps: number }[];
  origin: PreviousOrigin;
  per?: PerUnit;
}

export function previousFor(
  exerciseId: string,
  before: number,
  workouts: readonly Workout[],
  exercises: readonly Exercise[],
): PreviousSession | null {
  const ids = relatedExerciseIds(exerciseId, exercises);
  const logged = previousLoggedSets(exerciseId, before, workouts, ids);
  const name = exercises.find((item) => item.id === exerciseId)?.name;
  const baseline = name ? coachBaseline(name) : null;
  const per = baseline?.per ?? (/iso-?lateral/i.test(name ?? "") ? "side" : undefined);
  if (logged) return { sets: logged, origin: "log", per };
  if (!baseline) return null;
  return { sets: [{ kg: baseline.kg, reps: 0 }], origin: "baseline", per: baseline.per ?? per };
}

/** Weight to type into a set: last time for that set number, else the last known set, else a fallback. */
export function prefillKg(previous: PreviousSession | null, setIndex: number, fallbackKg: number): number {
  const at = previous?.sets[setIndex];
  if (at && at.kg > 0) return at.kg;
  const last = previous?.sets.filter((set) => set.kg > 0).at(-1);
  if (last) return last.kg;
  return fallbackKg > 0 ? fallbackKg : 0;
}

export function prefillReps(previous: PreviousSession | null, setIndex: number, fallbackReps: number): number {
  const at = previous?.sets[setIndex];
  if (at && at.reps > 0) return at.reps;
  return fallbackReps > 0 ? fallbackReps : 0;
}

/** One line for the Previous column, plus a "baseline" caption when needed. */
export function previousColumnText(
  session: PreviousSession | null,
  setIndex: number,
): { weight: string; caption?: string } {
  if (!session) return { weight: "—" };
  if (session.origin === "baseline") {
    const kg = session.sets[0]?.kg ?? 0;
    const per = session.per ? `/${session.per}` : " kg";
    return { weight: `${formatKg(kg)}${per === " kg" ? " kg" : per}`, caption: "Coach baseline" };
  }
  const set = session.sets[setIndex];
  if (!set) return { weight: "—" };
  return { weight: formatSet(set.kg, set.reps) };
}

/**
 * The lever on plate-loaded Iso-Lateral machines adds its own resistance, so
 * per-side plates are about 5 kg lighter than the matching dumbbell in each
 * hand, and the dumbbell is about 5 kg heavier than the per-side load.
 * Coach's explicit swap numbers win when he has given them.
 */
export function isoSideFromDumbbell(dbKg: number): number {
  return Math.max(0, dbKg - 5);
}

export function dumbbellFromIsoSide(sideKg: number): number {
  return sideKg + 5;
}
