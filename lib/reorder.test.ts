import { describe, expect, it } from "vitest";
import { formatWorkoutShare } from "./share";
import { workoutToRows } from "./sheet";
import { clampDragDelta, dragShift, dropIndex, edgeScroll, pointerDeltaY, reorderList } from "./reorder";
import type { Workout } from "./types";

describe("reorderList", () => {
  it("moves an exercise to a new index without mutating the original list", () => {
    const items = ["bench", "row", "squat"];
    expect(reorderList(items, 2, 0)).toEqual(["squat", "bench", "row"]);
    expect(reorderList(items, 0, 2)).toEqual(["row", "squat", "bench"]);
    expect(items).toEqual(["bench", "row", "squat"]);
  });

  it("leaves the list alone when the drop is the same slot or out of range", () => {
    expect(reorderList(["a", "b"], 0, 0)).toEqual(["a", "b"]);
    expect(reorderList(["a", "b"], -1, 0)).toEqual(["a", "b"]);
    expect(reorderList(["a", "b"], 0, 4)).toEqual(["a", "b"]);
  });
});

describe("drag target", () => {
  const heights = [100, 80, 120];
  const gap = 12;

  it("stays put until the pointer passes the neighbour's midpoint", () => {
    expect(dropIndex(0, 0, heights, gap)).toBe(0);
    expect(dropIndex(0, 40, heights, gap)).toBe(0);
    expect(dropIndex(0, 200, heights, gap)).toBe(2);
    expect(dropIndex(2, -20, heights, gap)).toBe(2);
    expect(dropIndex(2, -200, heights, gap)).toBe(0);
  });

  it("scrolls faster as the finger gets closer to the screen edge", () => {
    expect(edgeScroll(400, 800)).toBe(0);
    expect(edgeScroll(0, 800)).toBeLessThan(edgeScroll(80, 800));
    expect(edgeScroll(80, 800)).toBeLessThan(0);
    expect(edgeScroll(720, 800)).toBeGreaterThan(0);
    expect(edgeScroll(790, 800)).toBeGreaterThan(edgeScroll(720, 800));
  });

  it("adds page scrolling into the drag distance", () => {
    expect(pointerDeltaY(200, 180, 400, 400)).toBe(20);
    expect(pointerDeltaY(180, 180, 520, 400)).toBe(120);
  });

  it("slides the rows between the start and the drop, and clamps the finger travel", () => {
    expect(dragShift(1, 0, 2, 100, gap)).toBe(-(100 + gap));
    expect(dragShift(2, 0, 2, 100, gap)).toBe(-(100 + gap));
    expect(dragShift(0, 0, 2, 100, gap)).toBe(0);
    expect(dragShift(0, 2, 0, 120, gap)).toBe(120 + gap);
    expect(dragShift(1, 2, 1, 120, gap)).toBe(120 + gap);
    expect(clampDragDelta(0, -40, heights, gap)).toBe(0);
    expect(clampDragDelta(0, 5000, heights, gap)).toBeLessThan(5000);
  });
});

describe("saved order", () => {
  const names: Record<string, string> = { bench: "Bench Press", row: "Seated Row", squat: "Squat" };
  const workout: Workout = {
    id: "wo-1",
    name: "Push",
    templateId: null,
    startedAt: Date.UTC(2026, 11, 13, 8, 0),
    finishedAt: Date.UTC(2026, 11, 13, 9, 0),
    exercises: [
      { id: "e-bench", exerciseId: "bench", restS: 90, notes: "", sets: [{ id: "s1", kg: 60, reps: 8, completed: true }] },
      { id: "e-row", exerciseId: "row", restS: 90, notes: "", sets: [{ id: "s2", kg: 50, reps: 10, completed: true }] },
      { id: "e-squat", exerciseId: "squat", restS: 120, notes: "", sets: [{ id: "s3", kg: 80, reps: 5, completed: true }] },
    ],
    rest: null,
  };

  it("keeps a reordered workout in the share text and the sheet rows", () => {
    const moved = { ...workout, exercises: reorderList(workout.exercises, 2, 0) };
    expect(moved.exercises.map((exercise) => exercise.id)).toEqual(["e-squat", "e-bench", "e-row"]);
    const share = formatWorkoutShare(moved, (id) => names[id] ?? id);
    expect(share.indexOf("Squat")).toBeLessThan(share.indexOf("Bench Press"));
    expect(share.indexOf("Bench Press")).toBeLessThan(share.indexOf("Seated Row"));
    const rows = workoutToRows(moved, (id) => names[id] ?? id);
    expect(rows.map((row) => row.exercise)).toEqual(["Squat", "Bench Press", "Seated Row"]);
  });
});
