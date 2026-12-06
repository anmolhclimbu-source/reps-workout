import { describe, expect, it } from "vitest";
import { buildRideWorkout } from "./ride";
import { exerciseTrend, sessionsInWindow, startOfLocalWeek, weeklyStats, windowMessage } from "./stats";
import { formatWorkoutShare } from "./share";
import { workoutToRows } from "./sheet";
import type { Workout } from "./types";

const at = (y: number, m: number, d: number, h = 18) => new Date(y, m - 1, d, h, 0, 0).getTime();

function gym(id: string, ts: number, kg = 50, reps = 8, done = true): Workout {
  return {
    id,
    name: "Upper",
    templateId: null,
    startedAt: ts,
    finishedAt: ts + 3_600_000,
    rest: null,
    exercises: [
      {
        id: `${id}-e`,
        exerciseId: "bench",
        restS: 90,
        notes: "",
        sets: [
          { id: `${id}-w`, kg: 20, reps: 10, completed: done, setType: "warmup" },
          { id: `${id}-1`, kg, reps, completed: done, setType: "normal", rpe: 8 },
          { id: `${id}-2`, kg, reps: reps - 1, completed: done, setType: "normal", rir: 1 },
        ],
      },
    ],
  };
}

describe("4 sessions per 8 days", () => {
  const now = at(2026, 12, 8, 20);
  it("counts gym sessions in the last 8 calendar days, today included", () => {
    const workouts = [
      gym("old", at(2026, 11, 30)), // 9 days ago — outside
      gym("a", at(2026, 12, 1, 7)), // first day of the window
      gym("b", at(2026, 12, 4)),
      gym("empty", at(2026, 12, 5), 50, 8, false), // nothing ticked
      gym("c", at(2026, 12, 8, 8)),
      buildRideWorkout({ date: "2026-12-07", direction: "in", distanceKm: 8, movingS: 1800, bodyKg: 80 }, "ride", now),
    ];
    const win = sessionsInWindow(workouts, now);
    expect(win.count).toBe(3);
    expect(win.target).toBe(4);
    expect(win.windowStart).toBe(at(2026, 12, 1, 0));
    expect(windowMessage(win)).toBe("1 more fits the plan whenever suits.");
  });
  it("never scolds", () => {
    expect(windowMessage({ count: 0, target: 4, days: 8, windowStart: 0, sessions: [] })).toBe("4 more fit the plan whenever suits.");
    expect(windowMessage({ count: 4, target: 4, days: 8, windowStart: 0, sessions: [] })).toBe("On plan for this stretch.");
    for (const count of [0, 1, 2, 3, 4, 5]) {
      expect(windowMessage({ count, target: 4, days: 8, windowStart: 0, sessions: [] })).not.toMatch(/streak|broke|missed|behind|fail/i);
    }
  });
});

describe("chart data", () => {
  it("buckets weekly volume and sessions Monday to Sunday, gym only", () => {
    const now = at(2026, 12, 9); // Wednesday
    expect(startOfLocalWeek(now)).toBe(at(2026, 12, 7, 0));
    const weeks = weeklyStats(
      [gym("a", at(2026, 12, 7)), gym("b", at(2026, 12, 9)), gym("c", at(2026, 12, 3), 40, 10)],
      now,
      3,
    );
    expect(weeks.map((w) => w.sessions)).toEqual([0, 1, 2]);
    // 50×8 + 50×7 = 750 per session; warm-ups excluded.
    expect(weeks[2]!.volume).toBe(1500);
    expect(weeks[1]!.volume).toBe(40 * 10 + 40 * 9);
  });
  it("gives the best set and Epley e1RM per session, oldest first", () => {
    const trend = exerciseTrend("bench", [gym("b", at(2026, 12, 4), 55, 6), gym("a", at(2026, 12, 1), 50, 8)]);
    expect(trend.map((p) => p.workoutId)).toEqual(["a", "b"]);
    expect(trend[0]).toMatchObject({ kg: 50, reps: 8, e1rm: 63.3 });
    expect(trend[1]).toMatchObject({ kg: 55, reps: 6, e1rm: 66 });
  });
});

describe("RPE / RIR", () => {
  it("shows in Share and goes to the Workouts sheet", () => {
    const w = gym("a", at(2026, 12, 1));
    const text = formatWorkoutShare(w, () => "Bench Press (Barbell)");
    expect(text).toContain("50 kg × 8 @ RPE 8");
    expect(text).toContain("50 kg × 7 · 1 RIR");
    const rows = workoutToRows(w, () => "Bench Press (Barbell)");
    expect(rows.map((r) => [r.rpe, r.rir])).toEqual([
      ["", ""],
      [8, ""],
      ["", 1],
    ]);
  });
});
