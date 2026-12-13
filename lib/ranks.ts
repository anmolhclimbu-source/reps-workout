import { formatKg, formatSet } from "./format";
import { bestSet, isWarmup, prExerciseIds, setScore } from "./logic";
import { normaliseExerciseName, resolveMuscles } from "./muscle-map";
import {
  MUSCLE_IDS,
  MUSCLE_LABELS,
  fractionForIndex,
  nextRank,
  rankFromFraction,
  type RankTier,
  type StrengthRank,
} from "./muscles";
import { FALLBACK_BODY_KG } from "./ride";
import type { BodyPart, BodyWeightEntry, Category, Exercise, Workout, WorkoutSet } from "./types";

export { FALLBACK_BODY_KG };

/** A secondary muscle receives this share of the lift's score, so a row can rank upper back without outrunning a shrug. */
export const SECONDARY_RANK_WEIGHT = 0.7;

export type LoadMode = "external" | "body" | "pushup" | "reps";

export interface LiftStandard {
  floor: number;
  ceiling: number;
  mode: LoadMode;
  repFloor: number;
  repCeiling: number;
}

function standard(floor: number, ceiling: number, mode: LoadMode = "external", repFloor = 8, repCeiling = 30): LiftStandard {
  return { floor, ceiling, mode, repFloor, repCeiling };
}

const MUSCLE_DEFAULTS: Record<string, LiftStandard> = {
  chest: standard(0.45, 1.7),
  frontDelts: standard(0.3, 1.25),
  sideDelts: standard(0.06, 0.32),
  rearDelts: standard(0.08, 0.42),
  biceps: standard(0.2, 0.85),
  triceps: standard(0.18, 0.78),
  forearms: standard(0.12, 0.5),
  abs: standard(0.12, 0.85, "reps", 6, 25),
  traps: standard(0.4, 1.6),
  lats: standard(0.45, 1.55),
  lowerBack: standard(0.75, 2.8),
  quads: standard(0.7, 2.5),
  hamstrings: standard(0.5, 2.1),
  glutes: standard(0.65, 2.6),
  calves: standard(0.45, 1.9),
};

const STANDARD_RULES: { test: RegExp; standard: LiftStandard }[] = [
  { test: /bench dip/, standard: standard(0.15, 0.7, "reps", 8, 30) },
  { test: /pull up|chin up/, standard: standard(0.95, 1.85, "body") },
  { test: /push up/, standard: standard(0.7, 1.55, "pushup") },
  { test: /\bdip\b/, standard: standard(0.9, 1.85, "body") },
  { test: /leg press/, standard: standard(1.1, 4.4) },
  { test: /hack squat|hack/, standard: standard(0.7, 2.5) },
  { test: /leg extension/, standard: standard(0.35, 1.45) },
  { test: /leg curl|nordic/, standard: standard(0.35, 1.35) },
  { test: /romanian|good morning|\brdl\b/, standard: standard(0.55, 2.15) },
  { test: /deadlift/, standard: standard(0.9, 3.05) },
  { test: /hip thrust|glute bridge|pull through/, standard: standard(0.7, 2.7) },
  { test: /calf/, standard: standard(0.5, 2.1) },
  { test: /squat|lunge|step up|thruster|split squat|box jump|jump squat/, standard: standard(0.75, 2.65) },
  { test: /hammer curl/, standard: standard(0.16, 0.7) },
  { test: /curl/, standard: standard(0.25, 1.1) },
  { test: /pushdown|skull|tricep|overhead .*extension|cable extension/, standard: standard(0.22, 1.1) },
  { test: /close grip bench/, standard: standard(0.45, 1.65) },
  { test: /incline/, standard: standard(0.45, 1.85) },
  { test: /bench press|chest press|iso lateral/, standard: standard(0.5, 1.9) },
  { test: /lateral raise|front raise/, standard: standard(0.08, 0.45) },
  { test: /face pull|rear delt|\brear\b|reverse fly|reverse pec|y raise|band pull/, standard: standard(0.1, 0.75) },
  { test: /shoulder press|overhead press|military|arnold|landmine/, standard: standard(0.32, 1.28) },
  { test: /shrug/, standard: standard(0.45, 1.75) },
  { test: /upright row/, standard: standard(0.2, 0.8) },
  { test: /pulldown/, standard: standard(0.45, 1.55) },
  { test: /\brow\b/, standard: standard(0.4, 1.55) },
  { test: /pec deck|\bfly\b|pullover|around the world/, standard: standard(0.4, 1.8) },
  { test: /crunch|leg raise|sit up|plank|ab wheel|knee raise|russian|mountain|captain|bicycle/, standard: standard(0.2, 1.4, "reps", 8, 30) },
  { test: /adduct|abduct/, standard: standard(0.3, 1.3) },
];

