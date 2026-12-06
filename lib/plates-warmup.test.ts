import { describe, expect, it } from "vitest";
import { formatPlates, platesFor, usesPlates } from "./plates";
import { applyOverload, workingSetsForOverload } from "./overload";
import { firstWorkingKg, warmupLadder, withWarmupLadder } from "./warmup";
import type { WorkoutSet } from "./types";

describe("plate calculator", () => {
  it("splits a barbell total per side with a 20 kg bar", () => {
    expect(platesFor(60).perSide).toEqual([20]);
    expect(platesFor(100).perSide).toEqual([25, 15]);
    expect(platesFor(62.5).perSide).toEqual([20, 1.25]);
    expect(platesFor(142.5).perSide).toEqual([25, 25, 10, 1.25]);
    expect(formatPlates(platesFor(70))).toBe("25 per side");
    expect(formatPlates(platesFor(122.5))).toBe("2×25 + 1.25 per side");
  });
  it("handles the empty bar and weights that cannot be made exactly", () => {
    expect(platesFor(20)).toMatchObject({ barOnly: true, perSide: [] });
    expect(platesFor(15)).toMatchObject({ barOnly: true });
    expect(formatPlates(platesFor(20))).toBe("Empty bar");
    expect(platesFor(61)).toMatchObject({ perSide: [20], loadedKg: 60, shortKg: 1 });
  });
  it("is for barbell lifts only", () => {
    expect(usesPlates("Barbell")).toBe(true);
    expect(usesPlates("Dumbbell")).toBe(false);
    expect(usesPlates("Smith")).toBe(false);
  });
});

describe("warm-up ladder", () => {
  it("goes bar, ~50%, ~70%, ~90% for a barbell lift", () => {
    expect(warmupLadder(60, "Barbell")).toEqual([
      { kg: 20, reps: 10, label: "Bar" },
      { kg: 30, reps: 8, label: "50%" },
      { kg: 40, reps: 5, label: "70%" },
      { kg: 52.5, reps: 2, label: "90%" },
    ]);
  });
  it("skips the bar for other kit and rounds to its steps", () => {
    expect(warmupLadder(24, "Dumbbell").map((r) => r.kg)).toEqual([12, 16, 20]);
    expect(warmupLadder(50, "Machine").map((r) => r.kg)).toEqual([25, 35, 45]);
  });
  it("drops rungs that are not lighter than work or repeat the one before", () => {
    expect(warmupLadder(25, "Barbell").map((r) => r.kg)).toEqual([20, 22.5]);
    expect(warmupLadder(20, "Barbell")).toEqual([]);
    expect(warmupLadder(0, "Barbell")).toEqual([]);
  });

  const s = (kg: number, setType: WorkoutSet["setType"] = "normal", completed = false): WorkoutSet => ({
    id: `${kg}-${setType}-${completed}`,
    kg,
    reps: 8,
    completed,
    setType,
  });

  it("inserts the ladder before the first working set as tickable warm-ups", () => {
    let n = 0;
    const sets = withWarmupLadder([s(60), s(60), s(60, "failure")], "Barbell", () => `w${(n += 1)}`);
    expect(sets.map((x) => x.setType)).toEqual(["warmup", "warmup", "warmup", "warmup", "normal", "normal", "failure"]);
    expect(sets.slice(0, 4).every((x) => !x.completed)).toBe(true);
    expect(firstWorkingKg(sets)).toBe(60);
    // Redo replaces unticked warm-ups, keeps ticked ones.
    const redo = withWarmupLadder([s(20, "warmup", true), s(30, "warmup"), s(80)], "Barbell", () => "x");
    expect(redo.filter((x) => x.setType === "warmup" && x.completed)).toHaveLength(1);
    expect(redo.filter((x) => x.setType === "warmup")).toHaveLength(5);
  });

  it("stays out of the overload logic", () => {
    const sets = withWarmupLadder([s(60), s(60)], "Barbell", () => "w");
    expect(workingSetsForOverload(sets).every((x) => x.setType !== "warmup")).toBe(true);
    const bumped = applyOverload(sets, 62.5);
    expect(bumped.filter((x) => x.setType === "warmup").map((x) => x.kg)).toEqual([20, 30, 40, 52.5]);
    expect(bumped.filter((x) => x.setType !== "warmup").map((x) => x.kg)).toEqual([62.5, 62.5]);
  });
});
