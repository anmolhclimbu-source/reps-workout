import { bestSet, completedSetCount, epley, exerciseHistory, workoutVolume } from "./logic";
import type { Workout } from "./types";

const DAY = 86_400_000;

export const SESSION_TARGET = 4;
export const SESSION_WINDOW_DAYS = 8;

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Monday 00:00 local of the week containing ts. */
export function startOfLocalWeek(ts: number): number {
  const d = new Date(startOfLocalDay(ts));
  const back = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
}

/** A finished gym session with at least one ticked set. Rides do not count. */
export function isGymSession(w: Workout): boolean {
  return w.finishedAt != null && !w.ride && completedSetCount(w) > 0;
}

export interface WindowCount {
  count: number;
  target: number;
  days: number;
  /** Local midnight of the first day in the window. */
  windowStart: number;
  /** Start times of the sessions in the window, oldest first. */
  sessions: number[];
}

/** Gym sessions in the last 8 calendar days, today included. */
export function sessionsInWindow(
  workouts: readonly Workout[],
  now: number,
  days = SESSION_WINDOW_DAYS,
  target = SESSION_TARGET,
): WindowCount {
  const today = startOfLocalDay(now);
  const d = new Date(today);
  const windowStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (days - 1)).getTime();
  const sessions = workouts
    .filter((w) => isGymSession(w) && w.startedAt >= windowStart && w.startedAt <= now)
    .map((w) => w.startedAt)
    .sort((a, b) => a - b);
  return { count: sessions.length, target, days, windowStart, sessions };
}

/** Friendly, never-scolding line for the counter. */
export function windowMessage(win: WindowCount): string {
  if (win.count >= win.target) return win.count > win.target ? `${win.count} sessions — more than the plan.` : "On plan for this stretch.";
  const left = win.target - win.count;
  return `${left} more fit${left === 1 ? "s" : ""} the plan whenever suits.`;
}

export interface WeekStat {
  weekStart: number;
  volume: number;
  sessions: number;
}

/** The last `weeks` Monday-start weeks, oldest first, including empty ones. */
export function weeklyStats(workouts: readonly Workout[], now: number, weeks = 12): WeekStat[] {
  const thisWeek = startOfLocalWeek(now);
  const out: WeekStat[] = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const d = new Date(thisWeek);
    out.push({ weekStart: new Date(d.getFullYear(), d.getMonth(), d.getDate() - i * 7).getTime(), volume: 0, sessions: 0 });
  }
  for (const w of workouts) {
    if (!isGymSession(w)) continue;
    const week = startOfLocalWeek(w.startedAt);
    const slot = out.find((s) => s.weekStart === week);
    if (!slot) continue;
    slot.volume += workoutVolume(w);
    slot.sessions += 1;
  }
  return out;
}

export interface TrendPoint {
  at: number;
  workoutId: string;
  kg: number;
  reps: number;
  /** Epley estimate; for 0 kg sets this is 0. */
  e1rm: number;
}

/** Best working set per session for one exercise, oldest first. */
export function exerciseTrend(exerciseId: string, workouts: Workout[]): TrendPoint[] {
  return exerciseHistory(exerciseId, workouts)
    .map((session) => {
      const top = bestSet(session.sets);
      if (!top) return null;
      return {
        at: session.at,
        workoutId: session.workoutId,
        kg: top.kg,
        reps: top.reps,
        e1rm: Math.round(epley(top.kg, top.reps) * 10) / 10,
      };
    })
    .filter((p): p is TrendPoint => p !== null)
    .sort((a, b) => a.at - b.at);
}

export { DAY };