export interface RankUpChange {
  kind: "lift" | "muscle";
  name: string;
  fromLabel: string | null;
  toLabel: string;
  toTier: RankTier;
  toSub: 1 | 2 | 3;
  jump: number;
}

export interface SessionCelebration {
  prs: { name: string; label: string }[];
  rankUps: RankUpChange[];
}

export interface LiftSnapshot {
  exerciseId: string;
  name: string;
  fraction: number;
  rank: StrengthRank | null;
  bestKg: number;
  bestReps: number;
}

export interface MuscleSnapshot {
  id: (typeof MUSCLE_IDS)[number];
  fraction: number;
  rank: StrengthRank | null;
  next: StrengthRank | null;
  nextText: string | null;
  exerciseName: string | null;
}

export interface RankReport {
  muscles: Record<(typeof MUSCLE_IDS)[number], MuscleSnapshot>;
  lifts: LiftSnapshot[];
  bodyKg: number;
  fallbackBodyKg: boolean;
}

interface Contribution {
  exerciseId: string;
  name: string;
  bodyPart: BodyPart;
  category: Category;
  fraction: number;
  kg: number;
  reps: number;
  at: number;
  score: number;
  perHand: boolean;
  primary: (typeof MUSCLE_IDS)[number] | null;
  secondary: (typeof MUSCLE_IDS)[number][];
}

interface BookEntry {
  fraction: number;
  rank: StrengthRank | null;
  name: string;
  exerciseId: string;
  kg: number;
  reps: number;
  perHand: boolean;
  bodyPart: BodyPart;
}

interface RankBook {
  lifts: Map<string, BookEntry>;
  muscles: Map<(typeof MUSCLE_IDS)[number], BookEntry>;
}

/**
 * Body weight on or before `at`. If the log starts later, the earliest entry is used
 * so old sessions are not scored against the 75 kg placeholder. 75 kg is only used
 * when nothing has been logged.
 */
export function bodyKgFor(entries: readonly BodyWeightEntry[], at: number): { kg: number; fallback: boolean } {
  const valid = entries.filter((entry) => entry.kg > 0 && Number.isFinite(entry.kg) && Number.isFinite(entry.recordedAt));
  if (!valid.length) return { kg: FALLBACK_BODY_KG, fallback: true };
  let best: BodyWeightEntry | null = null;
  let earliest = valid[0]!;
  for (const entry of valid) {
    if (entry.recordedAt < earliest.recordedAt) earliest = entry;
    if (entry.recordedAt <= at && (!best || entry.recordedAt > best.recordedAt)) best = entry;
  }
  return { kg: (best ?? earliest).kg, fallback: false };
}

export function standardFor(name: string, bodyPart: BodyPart): LiftStandard {
  const key = normaliseExerciseName(name);
  for (const rule of STANDARD_RULES) {
    if (rule.test.test(key)) return rule.standard;
  }
  const target = resolveMuscles(name, bodyPart);
  if (target.primary && MUSCLE_DEFAULTS[target.primary]) return MUSCLE_DEFAULTS[target.primary]!;
  return standard(0.2, 1, "reps", 8, 30);
}

