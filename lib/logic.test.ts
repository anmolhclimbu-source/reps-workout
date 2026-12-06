import { describe, expect, it } from "vitest";
import { formatDay, formatDurationMs, formatRelative, formatSheetDate, localTs } from "./format";
import {
  addedSet,
  bestSet,
  insertSetAt,
  removeSetAt,
  buildWorkoutFromTemplate,
  duplicateTemplate,
  epley,
  exerciseHistory,
  filterExercises,
  isAppsScriptUrl,
  makeSets,
  moveItem,
  parseBackup,
  prExerciseIds,
  previousCompletedSets,
  restRemaining,
  setBadge,
  setScore,
  workingSetNumber,
  shiftRestEnd,
  templateStamp,
  workoutVolume,
} from "./logic";
import { buildSeed } from "./seed";
import type { Workout, WorkoutSet } from "./types";

const NOW = localTs(2026, 12, 2, 16, 54);
const seed = buildSeed();

function nameOf(id: string): string {
  return seed.exercises.find((e) => e.id === id)?.name ?? id;
}

function workout(id: string): Workout {
  const found = seed.workouts.find((w) => w.id === id);
  if (!found) throw new Error(id);
  return found;
}

describe("scoring and volume", () => {
  it("uses the Epley formula for loaded sets and reps for bodyweight", () => {
    expect(epley(60, 8)).toBeCloseTo(76, 5);
    expect(epley(61, 8)).toBeGreaterThan(epley(54, 10));
    expect(setScore(0, 12)).toBe(12);
    expect(setScore(20, 0)).toBe(0);
  });

  it("sums only completed loaded sets and skips warm-ups", () => {
    const sets: WorkoutSet[] = [
      { id: "a", kg: 20, reps: 10, completed: true, setType: "warmup" },
      { id: "b", kg: 40, reps: 8, completed: true, setType: "normal" },
      { id: "c", kg: 20, reps: 10, completed: false },
      { id: "d", kg: 0, reps: 12, completed: true },
    ];
    const sample: Workout = {
      id: "w",
      name: "Workout",
      templateId: null,
      startedAt: 1,
      finishedAt: 2,
      rest: null,
      exercises: [{ id: "e", exerciseId: "x", restS: 60, notes: "", sets }],
    };
    expect(workoutVolume(sample)).toBe(320);
    expect(bestSet(sets)?.id).toBe("b");
  });

  it("keeps warm-ups out of the previous column and badges the set type", () => {
    const history: Workout[] = [
      {
        id: "old",
        name: "Old",
        templateId: null,
        startedAt: 1,
        finishedAt: 2,
        rest: null,
        exercises: [
          {
            id: "e",
            exerciseId: "bench",
            restS: 90,
            notes: "",
            sets: [
              { id: "w", kg: 20, reps: 10, completed: true, setType: "warmup" },
              { id: "1", kg: 60, reps: 8, completed: true, setType: "normal" },
              { id: "2", kg: 60, reps: 6, completed: true, setType: "failure" },
            ],
          },
        ],
      },
    ];
    expect(previousCompletedSets("bench", 10, history)).toEqual([
      { kg: 60, reps: 8 },
      { kg: 60, reps: 6 },
    ]);
    const sets = history[0]!.exercises[0]!.sets;
    expect(setBadge(sets, 0)).toBe("W");
    expect(setBadge(sets, 1)).toBe("1");
    expect(setBadge(sets, 2)).toBe("F");
    expect(setBadge([{ setType: "drop" }, { setType: "normal" }], 1)).toBe("2");
  });

  it("renumbers after a set is deleted and can restore it", () => {
    const sets = [
      { id: "w", setType: "warmup" as const },
      { id: "a", setType: "normal" as const },
      { id: "b", setType: "normal" as const },
      { id: "f", setType: "failure" as const },
    ];
    const removed = removeSetAt(sets, 1);
    expect(removed.map((set) => set.id)).toEqual(["w", "b", "f"]);
    expect(setBadge(removed, 0)).toBe("W");
    expect(setBadge(removed, 1)).toBe("1");
    expect(setBadge(removed, 2)).toBe("F");
    expect(workingSetNumber(removed, 1)).toBe(1);
    const previous = [
      { kg: 50, reps: 8 },
      { kg: 55, reps: 8 },
      { kg: 40, reps: 6 },
    ];
    const aligned = (rows: typeof sets) =>
      rows.map((_, index) => {
        const n = workingSetNumber(rows, index);
        return n == null ? null : (previous[n - 1] ?? null);
      });
    const withoutWarmup = removeSetAt(sets, 0);
    expect(aligned(withoutWarmup)).toEqual([previous[0], previous[1], previous[2]]);
    expect(aligned(removed)).toEqual([null, previous[0], previous[1]]);
    const empty = removeSetAt([{ id: "only" }], 0);
    expect(empty).toEqual([]);
    expect(insertSetAt(empty, 0, { id: "only" })).toEqual([{ id: "only" }]);
    expect(insertSetAt(removed, 1, sets[1]!).map((set) => set.id)).toEqual(["w", "a", "b", "f"]);
  });
});

