import "fake-indexeddb/auto";
import { openDB } from "idb";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteWorkout, loadState, putWorkout, replaceAll, replaceTemplates, resetDbForTests, useTestDatabase } from "./db";
import { DATA_VERSION } from "./coach";
import { defaultSettings } from "./logic";
import { reorderList } from "./reorder";
import { buildSeed } from "./seed";
import { formatWorkoutShare } from "./share";
import { restoreCoachTemplates } from "./templates";
import type { Template, Workout } from "./types";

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
    expect(active.map((t) => t.name)).toEqual([
      "Push Full",
      "Pull Full",
      "Legs Full",
      "Push Short",
      "Pull Short",
      "Legs Short",
    ]);
    expect(state.templates.find((t) => t.name === "Push Short")?.description).toMatch(/2 hard working sets/);
    expect(state.templates.find((t) => t.name === "Legs Short")?.exercises.at(-1)?.notes).toMatch(/Supersetted/);
    expect(state.templates.filter((t) => t.archived).map((t) => t.name).sort()).toEqual([
      "Legs And Abs",
      "Pull Day",
      "Push Day",
    ]);
    expect(state.settings.dataVersion).toBe(DATA_VERSION);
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

  it("keeps a reordered open workout across reload, history, and export", async () => {
    const state = await loadState();
    const source = state.workouts.find((workout) => !workout.ride && workout.exercises.length >= 3);
    expect(source).toBeTruthy();
    const reordered = reorderList(source!.exercises, source!.exercises.length - 1, 0);
    const open: Workout = {
      ...structuredClone(source!),
      id: "wo-live-order",
      finishedAt: null,
      rest: null,
      exercises: reordered,
    };
    await putWorkout(open);

    const loaded = await loadState();
    const saved = loaded.workouts.find((workout) => workout.id === "wo-live-order");
    expect(saved?.finishedAt).toBeNull();
    expect(saved?.exercises.map((exercise) => exercise.id)).toEqual(reordered.map((exercise) => exercise.id));

    await putWorkout({ ...saved!, finishedAt: saved!.startedAt + 60_000, durationMin: 1 });
    const history = (await loadState()).workouts.find((workout) => workout.id === "wo-live-order")!;
    expect(history.exercises.map((exercise) => exercise.exerciseId)).toEqual(reordered.map((exercise) => exercise.exerciseId));

    const names = new Map(state.exercises.map((exercise) => [exercise.id, exercise.name]));
    const share = formatWorkoutShare(history, (id) => names.get(id) ?? id);
    const first = names.get(reordered[0]!.exerciseId)!;
    const second = names.get(reordered[1]!.exerciseId)!;
    expect(share.indexOf(first)).toBeGreaterThanOrEqual(0);
    expect(share.indexOf(first)).toBeLessThan(share.indexOf(second));

    const exported = JSON.parse(
      JSON.stringify({ workouts: (await loadState()).workouts.filter((workout) => workout.id === "wo-live-order") }),
    ) as { workouts: Workout[] };
    expect(exported.workouts[0]!.exercises.map((exercise) => exercise.id)).toEqual(reordered.map((exercise) => exercise.id));
  });

  it("persists a created, edited, reordered, and deleted template", async () => {
    const state = await loadState();
    const custom: Template = {
      id: "tpl-custom",
      name: "Arms",
      createdAt: 1,
      updatedAt: 1,
      position: 20,
      exercises: [
        { id: "a", exerciseId: state.exercises[0]!.id, sets: 3, reps: 8, repsTarget: "8-10", weightKg: 12, restS: 60, notes: "slow" },
        { id: "b", exerciseId: state.exercises[1]!.id, sets: 2, reps: 10, weightKg: 14, restS: 90, notes: "" },
      ],
    };
    await replaceTemplates([...state.templates, custom]);
    let loaded = await loadState();
    expect(loaded.templates.find((template) => template.id === "tpl-custom")?.exercises.map((exercise) => exercise.id)).toEqual(["a", "b"]);

    const edited: Template = {
      ...custom,
      name: "Arms day",
      updatedAt: 2,
      exercises: [
        { ...custom.exercises[1]!, sets: 4, reps: 6, weightKg: 16, restS: 45, notes: "heavier" },
        custom.exercises[0]!,
      ],
    };
    await replaceTemplates(loaded.templates.map((template) => (template.id === custom.id ? edited : template)));
    loaded = await loadState();
    const saved = loaded.templates.find((template) => template.id === "tpl-custom")!;
    expect(saved.name).toBe("Arms day");
    expect(saved.exercises.map((exercise) => exercise.id)).toEqual(["b", "a"]);
    expect(saved.exercises[0]).toMatchObject({ sets: 4, reps: 6, weightKg: 16, restS: 45, notes: "heavier" });

    await replaceTemplates(loaded.templates.filter((template) => template.id !== "tpl-custom"));
    loaded = await loadState();
    expect(loaded.templates.some((template) => template.id === "tpl-custom")).toBe(false);
    expect(loaded.workouts).toHaveLength(state.workouts.length);
    expect(loaded.bodyWeights).toEqual(state.bodyWeights);
  });

  it("restores coach templates without dropping workouts, rides, or body weight", async () => {
    const state = await loadState();
    const ride: Workout = {
      id: "ride-keep",
      name: "Commute in",
      templateId: null,
      startedAt: 1_700_000_000_000,
      finishedAt: 1_700_000_100_000,
      exercises: [],
      rest: null,
      ride: { direction: "in", distanceKm: 8.4, movingS: 1935, kcal: 172, bodyKg: 79.9 },
    };
    await putWorkout(ride);
    const push = state.templates.find((template) => template.id === "tpl-push-short")!;
    await replaceTemplates(
      state.templates.map((template) =>
        template.id === push.id ? { ...template, description: "edited", exercises: [...template.exercises].reverse() } : template,
      ),
    );
    const loaded = await loadState();
    const restored = restoreCoachTemplates(loaded.exercises, loaded.templates, 9);
    expect(restored.changed).toBe(true);
    await replaceTemplates(restored.templates);
    const after = await loadState();
    expect(after.workouts.find((workout) => workout.id === "ride-keep")?.ride?.distanceKm).toBe(8.4);
    expect(after.bodyWeights).toEqual(state.bodyWeights);
    expect(after.workouts.filter((workout) => workout.id !== "ride-keep").map((workout) => workout.id).sort()).toEqual(
      state.workouts.map((workout) => workout.id).sort(),
    );
    const back = after.templates.find((template) => template.id === "tpl-push-short")!;
    expect(back.exercises.map((exercise) => exercise.exerciseId)).toEqual(push.exercises.map((exercise) => exercise.exerciseId));
    expect(back.description).toBe(push.description);
    expect(back.exercises[0]!.notes).toMatch(/1–2 RIR/);
    expect(after.templates.some((template) => template.id === "tpl-arms")).toBe(false);
  });

  it("upgrades a version 2 database without dropping workouts, rides, body weight, or exercise order", async () => {
    const name = `reps-test-${testDb}`;
    const seed = buildSeed();
    const legacy = await openDB(name, 2, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore("exercises", { keyPath: "id" });
          db.createObjectStore("templates", { keyPath: "id" });
          db.createObjectStore("workouts", { keyPath: "id" });
          db.createObjectStore("settings", { keyPath: "id" });
          db.createObjectStore("outbox", { keyPath: "id" });
        }
        if (oldVersion < 2 && !db.objectStoreNames.contains("bodyWeights")) {
          db.createObjectStore("bodyWeights", { keyPath: "id" });
        }
      },
    });
    const upper = seed.templates.find((template) => template.id === "tpl-push-full")!;
    const reordered = { ...upper, exercises: reorderList(upper.exercises, 0, upper.exercises.length - 1) };
    const ride: Workout = {
      ...seed.workouts[0]!,
      id: "ride-legacy",
      name: "Commute out",
      exercises: [],
      ride: { direction: "out", distanceKm: 9, movingS: 2000, kcal: 180, bodyKg: 80 },
    };
    const tx = legacy.transaction(["exercises", "templates", "workouts", "settings", "bodyWeights"], "readwrite");
    for (const exercise of seed.exercises) await tx.objectStore("exercises").put(exercise);
    for (const template of seed.templates.map((template) => (template.id === upper.id ? reordered : template))) {
      await tx.objectStore("templates").put(template);
    }
    for (const workout of seed.workouts) await tx.objectStore("workouts").put(workout);
    await tx.objectStore("workouts").put(ride);
    await tx.objectStore("settings").put({ ...defaultSettings(), dataVersion: 5, id: "app" });
    await tx.objectStore("bodyWeights").put({ id: "bw-1", kg: 79.5, recordedAt: 10, inClothes: true });
    await tx.done;
    legacy.close();

    const state = await loadState();
    expect(state.settings.dataVersion).toBe(DATA_VERSION);
    expect(state.workouts.find((workout) => workout.id === "ride-legacy")?.ride).toEqual(ride.ride);
    expect(state.bodyWeights).toEqual([{ id: "bw-1", kg: 79.5, recordedAt: 10, inClothes: true }]);
    expect(state.templates.find((template) => template.id === "tpl-push-full")!.exercises.map((exercise) => exercise.id)).toEqual(
      reordered.exercises.map((exercise) => exercise.id),
    );
    expect(state.workouts.filter((workout) => workout.id !== "ride-legacy").map((workout) => workout.id).sort()).toEqual(
      seed.workouts.map((workout) => workout.id).sort(),
    );
  });
});
