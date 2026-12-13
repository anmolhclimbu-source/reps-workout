import { completedSetCount } from "./logic";
import { startOfLocalDay, startOfLocalWeek } from "./stats";
import type { Workout } from "./types";

const DAY = 86_400_000;

/** A third calendar day without a gym session or ride resets the streak. */
export const REST_DAYS_ALLOWED = 2;

export const STREAK_WEEKS = 20;

export type DayKind = "gym" | "ride" | "both";

export type StreakStatus = "none" | "broken" | "trained-today" | "rest-1" | "rest-2";

export interface StreakDay {
  ts: number;
  kind: DayKind | null;
  today: boolean;
  future: boolean;
}

export interface StreakSnapshot {
  current: number;
  longest: number;
  restDaysUsed: number;
  status: StreakStatus;
  message: string;
  lastActivityAt: number | null;
  /** Columns of 7 days, Monday at the top, oldest week first. */
  weeks: StreakDay[][];
}

function addDays(ts: number, days: number): number {
  const date = new Date(ts);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
}

/** Whole calendar days from `earlier` to `later`. Immune to DST. */
export function daySpan(earlier: number, later: number): number {
  const a = new Date(earlier);
  const b = new Date(later);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / DAY);
}

function dayKind(workout: Workout): "gym" | "ride" | null {
  if (workout.finishedAt == null) return null;
  if (workout.ride) return "ride";
  if (completedSetCount(workout) > 0) return "gym";
  return null;
}

function mergeKind(current: DayKind | undefined, next: "gym" | "ride"): DayKind {
  if (!current || current === next) return next;
  return "both";
}

export function streakMessage(status: StreakStatus): string {
  switch (status) {
    case "none":
      return "Log a workout or ride to start a streak.";
    case "broken":
      return "Streak reset. A workout or ride starts a new one.";
    case "trained-today":
      return "Trained today.";
    case "rest-1":
      return "1 rest day used — train within 2 days to keep streak";
    case "rest-2":
      return "2 rest days used — train today to keep streak";
  }
}

function chainLength(days: readonly number[], end: number): number {
  const idx = days.indexOf(end);
  if (idx < 0) return 0;
  let count = 1;
  for (let i = idx; i > 0; i--) {
    const restBetween = daySpan(days[i - 1]!, days[i]!) - 1;
    if (restBetween > REST_DAYS_ALLOWED) break;
    count += 1;
  }
  return count;
}

/**
 * Gym sessions and rides both extend the streak.
 * Up to two calendar days with neither are allowed. The third missed day resets it.
 * Today still counts as a rest day in progress, not a miss, until the day ends.
 * The number is activity days in the current chain, not rest days.
 */
export function buildStreak(workouts: readonly Workout[], now = Date.now()): StreakSnapshot {
  const today = startOfLocalDay(now);
  const kinds = new Map<number, DayKind>();
  for (const workout of workouts) {
    const kind = dayKind(workout);
    if (!kind) continue;
    const ts = startOfLocalDay(workout.startedAt);
    if (ts > today) continue;
    kinds.set(ts, mergeKind(kinds.get(ts), kind));
  }
  const days = [...kinds.keys()].sort((a, b) => a - b);
  const last = days.at(-1) ?? null;
  let status: StreakStatus = "none";
  let current = 0;
  let restDaysUsed = 0;
  if (last != null) {
    const since = daySpan(last, today);
    if (since > REST_DAYS_ALLOWED) {
      status = "broken";
    } else if (since === 0) {
      status = "trained-today";
      current = chainLength(days, last);
    } else if (since === 1) {
      status = "rest-1";
      restDaysUsed = 1;
      current = chainLength(days, last);
    } else {
      status = "rest-2";
      restDaysUsed = 2;
      current = chainLength(days, last);
    }
  }
  let longest = 0;
  for (const day of days) longest = Math.max(longest, chainLength(days, day));

  const thisMonday = startOfLocalWeek(now);
  const start = addDays(thisMonday, -(STREAK_WEEKS - 1) * 7);
  const weeks: StreakDay[][] = [];
  for (let week = 0; week < STREAK_WEEKS; week++) {
    const column: StreakDay[] = [];
    for (let offset = 0; offset < 7; offset++) {
      const ts = addDays(start, week * 7 + offset);
      column.push({
        ts,
        kind: ts > today ? null : (kinds.get(ts) ?? null),
        today: ts === today,
        future: ts > today,
      });
    }
    weeks.push(column);
  }

  return {
    current,
    longest,
    restDaysUsed,
    status,
    message: streakMessage(status),
    lastActivityAt: last,
    weeks,
  };
}
