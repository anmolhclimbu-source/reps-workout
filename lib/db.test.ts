import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteWorkout, loadState, putWorkout, replaceAll, resetDbForTests, useTestDatabase } from "./db";
import { DATA_VERSION } from "./coach";
import { defaultSettings } from "./logic";
import { buildSeed } from "./seed";

let testDb = 0;
beforeEach(async () => {
  await resetDbForTests();
  testDb += 1;
  useTestDatabase(`reps-test-${testDb}`);
});

describe("indexedDB", () => {
  it("seeds the library, three templates and history on an empty phone", async () => {
    const state = await loadState();
    expect(state.exercises.length).toBeGreaterThan(80);
    const active = state.templates.filter((t) => !t.archived).sort((a, b) => a.position - b.position);
    expect(active.map((t) => t.name)).toEqual(["Upper Full", "Lower Full", "Upper Short", "Lower Short"]);
    expect(state.templates.filter((t) => t.archived).map((t) => t.name).sort()).toEqual([
      "Legs And Abs",
      "Pull Day",
      "Push Day",
    ]);
    expect(state.settings.dataVersion).toBe(4);
    expect(state.workouts.some((w) => w.id === "wo-2026-11-30")).toBe(true);
    expect(state.bodyWeights.map((e) => [e.kg, e.inClothes])).toEqual([
      [80.2, true],
      [79.9, true],
    ]);
    expect(state.settings.targetWeightKg).toBe(72);
    const again = await loadState();
    expect(again.workouts).toHaveLength(state.workouts.length);
    expect(again.exercises).toHaveLength(state.exercises.length);
  });

  it("saves a finished workout and can delete it", async () => {
    await loadState();
    const workout = buildSeed().workouts[0]!;
    workout.id = "wo-extra";
    workout.name = "Extra";
    await putWorkout(workout);
    const state = await loadState();
    expect(state.workouts.some((w) => w.id === "wo-extra")).toBe(true);
    await deleteWorkout("wo-extra");
    const after = await loadState();
    expect(after.workouts.some((w) => w.id === "wo-extra")).toBe(false);
  });

  it("replaces everything on import and keeps the sheet URL", async () => {
    await loadState();
    const seed = buildSeed();
    await replaceAll({
      version: 1,
      exportedAt: "2026-12-02T00:00:00.000Z",
      exercises: seed.exercises.slice(0, 2),
      templates: [],
      workouts: [],
      settings: { ...defaultSettings(), dataVersion: DATA_VERSION, sheetUrl: "https://script.google.com/macros/s/abc/exec" },
    });
    const state = await loadState();
    expect(state.exercises).toHaveLength(2);
    expect(state.templates).toHaveLength(0);
    expect(state.workouts).toHaveLength(0);
    expect(state.settings.sheetUrl).toContain("/exec");
    expect(state.settings.sound).toBe(true);
  });
});