/** Bilateral dumbbell presses are logged per hand. Double them so they share a barbell-style standard. */
export function loggedLoadKg(name: string, category: Category, kg: number): { kg: number; perHand: boolean } {
  if (!(kg > 0)) return { kg, perHand: false };
  const key = normaliseExerciseName(name);
  const bothHands =
    category === "Dumbbell" &&
    /bench|shoulder press|arnold|incline/.test(key) &&
    !/single|row|fly|raise|curl|pullover/.test(key);
  return bothHands ? { kg: kg * 2, perHand: true } : { kg, perHand: false };
}

/** 0 is the floor of Iron I. 1 is Symmetric III. Negative is below Iron. */
export function performanceFraction(kg: number, reps: number, lift: LiftStandard, bodyKg: number): number | null {
  if (!(reps > 0) || !(bodyKg > 0)) return null;
  if (lift.mode === "reps" && !(kg > 0)) {
    return (reps - lift.repFloor) / (lift.repCeiling - lift.repFloor);
  }
  let moved = kg;
  if (lift.mode === "body") moved = bodyKg + Math.max(0, kg);
  else if (lift.mode === "pushup") moved = bodyKg * 0.64 + Math.max(0, kg);
  if (!(moved > 0)) return null;
  const estimate = reps === 1 ? moved : moved * (1 + reps / 30);
  return (estimate / bodyKg - lift.floor) / (lift.ceiling - lift.floor);
}

function working(set: WorkoutSet): boolean {
  return set.completed && set.reps > 0 && !isWarmup(set);
}

function includeWorkout(workout: Workout, includeId?: string): boolean {
  if (workout.ride) return false;
  if (workout.finishedAt != null) return true;
  return includeId != null && workout.id === includeId;
}

export function buildContributions(
  workouts: readonly Workout[],
  exercises: readonly Exercise[],
  bodyWeights: readonly BodyWeightEntry[],
  includeWorkoutId?: string,
): Contribution[] {
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const out: Contribution[] = [];
  for (const workout of workouts) {
    if (!includeWorkout(workout, includeWorkoutId)) continue;
    const { kg: bodyKg } = bodyKgFor(bodyWeights, workout.startedAt);
    for (const entry of workout.exercises) {
      const exercise = byId.get(entry.exerciseId);
      const name = exercise?.name ?? "Exercise";
      const bodyPart = exercise?.bodyPart ?? "Full Body";
      const category = exercise?.category ?? "Other";
      const lift = standardFor(name, bodyPart);
      const target = resolveMuscles(name, bodyPart);
      for (const set of entry.sets) {
        if (!working(set)) continue;
        const loaded = loggedLoadKg(name, category, set.kg);
        const fraction = performanceFraction(loaded.kg, set.reps, lift, bodyKg);
        if (fraction == null || !Number.isFinite(fraction)) continue;
        out.push({
          exerciseId: entry.exerciseId,
          name,
          bodyPart,
          category,
          fraction,
          kg: set.kg,
          reps: set.reps,
          at: workout.startedAt,
          score: setScore(set.kg, set.reps),
          perHand: loaded.perHand,
          primary: target.primary,
          secondary: target.secondary,
        });
      }
    }
  }
  return out;
}

function emptyBook(): RankBook {
  return { lifts: new Map(), muscles: new Map() };
}

export function rankBook(contribs: readonly Contribution[]): RankBook {
  const book = emptyBook();
  for (const contrib of contribs) {
    const lift = book.lifts.get(contrib.exerciseId);
    if (!lift || contrib.fraction > lift.fraction) {
      book.lifts.set(contrib.exerciseId, {
        fraction: contrib.fraction,
        rank: rankFromFraction(contrib.fraction),
        name: contrib.name,
        exerciseId: contrib.exerciseId,
        kg: contrib.kg,
        reps: contrib.reps,
        perHand: contrib.perHand,
        bodyPart: contrib.bodyPart,
      });
    }
    const apply = (id: (typeof MUSCLE_IDS)[number], fraction: number) => {
      const current = book.muscles.get(id);
      if (current && fraction <= current.fraction) return;
      book.muscles.set(id, {
        fraction,
        rank: rankFromFraction(fraction),
        name: contrib.name,
        exerciseId: contrib.exerciseId,
        kg: contrib.kg,
        reps: contrib.reps,
        perHand: contrib.perHand,
        bodyPart: contrib.bodyPart,
      });
    };
    if (contrib.primary) apply(contrib.primary, contrib.fraction);
    for (const id of contrib.secondary) apply(id, contrib.fraction * SECONDARY_RANK_WEIGHT);
  }
  return book;
}

