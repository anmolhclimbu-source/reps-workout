import { describe, expect, it } from "vitest";
import { DATA_VERSION } from "./coach";
import { buildWorkoutFromTemplate, defaultSettings } from "./logic";
import { migrateAppState } from "./migrate";
import { buildSeed } from "./seed";
import { localTs } from "./format";
import type { OutboxItem } from "./types";

const NOW = localTs(2026, 12, 2, 18, 0);

describe("coach template migration", () => {
  it("archives the original three plans, adds the six PPL templates, and keeps workouts", () => {
    const seed = buildSeed();
    const original = {
      exercises: seed.exercises.filter((e) => e.name !== "Incline Smith Press" && e.name !== "Seated Leg Curl"),
      templates: seed.templates
        .filter((t) => !t.name.startsWith("Upper") && !t.name.startsWith("Lower"))
        .map((t) => ({ ...t, archived: false })),
      workouts: seed.workouts.map((w) => ({ ...w, durationMin: undefined })),
      settings: { ...defaultSettings(), dataVersion: 0 },
      outbox: [] as OutboxItem[],
    };
    const workoutIds = original.workouts.map((w) => w.id);

    original.workouts[0]!.exercises[0]!.sets[0] = {
      ...original.workouts[0]!.exercises[0]!.sets[0]!,
      toFailure: true,
    };
    const first = migrateAppState(original, NOW);
    expect(first.changed).toBe(true);
    expect(first.state.settings.dataVersion).toBe(DATA_VERSION);
    expect(first.state.templates.filter((t) => t.archived).map((t) => t.name).sort()).toEqual([
      "Legs And Abs",
      "Pull Day",
      "Push Day",
    ]);
    const active = first.state.templates.filter((t) => !t.archived).map((t) => t.name);
    expect(active).toEqual(["Push Full", "Pull Full", "Legs Full", "Push Short", "Pull Short", "Legs Short"]);
    expect(first.state.exercises.some((e) => e.name === "Incline Smith Press")).toBe(true);
    expect(first.state.exercises.some((e) => e.name === "Seated Leg Curl")).toBe(true);
    expect(first.state.exercises.some((e) => e.name === "Captain's Chair Leg Raise")).toBe(true);
    expect(first.state.workouts.map((w) => w.id)).toEqual(workoutIds);
    expect(first.state.workouts[0]!.exercises[0]!.sets[0]!.setType).toBe("failure");
    expect(first.state.workouts[0]!.exercises[0]!.sets[1]!.setType).toBe("normal");
    expect(first.state.workouts.every((w) => w.finishedAt == null || typeof w.durationMin === "number")).toBe(true);
    expect(first.state.outbox.some((item) => item.id === "templates")).toBe(true);

    const push = first.state.templates.find((t) => t.name === "Push Full")!;
    const press = push.exercises[0]!;
    expect(first.state.exercises.find((e) => e.id === press.exerciseId)?.name).toBe("Incline Smith Press");
    expect(press.repsTarget).toBe("8-10");
    expect(press.weightKg).toBe(55);
    expect(press.sets).toBe(3);
    expect(press.lastSetToFailure).toBe(false);
    const pull = first.state.templates.find((t) => t.name === "Pull Full")!;
    expect(first.state.exercises.find((e) => e.id === pull.exercises[0]!.exerciseId)?.name).toBe("Lat Pulldown (Cable)");
    const pushShort = first.state.templates.find((t) => t.name === "Push Short")!;
    expect(pushShort.description).toMatch(/2 hard working sets/);
    expect(pushShort.exercises.map((exercise) => exercise.notes)).toEqual([
      "Set 1: 1–2 RIR, Set 2: Failure (DB swap 22 kg each)",
      "Both sets to failure",
      "Both sets to failure",
      "Both sets to failure",
    ]);

    const started = buildWorkoutFromTemplate(push, first.state.workouts, NOW, "live", first.state.exercises);
    expect(started.startedAt).toBe(NOW);
    expect(started.finishedAt).toBeNull();
    const sets = started.exercises[0]!.sets;
    expect(sets).toHaveLength(3);
    expect(sets.every((set) => set.repsTarget === "8-10")).toBe(true);

    const again = migrateAppState(first.state, NOW + 1000);
    expect(again.changed).toBe(false);
    expect(again.state.templates.filter((t) => t.name === "Push Full")).toHaveLength(1);
  });

  it("adds Coach's swap exercises for existing users and upgrades the custom Iso-Lateral Incline Press", () => {
    const seed = buildSeed();
    const state = {
      exercises: [
        ...seed.exercises.filter((e) => e.name !== "Couch stretch" && e.name !== "Iso-Lateral Incline Press"),
        { id: "my-iso", name: "Iso-Lateral Incline Press", bodyPart: "Chest" as const, category: "Other" as const, custom: true },
      ],
      templates: seed.templates,
      workouts: seed.workouts,
      settings: { ...defaultSettings(), dataVersion: 2 },
      outbox: [] as OutboxItem[],
    };
    const result = migrateAppState(state, NOW);
    expect(result.changed).toBe(true);
    expect(result.state.settings.dataVersion).toBe(DATA_VERSION);
    expect(result.state.exercises.some((e) => e.name === "Couch stretch")).toBe(true);
    const iso = result.state.exercises.filter((e) => e.name === "Iso-Lateral Incline Press");
    expect(iso).toHaveLength(1);
    expect(iso[0]).toMatchObject({ id: "my-iso", category: "Machine", bodyPart: "Chest" });
    const lower = result.state.exercises.map((e) => e.name.toLowerCase());
    expect(new Set(lower).size).toBe(lower.length);
    const again = migrateAppState(result.state, NOW + 1);
    expect(again.changed).toBe(false);
  });

  it("moves the Incline Smith Press default from 50 to 40 kg only where it is still 50, then retires Upper/Lower", () => {
    const seed = buildSeed();
    const smithId = seed.exercises.find((e) => e.name === "Incline Smith Press")!.id;
    const row = { id: "smith", exerciseId: smithId, sets: 4, reps: 8, repsTarget: "8-10", weightKg: 50, restS: 90, notes: "" };
    const templates = [
      { id: "tpl-upper-full", name: "Upper Full", createdAt: 1, updatedAt: 1, position: 0, archived: false, exercises: [{ ...row }] },
      { id: "tpl-upper-short", name: "Upper Short", createdAt: 1, updatedAt: 1, position: 1, archived: false, exercises: [{ ...row, id: "smith-short", weightKg: 47.5 }] },
    ];
    const result = migrateAppState(
      { exercises: seed.exercises, templates, workouts: [], settings: { ...defaultSettings(), dataVersion: 4 }, outbox: [] as OutboxItem[], bodyWeights: [] },
      NOW,
    );
    const after = (id: string) => result.state.templates.find((t) => t.id === id)!;
    expect(after("tpl-upper-full").archived).toBe(true);
    expect(after("tpl-upper-full").exercises[0]!.weightKg).toBe(40);
    expect(after("tpl-upper-short").exercises[0]!.weightKg).toBe(47.5);
    expect(result.state.templates.filter((t) => !t.archived).map((t) => t.name)).toEqual([
      "Push Full",
      "Pull Full",
      "Legs Full",
      "Push Short",
      "Pull Short",
      "Legs Short",
    ]);
    expect(result.state.outbox.some((item) => item.id === "templates")).toBe(true);
    expect(result.state.settings.dataVersion).toBe(DATA_VERSION);
  });

  it("keeps reordered templates, rides, and body weight on the v6 bump", () => {
    const seed = buildSeed();
    const upper = seed.templates.find((template) => template.id === "tpl-push-full")!;
    const reordered = { ...upper, exercises: [...upper.exercises].reverse() };
    const ride = {
      ...seed.workouts[0]!,
      id: "ride-1",
      exercises: [],
      ride: { direction: "out" as const, distanceKm: 9.2, movingS: 2100, kcal: 190, bodyKg: 79.4 },
    };
    const bodyWeights = [{ id: "bw", kg: 79.1, recordedAt: 3, inClothes: false }];
    const state = {
      exercises: seed.exercises,
      templates: seed.templates.map((template) => (template.id === upper.id ? reordered : template)),
      workouts: [...seed.workouts, ride],
      settings: { ...defaultSettings(), dataVersion: 5 },
      outbox: [] as OutboxItem[],
      bodyWeights,
    };
    const result = migrateAppState(state, NOW);
    expect(result.changed).toBe(true);
    expect(result.state.settings.dataVersion).toBe(DATA_VERSION);
    expect(result.state.templates.find((template) => template.id === "tpl-push-full")!.exercises.map((exercise) => exercise.id)).toEqual(
      reordered.exercises.map((exercise) => exercise.id),
    );
    expect(result.state.templates.find((template) => template.id === "tpl-push-short")?.description).toMatch(/hard stop 21:30/);
    expect(result.state.workouts.map((workout) => workout.id)).toEqual(state.workouts.map((workout) => workout.id));
    expect(result.state.workouts.find((workout) => workout.id === "ride-1")?.ride).toEqual(ride.ride);
    expect(result.state.bodyWeights).toEqual(bodyWeights);
    const again = migrateAppState(result.state, NOW + 1);
    expect(again.changed).toBe(false);
  });
});