describe("seeded history", () => {
  it("includes the three templates with the exercises from the screenshots, in order", () => {
    const push = seed.templates.find((t) => t.name === "Push Day")!;
    const pull = seed.templates.find((t) => t.name === "Pull Day")!;
    const legs = seed.templates.find((t) => t.name === "Legs And Abs")!;
    expect(push.exercises.slice(0, 4).map((e) => nameOf(e.exerciseId))).toEqual([
      "Pec Deck (Machine)",
      "Bench Press (Barbell)",
      "Bench Press (Dumbbell)",
      "Shoulder Press (Dumbbell)",
    ]);
    expect(pull.exercises.slice(0, 4).map((e) => nameOf(e.exerciseId))).toEqual([
      "Bent Over Row (Barbell)",
      "Lat Pulldown (Cable)",
      "Seated Row (Cable)",
      "Single Arm Row (Dumbbell)",
    ]);
    expect(legs.exercises.slice(0, 4).map((e) => nameOf(e.exerciseId))).toEqual([
      "Squat (Barbell)",
      "Hanging Leg Raise",
      "Hip Adductor (Machine)",
      "Standing Calf Raise",
    ]);
    expect(push.exercises.length).toBeGreaterThan(4);
    expect(pull.exercises.length).toBeGreaterThan(4);
    expect(legs.exercises.length).toBeGreaterThan(4);
  });

  it("shows template stamps as 20, 19 and 17 days before 2 Dec 2026", () => {
    const push = seed.templates.find((t) => t.name === "Push Day")!;
    const pull = seed.templates.find((t) => t.name === "Pull Day")!;
    const legs = seed.templates.find((t) => t.name === "Legs And Abs")!;
    expect(formatRelative(templateStamp(push, seed.workouts), NOW)).toBe("20 days ago");
    expect(formatRelative(templateStamp(pull, seed.workouts), NOW)).toBe("19 days ago");
    expect(formatRelative(templateStamp(legs, seed.workouts), NOW)).toBe("17 days ago");
  });

  it("labels the morning sessions with the screenshot dates and durations", () => {
    const nov30 = workout("wo-2026-11-30");
    const nov26 = workout("wo-2026-11-26");
    expect(formatDay(nov30.startedAt)).toBe("Monday, 30 Nov");
    expect(formatDay(nov26.startedAt)).toBe("Thursday, 26 Nov");
    expect(formatDurationMs(nov30.finishedAt! - nov30.startedAt)).toBe("2h 1m");
    expect(formatDurationMs(nov26.finishedAt! - nov26.startedAt)).toBe("1h 39m");
    expect(formatDurationMs(4_000)).toBe("4s");
  });

  it("counts one PR on 26 Nov and two on 30 Nov", () => {
    const nov26 = workout("wo-2026-11-26");
    const nov30 = workout("wo-2026-11-30");
    expect(prExerciseIds(nov26, seed.workouts).map(nameOf)).toEqual(["Lat Pulldown (Cable)"]);
    expect(prExerciseIds(nov30, seed.workouts).map(nameOf).sort()).toEqual([
      "Bicep Curl (Barbell)",
      "Incline Bench Press (Barbell)",
    ]);
  });

  it("prefills a new Push Day from the last time each exercise was done", () => {
    const push = seed.templates.find((t) => t.name === "Push Day")!;
    const started = buildWorkoutFromTemplate(push, seed.workouts, NOW, "live");
    const pec = started.exercises[0]!;
    const dumbbellBench = started.exercises[2]!;
    expect(nameOf(pec.exerciseId)).toBe("Pec Deck (Machine)");
    expect(pec.sets.map((s) => [s.kg, s.reps])).toEqual([
      [30, 12],
      [35, 12],
      [40, 12],
    ]);
    expect(pec.sets.every((s) => !s.completed)).toBe(true);
    expect(dumbbellBench.sets.map((s) => [s.kg, s.reps])).toEqual([
      [16, 8],
      [20, 8],
      [22, 8],
    ]);
    expect(previousCompletedSets(dumbbellBench.exerciseId, NOW, seed.workouts)?.at(-1)).toEqual({
      kg: 24,
      reps: 8,
    });
  });

  it("keeps every seed exercise id inside the library", () => {
    const ids = new Set(seed.exercises.map((e) => e.id));
    for (const template of seed.templates) {
      for (const ex of template.exercises) expect(ids.has(ex.exerciseId)).toBe(true);
    }
    for (const session of seed.workouts) {
      for (const ex of session.exercises) expect(ids.has(ex.exerciseId)).toBe(true);
    }
  });
});