function diffBooks(before: RankBook, after: RankBook): RankUpChange[] {
  const changes: RankUpChange[] = [];
  for (const [id, lift] of after.lifts) {
    const prev = before.lifts.get(id)?.rank ?? null;
    const to = lift.rank;
    if (!to || (prev && to.index <= prev.index)) continue;
    changes.push({
      kind: "lift",
      name: lift.name,
      fromLabel: prev?.label ?? null,
      toLabel: to.label,
      toTier: to.tier,
      toSub: to.sub,
      jump: to.index - (prev?.index ?? -1),
    });
  }
  for (const id of MUSCLE_IDS) {
    const next = after.muscles.get(id);
    const to = next?.rank ?? null;
    const prev = before.muscles.get(id)?.rank ?? null;
    if (!to || (prev && to.index <= prev.index)) continue;
    changes.push({
      kind: "muscle",
      name: MUSCLE_LABELS[id],
      fromLabel: prev?.label ?? null,
      toLabel: to.label,
      toTier: to.tier,
      toSub: to.sub,
      jump: to.index - (prev?.index ?? -1),
    });
  }
  changes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "lift" ? -1 : 1;
    return b.jump - a.jump;
  });
  return changes;
}

export function loggedKgForFraction(
  fraction: number,
  lift: LiftStandard,
  bodyKg: number,
  reps: number,
  perHand: boolean,
  modeOverride?: LoadMode,
): number {
  const mode = modeOverride ?? lift.mode;
  const ratio = lift.floor + fraction * (lift.ceiling - lift.floor);
  const estimate = ratio * bodyKg;
  const safeReps = Math.max(1, reps);
  const moved = estimate / (safeReps === 1 ? 1 : 1 + safeReps / 30);
  let external = moved;
  if (mode === "body") external = moved - bodyKg;
  else if (mode === "pushup") external = moved - bodyKg * 0.64;
  const logged = perHand ? external / 2 : external;
  return Math.max(0, Math.ceil(logged * 2 - 1e-9) / 2);
}

export function describeNextRank(entry: BookEntry, bodyKg: number): string | null {
  const rank = rankFromFraction(entry.fraction);
  const upcoming = nextRank(rank);
  if (!upcoming) return null;
  const needed = fractionForIndex(upcoming.index);
  const lift = standardFor(entry.name, entry.bodyPart);
  const repsMode = lift.mode === "reps" && !(entry.kg > 0);
  if (repsMode) {
    const reps = Math.max(1, Math.ceil(lift.repFloor + needed * (lift.repCeiling - lift.repFloor) - 1e-9));
    return `${upcoming.label} · ${reps} reps on ${entry.name}`;
  }
  const kg = loggedKgForFraction(needed, lift, bodyKg, entry.reps, entry.perHand, entry.kg > 0 ? "external" : lift.mode);
  if (lift.mode === "body" && kg <= 0) {
    return `${upcoming.label} · ${entry.reps} reps at bodyweight on ${entry.name}`;
  }
  return `${upcoming.label} · about ${formatKg(kg)} kg × ${entry.reps} on ${entry.name}`;
}

