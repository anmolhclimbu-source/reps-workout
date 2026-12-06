import { describe, expect, it } from "vitest";
import { formatSheetDate } from "./format";
import { applyRemoteExercises, applyRemoteTemplates, exercisesToRows, mergeHeaders, retainArchivedTemplates, templatesToRows, workoutToRows } from "./sheet";
import { buildSeed } from "./seed";
import type { Exercise, Template } from "./types";

const seed = buildSeed();
const nameOf = (id: string) => seed.exercises.find((e) => e.id === id)?.name ?? "";

describe("sheet rows", () => {
  it("writes template exercises in order with the documented columns", () => {
    const pushTemplate = seed.templates.find((t) => t.name === "Push Day")!;
    const rows = templatesToRows([{ ...pushTemplate, archived: false }, ...seed.templates.filter((t) => !t.archived)], nameOf);
    const push = rows.filter((r) => r.template_name === "Push Day");
    expect(push.map((r) => r.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(push[0]).toMatchObject({
      exercise: "Pec Deck (Machine)",
      sets: 3,
      reps: "12",
      weight_kg: 40,
      rest_s: 90,
    });
    expect(push[1]!.notes).toMatch(/Pause/);
    expect(Object.keys(rows[0]!).sort()).toEqual(
      ["exercise", "notes", "order", "reps", "rest_s", "sets", "template_name", "weight_kg"].sort(),
    );
  });

  it("writes one row per completed set and skips a set that was not ticked", () => {
    const workout = structuredClone(seed.workouts.find((w) => w.id === "wo-2026-11-30")!);
    workout.exercises[0]!.sets[0]!.completed = false;
    const rows = workoutToRows(workout, nameOf);
    const incline = rows.filter((r) => r.exercise === "Incline Bench Press (Barbell)");
    expect(incline.map((r) => r.set_no)).toEqual([2, 3, 4]);
    expect(incline.every((r) => r.completed === "TRUE" && r.set_type === "normal")).toBe(true);
    expect(incline[0]).toMatchObject({
      workout_id: "wo-2026-11-30",
      template_name: "Morning Workout",
      duration_min: 121,
      date: "2026-11-30 06:30",
      start_time: "2026-11-30 06:30",
      end_time: formatSheetDate(workout.finishedAt!),
    });
    expect(Object.keys(rows[0]!).sort()).toEqual(
      ["completed", "date", "duration_min", "end_time", "exercise", "kg", "reps", "rir", "rpe", "set_no", "set_type", "start_time", "template_name", "workout_id"].sort(),
    );
  });

  it("keeps phone templates when the sheet tab is empty", () => {
    const applied = applyRemoteTemplates(seed.templates, [], seed.exercises, 1);
    expect(applied.uploadTemplates).toBe(true);
    expect(applied.templates).toBe(seed.templates);
  });

  it("replaces templates from the sheet, keeps the id when the name matches, and preserves updatedAt if nothing changed", () => {
    const rows = templatesToRows(seed.templates.map((t) => ({ ...t, archived: false })), nameOf);
    const applied = applyRemoteTemplates(seed.templates, rows, seed.exercises, 9_999);
    const push = applied.templates.find((t) => t.name === "Push Day")!;
    expect(push.id).toBe("tpl-push");
    expect(push.updatedAt).toBe(seed.templates[0]!.updatedAt);
    expect(push.exercises[0]!.id).toBe(seed.templates[0]!.exercises[0]!.id);
    expect(applied.uploadTemplates).toBe(false);
  });

  it("bumps updatedAt and creates a custom exercise when the assistant edits a row", () => {
    const rows = templatesToRows([{ ...seed.templates[0]!, archived: false }], nameOf);
    rows[0] = { ...rows[0]!, weight_kg: 42.5 };
    rows.push({
      template_name: "Push Day",
      order: 8,
      exercise: "Landmine Press",
      sets: 3,
      reps: 8,
      weight_kg: 20,
      rest_s: 90,
      notes: "Assistant added this",
    });
    const applied = applyRemoteTemplates(seed.templates, rows, seed.exercises, 50_000);
    const push = applied.templates.find((t) => t.name === "Push Day")!;
    expect(push.id).toBe("tpl-push");
    expect(push.updatedAt).toBe(50_000);
    expect(push.exercises.at(-1)!.notes).toBe("Assistant added this");
    const created = applied.exercises.find((e) => e.name === "Landmine Press");
    expect(created).toMatchObject({ custom: true, category: "Other", bodyPart: "Full Body" });
  });

  it("does not let the sheet rewrite a built-in exercise, and does update a custom one", () => {
    const custom: Exercise = {
      id: "ex-landmine-press",
      name: "Landmine Press",
      bodyPart: "Full Body",
      category: "Other",
      custom: true,
    };
    const next = applyRemoteExercises(
      [...seed.exercises, custom],
      [
        { name: "Bench Press (Barbell)", body_part: "Legs", category: "Machine", is_custom: "FALSE" },
        { name: "Landmine Press", body_part: "Shoulders", category: "Barbell", is_custom: "TRUE" },
        { name: "Sled Push", body_part: "Legs", category: "Other", is_custom: "TRUE" },
      ],
    );
    expect(next.find((e) => e.name === "Bench Press (Barbell)")).toMatchObject({
      bodyPart: "Chest",
      category: "Barbell",
      custom: false,
    });
    expect(next.find((e) => e.name === "Landmine Press")).toMatchObject({
      bodyPart: "Shoulders",
      category: "Barbell",
      custom: true,
    });
    expect(next.find((e) => e.name === "Sled Push")?.custom).toBe(true);
    expect(exercisesToRows(next).map((r) => r.name)).toEqual(["Landmine Press", "Sled Push"]);
  });

  it("sorts a template whose sheet rows arrive out of order", () => {
    const messy = [
      { template_name: "Arms", order: 2, exercise: "Hammer Curl (Dumbbell)", sets: 3, reps: 10, weight_kg: 12, rest_s: 60, notes: "" },
      { template_name: "Arms", order: 1, exercise: "Bicep Curl (Barbell)", sets: 3, reps: 8, weight_kg: 30, rest_s: 75, notes: "" },
    ];
    const applied = applyRemoteTemplates([], messy, seed.exercises, 10);
    expect(applied.templates[0]!.exercises.map((ex) => nameOf(ex.exerciseId))).toEqual([
      "Bicep Curl (Barbell)",
      "Hammer Curl (Dumbbell)",
    ]);
    const template: Template = applied.templates[0]!;
    expect(templatesToRows([template], (id) => nameOf(id))[0]!.exercise).toBe("Bicep Curl (Barbell)");
  });

  it("appends new workout columns without reordering existing headers", () => {
    expect(mergeHeaders(["workout_id", "date", "kg"], ["workout_id", "date", "kg", "start_time", "end_time"])).toEqual([
      "workout_id",
      "date",
      "kg",
      "start_time",
      "end_time",
    ]);
  });

  it("keeps archived templates when a pull replaces the active list", () => {
    const kept = retainArchivedTemplates(seed.templates, seed.templates.filter((t) => !t.archived));
    expect(kept.filter((t) => t.archived).map((t) => t.name).sort()).toEqual(["Legs And Abs", "Pull Day", "Push Day"]);
    expect(kept.filter((t) => !t.archived)).toHaveLength(4);
  });
});