describe("workout editing helpers", () => {
  it("adds a set by copying the previous load", () => {
    const next = addedSet([{ id: "1", kg: 40, reps: 8, completed: true }], "2");
    expect(next).toMatchObject({ id: "2", kg: 40, reps: 8, completed: false });
  });

  it("prefills later sets from the last known previous weight", () => {
    const sets = makeSets(3, 50, 5, [{ kg: 40, reps: 5 }], ["a", "b", "c"]);
    expect(sets.map((s) => [s.kg, s.reps])).toEqual([
      [40, 5],
      [40, 5],
      [40, 5],
    ]);
  });

  it("uses the template target when there is no history at all", () => {
    const sets = makeSets(2, 50, 5, null, ["a", "b"]);
    expect(sets.map((s) => [s.kg, s.reps])).toEqual([
      [50, 5],
      [50, 5],
    ]);
  });

  it("moves an item up and ignores the ends", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });

  it("copies a template onto fresh ids", () => {
    const copy = duplicateTemplate(seed.templates[0]!, NOW, seed.templates.map((t) => t.name));
    expect(copy.id).not.toBe(seed.templates[0]!.id);
    expect(copy.name).toBe("Push Day copy");
    expect(copy.exercises.map((e) => e.id)).not.toEqual(seed.templates[0]!.exercises.map((e) => e.id));
    const again = duplicateTemplate(seed.templates[0]!, NOW, [...seed.templates.map((t) => t.name), copy.name]);
    expect(again.name).toBe("Push Day copy 2");
  });
});

describe("rest timer", () => {
  it("clamps a shortened rest at now and extends a finished rest from now", () => {
    const now = 10_000;
    expect(shiftRestEnd(now + 30_000, now, -15)).toBe(now + 15_000);
    expect(shiftRestEnd(now + 5_000, now, -15)).toBe(now);
    expect(shiftRestEnd(now - 1_000, now, 15)).toBe(now + 15_000);
    expect(restRemaining(now - 50, now)).toBe(0);
  });
});

describe("backup and filters", () => {
  it("rejects a bad file and round-trips a valid one", () => {
    expect(parseBackup("{").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ version: 2 })).ok).toBe(false);
    const raw = JSON.stringify({
      version: 1,
      exportedAt: "2026-12-02T00:00:00.000Z",
      exercises: seed.exercises.slice(0, 1),
      templates: seed.templates.slice(0, 1),
      workouts: [],
      settings: { sheetUrl: "https://script.google.com/macros/s/abc/exec", sound: false },
    });
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.exercises).toHaveLength(1);
      expect(parsed.data.settings.sheetUrl).toContain("/exec");
      expect(parsed.data.settings.wakeLock).toBe(true);
    }
  });

  it("filters the library by search, body part and category", () => {
    const rows = filterExercises(seed.exercises, "row", "Back", "Barbell");
    expect(rows.map((e) => e.name)).toContain("Bent Over Row (Barbell)");
    expect(rows.every((e) => e.bodyPart === "Back" && e.category === "Barbell")).toBe(true);
  });

  it("accepts only Apps Script exec URLs", () => {
    expect(isAppsScriptUrl("https://script.google.com/macros/s/ABC/exec")).toBe(true);
    expect(isAppsScriptUrl("https://script.google.com/macros/s/ABC/dev")).toBe(false);
    expect(isAppsScriptUrl("https://example.com/macros/s/ABC/exec")).toBe(false);
  });

  it("formats the sheet date in local time and lists exercise history newest first", () => {
    const ts = localTs(2026, 11, 30, 6, 30);
    expect(formatSheetDate(ts)).toBe("2026-11-30 06:30");
    const history = exerciseHistory(
      seed.exercises.find((e) => e.name === "Lat Pulldown (Cable)")!.id,
      seed.workouts,
    );
    expect(formatDay(history[0]!.at)).toBe("Monday, 30 Nov");
    expect(history[0]!.at).toBeGreaterThan(history[1]!.at);
  });
});