export function buildRankReport(
  workouts: readonly Workout[],
  exercises: readonly Exercise[],
  bodyWeights: readonly BodyWeightEntry[],
  now = Date.now(),
): RankReport {
  const book = rankBook(buildContributions(workouts, exercises, bodyWeights));
  const current = bodyKgFor(bodyWeights, now);
  const muscles = {} as RankReport["muscles"];
  for (const id of MUSCLE_IDS) {
    const entry = book.muscles.get(id);
    const rank = entry?.rank ?? null;
    muscles[id] = {
      id,
      fraction: entry?.fraction ?? Number.NEGATIVE_INFINITY,
      rank,
      next: nextRank(rank),
      nextText: entry ? describeNextRank(entry, current.kg) : nextRank(null) ? `Iron I · log a working set` : null,
      exerciseName: entry?.name ?? null,
    };
  }
  const lifts: LiftSnapshot[] = [...book.lifts.values()]
    .map((entry) => ({
      exerciseId: entry.exerciseId,
      name: entry.name,
      fraction: entry.fraction,
      rank: entry.rank,
      bestKg: entry.kg,
      bestReps: entry.reps,
    }))
    .sort((a, b) => (b.rank?.index ?? -1) - (a.rank?.index ?? -1) || a.name.localeCompare(b.name));
  return { muscles, lifts, bodyKg: current.kg, fallbackBodyKg: current.fallback };
}

/**
 * A set that was just ticked. Prior sets in this workout count; the new set does not, yet.
 * Returns a celebration when the set is a PR or it crosses a lift or muscle tier.
 */
export function celebrateCompletedSet(input: {
  workouts: readonly Workout[];
  exercises: readonly Exercise[];
  bodyWeights: readonly BodyWeightEntry[];
  exercise: Exercise;
  set: WorkoutSet;
  at: number;
  workoutId: string;
}): SessionCelebration | null {
  if (!input.set.completed || !(input.set.reps > 0) || isWarmup(input.set)) return null;
  const prior = buildContributions(input.workouts, input.exercises, input.bodyWeights, input.workoutId);
  const { kg: bodyKg } = bodyKgFor(input.bodyWeights, input.at);
  const loaded = loggedLoadKg(input.exercise.name, input.exercise.category, input.set.kg);
  const lift = standardFor(input.exercise.name, input.exercise.bodyPart);
  const fraction = performanceFraction(loaded.kg, input.set.reps, lift, bodyKg);
  if (fraction == null) return null;
  const target = resolveMuscles(input.exercise.name, input.exercise.bodyPart);
  const added: Contribution = {
    exerciseId: input.exercise.id,
    name: input.exercise.name,
    bodyPart: input.exercise.bodyPart,
    category: input.exercise.category,
    fraction,
    kg: input.set.kg,
    reps: input.set.reps,
    at: input.at,
    score: setScore(input.set.kg, input.set.reps),
    perHand: loaded.perHand,
    primary: target.primary,
    secondary: target.secondary,
  };
  const rankUps = diffBooks(rankBook(prior), rankBook([...prior, added]));
  const priorScore = prior.reduce((best, contrib) => (contrib.exerciseId === input.exercise.id ? Math.max(best, contrib.score) : best), 0);
  const score = setScore(input.set.kg, input.set.reps);
  const prs = score > priorScore ? [{ name: input.exercise.name, label: formatSet(input.set.kg, input.set.reps) }] : [];
  if (!rankUps.length && !prs.length) return null;
  return { prs, rankUps };
}

/** Net PRs and tier crossings for a whole session, compared with everything logged before it. */
export function sessionCelebration(
  workout: Workout,
  workouts: readonly Workout[],
  exercises: readonly Exercise[],
  bodyWeights: readonly BodyWeightEntry[],
): SessionCelebration | null {
  if (workout.ride) return null;
  const others = workouts.filter((item) => item.id !== workout.id);
  const before = rankBook(buildContributions(others, exercises, bodyWeights));
  const after = rankBook(buildContributions([...others, workout], exercises, bodyWeights, workout.id));
  const rankUps = diffBooks(before, after);
  const prIds = new Set(prExerciseIds(workout, [...workouts]));
  const prs: { name: string; label: string }[] = [];
  for (const entry of workout.exercises) {
    if (!prIds.has(entry.exerciseId)) continue;
    const best = bestSet(entry.sets);
    if (!best) continue;
    const name = exercises.find((exercise) => exercise.id === entry.exerciseId)?.name ?? "Exercise";
    prs.push({ name, label: formatSet(best.kg, best.reps) });
  }
  if (!rankUps.length && !prs.length) return null;
  return { prs, rankUps };
}
