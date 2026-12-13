import { describe, expect, it } from "vitest";
import { DATA_VERSION } from "./coach";
import { buildWorkoutFromTemplate, defaultSettings } from "./logic";
import { migrateAppState } from "./migrate";
import { buildSeed } from "./seed";
import { localTs } from "./format";
import type { OutboxItem } from "./types";

const NOW = localTs(2026, 12, 2, 18, 0);

describe("coach template migration", () => {
  it("archives the original three plans, adds the four coach templates, and keeps workouts", () => {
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
    expect(active).toEqual(["Upper Full", "Lower Full", "Upper Short", "Lower Short"]);
    expect(first.state.exercises.some((e) => e.name === "Incline Smith Press")).toBe(true);
    expect(first.state.exercises.some((e) => e.name === "Seated Leg Curl")).toBe(true);
    expect(first.state.workouts.map((w) => w.id)).toEqual(workoutIds);
    expect(first.state.workouts[0]!.exercises[0]!.sets[0]!.setType).toBe("failure");
    expect(first.state.workouts[0]!.exercises[0]!.sets[1]!.setType).toBe("normal");
    expect(first.state.workouts.every((w) => w.finishedAt == null || typeof w.durationMin === "number")).toBe(true);
    expect(first.state.outbox.some((item) => item.id === "templates")).toBe(true);

    const upper = first.state.templates.find((t) => t.name === "Upper Full")!;
    const press = upper.exercises[0]!;
    expect(first.state.exercises.find((e) => e.id === press.exerciseId)?.name).toBe("Incline Smith Press");
    expect(press.repsTarget).toBe("8-10");
    expect(press.lastSetToFailure).toBe(true);
    expect(press.notes).toMatch(/Last set to failure/);
    const pulldown = upper.exercises[1]!;
    expect(first.state.exercises.find((e) => e.id === pulldown.exerciseId)?.name).toBe("Lat Pulldown (Cable)");

    const started = buildWorkoutFromTemplate(upper, first.state.workouts, NOW, "live");
    expect(started.startedAt).toBe(NOW);
    expect(started.finishedAt).toBeNull();
    const sets = started.exercises[0]!.sets;
    expect(sets).toHaveLength(4);
    expect(sets.filter((set) => set.setType === "failure").map((set) => sets.indexOf(set))).toEqual([3]);
    expect(sets.filter((set) => set.setType === "normal")).toHaveLength(3);
    expect(sets.every((set) => set.repsTarget === "8-10")).toBe(true);

    const again = migrateAppState(first.state, NOW + 1000);
    expect(again.changed).toBe(false);
    expect(again.state.templates.filter((t) => t.name === "Upper Full")).toHaveLength(1);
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

  it("moves the Incline Smith Press default from 50 to 40 kg only where it is still 50", () => {
    const seed = buildSeed();
    const templates = seed.templates.map((t) => ({
      ...t,
      exercises: t.exercises.map((row) => ({ ...row })),
    }));
    const smithId = seed.exercises.find((e) => e.name === "Incline Smith Press")!.id;
    const full = templates.find((t) => t.id === "tpl-upper-full")!;
    const short = templates.find((t) => t.id === "tpl-upper-short")!;
    full.exercises.find((r) => r.exerciseId === smithId)!.weightKg = 50;
    short.exercises.find((r) => r.exerciseId === smithId)!.weightKg = 47.5; // his own edit stays
    const result = migrateAppState(
      { exercises: seed.exercises, templates, workouts: [], settings: { ...defaultSettings(), dataVersion: 4 }, outbox: [] as OutboxItem[], bodyWeights: [] },
      NOW,
    );
    const after = (id: string) => result.state.templates.find((t) => t.id === id)!.exercises.find((r) => r.exerciseId === smithId)!.weightKg;
    expect(after("tpl-upper-full")).toBe(40);
    expect(after("tpl-upper-short")).toBe(47.5);
    expect(result.state.outbox.some((item) => item.id === "templates")).toBe(true);
    expect(result.state.settings.dataVersion).toBe(DATA_VERSION);
  });

  it("keeps reordered templates, rides, and body weight on the v6 bump", () => {
    const seed = buildSeed();
    const upper = seed.templates.find((template) => template.id === "tpl-upper-full")!;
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
    expect(result.state.templates.find((template) => template.id === "tpl-upper-full")!.exercises.map((exercise) => exercise.id)).toEqual(
      reordered.exercises.map((exercise) => exercise.id),
    );
    expect(result.state.workouts.map((workout) => workout.id)).toEqual(state.workouts.map((workout) => workout.id));
    expect(result.state.workouts.find((workout) => workout.id === "ride-1")?.ride).toEqual(ride.ride);
    expect(result.state.bodyWeights).toEqual(bodyWeights);
    const again = migrateAppState(result.state, NOW + 1);
    expect(again.changed).toBe(false);
  });
});
