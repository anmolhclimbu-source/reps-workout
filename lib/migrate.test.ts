import { describe, expect, it } from "vitest";
import { DATA_VERSION } from "./coach";
import { buildWorkoutFromTemplate, defaultSettings, newId } from "./logic";
import { migrateAppState } from "./migrate";
import { buildSeed } from "./seed";
import { localTs } from "./format";
import type { OutboxItem, Template, Workout } from "./types";

const NOW = localTs(2026, 12, 2, 18, 0);

function names(state: { exercises: { id: string; name: string }[] }, template: Template): string[] {
  return template.exercises.map((row) => state.exercises.find((e) => e.id === row.exerciseId)?.name ?? row.exerciseId);
}

describe("coach template migration", () => {
  it("archives the original three plans, adds the four coach templates, and keeps workouts", () => {
    const seed = buildSeed();
    const original = {
      exercises: seed.exercises.filter(
        (e) => e.name !== "Incline Smith Press" && e.name !== "Seated Leg Curl" && e.name !== "Iso-Lateral Incline Press",
      ),
      templates: seed.templates
        .filter((t) => !t.name.startsWith("Upper") && !t.name.startsWith("Lower"))
        .map((t) => ({ ...t, archived: false })),
      workouts: seed.workouts.map((w) => ({ ...w, durationMin: undefined })),
      settings: { ...defaultSettings(), dataVersion: 0 },
      outbox: [] as OutboxItem[],
    };
    const workoutIds = original.workouts.map((w) => w.id);

    const first = migrateAppState(original, NOW);
    expect(first.changed).toBe(true);
    expect(first.state.settings.dataVersion).toBe(DATA_VERSION);
    expect(first.state.templates.filter((t) => t.archived).map((t) => t.name).sort()).toEqual([
      "Legs And Abs",
      "Pull Day",
      "Push Day",
    ]);
    const active = first.state.templates.filter((t) => !t.archived).map((t) => t.name);
    expect(active).toEqual(["Upper Full", "Lower Full", "Upper Short", "Lower Short"]);
    expect(first.state.exercises.some((e) => e.name === "Incline Smith Press")).toBe(true);
    expect(first.state.exercises.some((e) => e.name === "Iso-Lateral Incline Press")).toBe(true);
    expect(first.state.exercises.some((e) => e.name === "Seated Leg Curl")).toBe(true);
    expect(first.state.workouts.map((w) => w.id)).toEqual(workoutIds);
    expect(first.state.workouts.every((w) => w.finishedAt == null || typeof w.durationMin === "number")).toBe(true);
    expect(first.state.outbox.some((item) => item.id === "templates")).toBe(true);
    expect(first.state.outbox.some((item) => item.id === "exercises")).toBe(true);

    const upper = first.state.templates.find((t) => t.name === "Upper Full")!;
    expect(names(first.state, upper)).toEqual([
      "Bench Press (Barbell)",
      "Iso-Lateral Incline Press",
      "Lat Pulldown (Cable)",
      "Seated Row (Cable)",
      "Lateral Raise (Cable)",
      "Face Pull (Cable)",
      "Bicep Curl (Barbell)",
      "Triceps Extension (Cable)",
    ]);
    const bench = upper.exercises[0]!;
    expect(bench.sets).toBe(3);
    expect(bench.repsTarget).toBe("6-8");
    expect(bench.weightKg).toBe(65);
    expect(bench.lastSetToFailure).toBe(true);
    expect(bench.notes).toBe("Last set to failure only, with a spotter.");
    const incline = upper.exercises[1]!;
    expect(incline.sets).toBe(3);
    expect(incline.repsTarget).toBe("8-10");
    expect(incline.weightKg).toBe(10);
    expect(incline.notes).toMatch(/10 kg plate per side/);
    expect(upper.exercises.some((row) => first.state.exercises.find((e) => e.id === row.exerciseId)?.name === "Chest Press (Machine)")).toBe(
      false,
    );

    const started = buildWorkoutFromTemplate(upper, first.state.workouts, NOW, "live");
    expect(started.startedAt).toBe(NOW);
    expect(started.finishedAt).toBeNull();
    const sets = started.exercises[0]!.sets;
    expect(sets).toHaveLength(3);
    expect(sets.filter((set) => set.toFailure).map((set) => sets.indexOf(set))).toEqual([2]);
    expect(sets.every((set) => set.repsTarget === "6-8")).toBe(true);

    const short = first.state.templates.find((t) => t.name === "Upper Short")!;
    expect(names(first.state, short)[0]).toBe("Iso-Lateral Incline Press");
    expect(short.exercises[0]!.weightKg).toBe(10);
    expect(short.exercises[0]!.notes).toMatch(/Hard stop 21:30/);

    const again = migrateAppState(first.state, NOW + 1000);
    expect(again.changed).toBe(false);
    expect(again.state.templates.filter((t) => t.name === "Upper Full")).toHaveLength(1);
  });

  it("refreshes built-in Upper Full and Upper Short on a phone that already has version 1, without touching history", () => {
    const seed = buildSeed();
    const exerciseId = (name: string) => seed.exercises.find((e) => e.name === name)!.id;
    const oldUpper: Template = {
      id: "tpl-upper-full",
      name: "Upper Full",
      createdAt: NOW - 10_000,
      updatedAt: NOW - 10_000,
      position: 0,
      archived: false,
      exercises: [
        { id: "tpl-upper-full-e0", exerciseId: exerciseId("Incline Smith Press"), sets: 4, reps: 8, repsTarget: "8-10", lastSetToFailure: true, weightKg: 50, restS: 90, notes: "Bench ~30 deg Last set to failure." },
        { id: "tpl-upper-full-e1", exerciseId: exerciseId("Lat Pulldown (Cable)"), sets: 3, reps: 10, repsTarget: "10-12", lastSetToFailure: true, weightKg: 54, restS: 90, notes: "Straps if grip fails; machine jumps 54->61 Last set to failure." },
        { id: "tpl-upper-full-e2", exerciseId: exerciseId("Chest Press (Machine)"), sets: 3, reps: 7, repsTarget: "7-8", lastSetToFailure: true, weightKg: 50, restS: 90, notes: "Neutral grip for wrists Last set to failure." },
        { id: "tpl-upper-full-e3", exerciseId: exerciseId("Seated Row (Cable)"), sets: 3, reps: 10, repsTarget: "10", lastSetToFailure: true, weightKg: 50, restS: 90, notes: "Straps ok; 1s squeeze Last set to failure." },
        { id: "tpl-upper-full-e4", exerciseId: exerciseId("Lateral Raise (Cable)"), sets: 3, reps: 13, repsTarget: "13-15", lastSetToFailure: true, weightKg: 6.25, restS: 60, notes: "Next jump 8.75 Last set to failure." },
        { id: "tpl-upper-full-e5", exerciseId: exerciseId("Face Pull (Cable)"), sets: 2, reps: 15, repsTarget: "15", lastSetToFailure: true, weightKg: 13.75, restS: 60, notes: "Last set to failure." },
        { id: "tpl-upper-full-e6", exerciseId: exerciseId("Bicep Curl (Barbell)"), sets: 2, reps: 8, repsTarget: "8-10", lastSetToFailure: true, weightKg: 30, restS: 60, notes: "Last set to failure." },
        { id: "tpl-upper-full-e7", exerciseId: exerciseId("Triceps Extension (Cable)"), sets: 2, reps: 10, repsTarget: "10-12", lastSetToFailure: true, weightKg: 31.25, restS: 60, notes: "Last set to failure." },
      ],
    };
    const oldShort: Template = {
      id: "tpl-upper-short",
      name: "Upper Short",
      createdAt: NOW - 10_000,
      updatedAt: NOW - 10_000,
      position: 2,
      archived: false,
      exercises: [
        { id: "tpl-upper-short-e0", exerciseId: exerciseId("Incline Smith Press"), sets: 3, reps: 8, repsTarget: "8-10", lastSetToFailure: true, weightKg: 50, restS: 90, notes: "Hard stop 21:30 Last set to failure." },
        { id: "tpl-upper-short-e1", exerciseId: exerciseId("Lat Pulldown (Cable)"), sets: 3, reps: 10, repsTarget: "10-12", lastSetToFailure: true, weightKg: 54, restS: 90, notes: "Straps Last set to failure." },
        { id: "tpl-upper-short-e2", exerciseId: exerciseId("Seated Row (Cable)"), sets: 2, reps: 10, repsTarget: "10", lastSetToFailure: true, weightKg: 50, restS: 90, notes: "Last set to failure." },
        { id: "tpl-upper-short-e3", exerciseId: exerciseId("Lateral Raise (Cable)"), sets: 2, reps: 13, repsTarget: "13-15", lastSetToFailure: true, weightKg: 6.25, restS: 60, notes: "Last set to failure." },
      ],
    };
    const lowerFull = seed.templates.find((t) => t.name === "Lower Full")!;
    const lowerShort = seed.templates.find((t) => t.name === "Lower Short")!;
    const history: Workout = {
      id: "wo-keep-me",
      name: "Upper Full",
      templateId: "tpl-upper-full",
      startedAt: NOW - 86_400_000,
      finishedAt: NOW - 86_400_000 + 3_600_000,
      durationMin: 60,
      exercises: [
        {
          id: newId(),
          exerciseId: exerciseId("Incline Smith Press"),
          restS: 90,
          notes: "from history",
          sets: [{ id: newId(), kg: 50, reps: 8, completed: true }],
        },
        {
          id: newId(),
          exerciseId: exerciseId("Chest Press (Machine)"),
          restS: 90,
          notes: "",
          sets: [{ id: newId(), kg: 50, reps: 7, completed: true }],
        },
      ],
      rest: null,
    };
    const before = {
      exercises: seed.exercises.filter((e) => e.name !== "Iso-Lateral Incline Press"),
      templates: [
        oldUpper,
        lowerFull,
        oldShort,
        lowerShort,
        ...seed.templates.filter((t) => t.archived),
      ],
      workouts: [history],
      settings: { ...defaultSettings(), dataVersion: 1 },
      outbox: [] as OutboxItem[],
    };
    const lowerBefore = structuredClone(lowerFull);

    const result = migrateAppState(before, NOW);
    expect(result.changed).toBe(true);
    expect(result.state.settings.dataVersion).toBe(2);
    expect(result.state.templates.filter((t) => t.name === "Upper Full")).toHaveLength(1);
    expect(result.state.templates.filter((t) => t.name === "Upper Short")).toHaveLength(1);

    const upper = result.state.templates.find((t) => t.name === "Upper Full")!;
    expect(upper.id).toBe("tpl-upper-full");
    expect(upper.createdAt).toBe(oldUpper.createdAt);
    expect(upper.updatedAt).toBe(NOW);
    expect(names(result.state, upper)).toEqual([
      "Bench Press (Barbell)",
      "Iso-Lateral Incline Press",
      "Lat Pulldown (Cable)",
      "Seated Row (Cable)",
      "Lateral Raise (Cable)",
      "Face Pull (Cable)",
      "Bicep Curl (Barbell)",
      "Triceps Extension (Cable)",
    ]);
    expect(upper.exercises[3]!.weightKg).toBe(52.5);
    expect(upper.exercises[4]!.weightKg).toBe(5);
    expect(upper.exercises[4]!.repsTarget).toBe("15");

    const short = result.state.templates.find((t) => t.name === "Upper Short")!;
    expect(short.id).toBe("tpl-upper-short");
    expect(names(result.state, short)).toEqual([
      "Iso-Lateral Incline Press",
      "Lat Pulldown (Cable)",
      "Seated Row (Cable)",
      "Lateral Raise (Cable)",
    ]);
    expect(short.exercises[2]!.weightKg).toBe(50);
    expect(short.exercises[3]!.weightKg).toBe(6.25);

    expect(result.state.templates.find((t) => t.name === "Lower Full")).toEqual(lowerBefore);
    expect(result.state.workouts).toEqual([history]);
    expect(result.state.exercises.some((e) => e.name === "Iso-Lateral Incline Press")).toBe(true);

    const again = migrateAppState(result.state, NOW + 1000);
    expect(again.changed).toBe(false);
    expect(again.state.workouts).toEqual([history]);
  });
});
