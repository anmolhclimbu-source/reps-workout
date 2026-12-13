import { isWarmup } from "./logic";
import { resolveMuscles } from "./muscle-map";
import { MUSCLE_IDS, MUSCLE_LABELS, daysAgoLabel, focusStatus, type FocusStatus, type MuscleId } from "./muscles";
import { startOfLocalDay } from "./stats";
import type { Exercise, Workout, WorkoutSet } from "./types";

const DAY = 86_400_000;

/** Secondary muscles count as a partial set toward glow, and as a full set in the 7/14-day totals. */
export const SECONDARY_SET_WEIGHT = 0.5;

export interface RecentHit {
  exerciseId: string;
  name: string;
  at: number;
}

export interface MuscleActivity {
  id: MuscleId;
  label: string;
  status: FocusStatus;
  statusLabel: string;
  daysAgo: number | null;
  daysLabel: string;
  lastAt: number | null;
  sets7: number;
  sets14: number;
  /** Primary sets count 1, secondary 0.5, inside the 14-day window. Drives brightness. */
  weighted14: number;
  recent: RecentHit[];
}

export interface ActivityReport {
  muscles: MuscleActivity[];
  byMuscle: Record<MuscleId, MuscleActivity>;
  active: number;
  fresh: number;
  fading: number;
  needsFocus: number;
}

interface Hit {
  exerciseId: string;
  name: string;
  at: number;
  role: "primary" | "secondary";
}

function working(set: WorkoutSet): boolean {
  return set.completed && set.reps > 0 && !isWarmup(set);
}

/** Calendar days from `from` to `to`. Same local day is 0. */
export function calendarDaysBetween(from: number, to: number): number {
  const start = startOfLocalDay(from);
  const end = startOfLocalDay(to);
  return Math.round((end - start) / DAY);
}

function emptyActivity(id: MuscleId): MuscleActivity {
  return {
    id,
    label: MUSCLE_LABELS[id],
    status: "needs-focus",
    statusLabel: "Needs focus",
    daysAgo: null,
    daysLabel: "Never",
    lastAt: null,
    sets7: 0,
    sets14: 0,
    weighted14: 0,
    recent: [],
  };
}

/**
 * How recently each muscle was trained, from logged working sets.
 * Open sessions count as soon as a set is ticked. Rides do not.
 * Colour buckets: 0–2 days active, 3–6 fresh, 7–13 fading, 14+ or never grey.
 */
export function buildActivity(workouts: readonly Workout[], exercises: readonly Exercise[], now = Date.now()): ActivityReport {
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const hits = new Map<MuscleId, Hit[]>();
  for (const id of MUSCLE_IDS) hits.set(id, []);

  const ordered = workouts.filter((workout) => !workout.ride).slice().sort((a, b) => b.startedAt - a.startedAt);
  for (const workout of ordered) {
    for (const entry of workout.exercises) {
      const sets = entry.sets.filter(working);
      if (!sets.length) continue;
      const exercise = byId.get(entry.exerciseId);
      const name = exercise?.name ?? "Exercise";
      const bodyPart = exercise?.bodyPart ?? "Full Body";
      const target = resolveMuscles(name, bodyPart);
      const roles: { id: MuscleId; role: "primary" | "secondary" }[] = [];
      if (target.primary) roles.push({ id: target.primary, role: "primary" });
      for (const id of target.secondary) roles.push({ id, role: "secondary" });
      for (const role of roles) {
        for (let n = 0; n < sets.length; n++) {
          hits.get(role.id)!.push({ exerciseId: entry.exerciseId, name, at: workout.startedAt, role: role.role });
        }
      }
    }
  }

  const muscles = MUSCLE_IDS.map((id) => summarise(id, hits.get(id) ?? [], now));
  const byMuscle = {} as Record<MuscleId, MuscleActivity>;
  for (const muscle of muscles) byMuscle[muscle.id] = muscle;
  return {
    muscles,
    byMuscle,
    active: muscles.filter((muscle) => muscle.status === "active").length,
    fresh: muscles.filter((muscle) => muscle.status === "fresh").length,
    fading: muscles.filter((muscle) => muscle.status === "fading").length,
    needsFocus: muscles.filter((muscle) => muscle.status === "needs-focus").length,
  };
}

function summarise(id: MuscleId, hits: Hit[], now: number): MuscleActivity {
  const base = emptyActivity(id);
  if (!hits.length) return base;
  let lastAt: number | null = null;
  let sets7 = 0;
  let sets14 = 0;
  let weighted14 = 0;
  const recent: RecentHit[] = [];
  const seen = new Set<string>();
  for (const hit of hits) {
    const days = calendarDaysBetween(hit.at, now);
    if (days < 0) continue;
    if (lastAt == null || hit.at > lastAt) lastAt = hit.at;
    if (days <= 13) {
      sets14 += 1;
      weighted14 += hit.role === "primary" ? 1 : SECONDARY_SET_WEIGHT;
    }
    if (days <= 6) sets7 += 1;
    if (!seen.has(hit.exerciseId) && recent.length < 6) {
      seen.add(hit.exerciseId);
      recent.push({ exerciseId: hit.exerciseId, name: hit.name, at: hit.at });
    }
  }
  if (lastAt == null) return base;
  recent.sort((a, b) => b.at - a.at);
  const daysAgo = calendarDaysBetween(lastAt, now);
  const status = focusStatus(daysAgo);
  const labels: Record<FocusStatus, string> = {
    active: "Active",
    fresh: "Fresh",
    fading: "Fading",
    "needs-focus": "Needs focus",
  };
  return {
    ...base,
    status,
    statusLabel: labels[status],
    daysAgo,
    daysLabel: daysAgoLabel(daysAgo),
    lastAt,
    sets7,
    sets14,
    weighted14,
    recent,
  };
}
