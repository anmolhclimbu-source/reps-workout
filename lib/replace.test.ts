import { describe, expect, it } from "vitest";
import { adviseReplacement, inferCategory, replaceWorkoutExercise, similarExerciseNames } from "./replace";
import type { WorkoutExercise } from "./types";

function entry(sets: WorkoutExercise["sets"]): WorkoutExercise {
  return {
    id: "block",
    exerciseId: "ex-incline-bench-press-barbell",
    restS: 90,
    notes: "Bench ~30 deg",
    sets,
  };
}

describe("adviseReplacement", () => {
  it("uses his own last top set and does not mark it suggested", () => {
    const advice = adviseReplacement({
      history: { kg: 22, reps: 8 },
      sourceKg: 60,
      sourceCategory: "Barbell",
      targetCategory: "Dumbbell",
    });
    expect(advice).toEqual({ kg: 22, reps: 8, suggested: false });
  });

  it("estimates dumbbell, Smith, and machine loads from a barbell", () => {
    expect(
      adviseReplacement({ history: null, sourceKg: 60, sourceCategory: "Barbell", targetCategory: "Dumbbell" }),
    ).toEqual({ kg: 24, reps: null, suggested: true });
    expect(
      adviseReplacement({ history: null, sourceKg: 60, sourceCategory: "Barbell", targetCategory: "Smith" }),
    ).toEqual({ kg: 57.5, reps: null, suggested: true });
    expect(
      adviseReplacement({ history: null, sourceKg: 70, sourceCategory: "Barbell", targetCategory: "Machine" }),
    ).toEqual({ kg: 55, reps: null, suggested: true });
    expect(
      adviseReplacement({ history: null, sourceKg: 54, sourceCategory: "Barbell", targetCategory: "Cable" }),
    ).toEqual({ kg: 27.5, reps: null, suggested: true });
  });

  it("does not invent a load when the source has no weight", () => {
    expect(
      adviseReplacement({ history: null, sourceKg: 0, sourceCategory: "Bodyweight", targetCategory: "Dumbbell" }),
    ).toBeNull();
  });
});

describe("similarExerciseNames", () => {
  it("lists incline presses and the closest machine and flat dumbbell options", () => {
    expect(similarExerciseNames("Incline Bench Press (Barbell)")).toEqual([
      "Incline Bench Press (Dumbbell)",
      "Incline Smith Press",
      "Iso-Lateral Incline Press",
      "Incline DB press (neutral)",
      "Incline machine chest press",
      "Chest Press (Machine)",
      "Bench Press (Dumbbell)",
      "Pec Deck (Machine)",
    ]);
    expect(similarExerciseNames("Incline Bench Press (Barbell)")).not.toContain("Incline Bench Press (Barbell)");
  });
});

describe("replaceWorkoutExercise", () => {
  it("swaps in place when nothing is completed and prefills the working weight", () => {
    const [next] = replaceWorkoutExercise(
      entry([
        { id: "w", kg: 20, reps: 8, completed: false, setType: "warmup" },
        { id: "a", kg: 60, reps: 8, completed: false, repsTarget: "8-10" },
        { id: "b", kg: 60, reps: 6, completed: false, setType: "failure" },
      ]),
      "ex-incline-smith-press",
      57.5,
      () => "new",
    );
    expect(next?.id).toBe("block");
    expect(next?.exerciseId).toBe("ex-incline-smith-press");
    expect(next?.sets.map((set) => [set.id, set.kg, set.reps, set.setType, set.completed])).toEqual([
      ["w", 20, 8, "warmup", false],
      ["a", 57.5, 8, undefined, false],
      ["b", 57.5, 6, "failure", false],
    ]);
    expect(next?.sets[1]?.repsTarget).toBe("8-10");
  });

  it("keeps completed sets on the old exercise and plans the replacement after them", () => {
    let n = 0;
    const blocks = replaceWorkoutExercise(
      entry([
        { id: "w", kg: 20, reps: 8, completed: true, setType: "warmup" },
        { id: "a", kg: 60, reps: 8, completed: true },
        { id: "b", kg: 60, reps: 8, completed: false },
      ]),
      "ex-bench-press-dumbbell",
      24,
      () => `id-${n++}`,
    );
    expect(blocks).toHaveLength(2);
    expect(blocks[0]?.exerciseId).toBe("ex-incline-bench-press-barbell");
    expect(blocks[0]?.sets.map((set) => set.id)).toEqual(["w", "a"]);
    expect(blocks[0]?.sets.every((set) => set.completed)).toBe(true);
    expect(blocks[1]?.exerciseId).toBe("ex-bench-press-dumbbell");
    expect(blocks[1]?.sets.map((set) => [set.kg, set.reps, set.completed, set.setType])).toEqual([
      [20, 8, false, "warmup"],
      [24, 8, false, undefined],
      [24, 8, false, undefined],
    ]);
    expect(blocks[1]?.notes).toBe("Bench ~30 deg");
    expect(blocks[1]?.restS).toBe(90);
  });
});

describe("custom exercise fallback", () => {
  it("finds incline presses for a custom Iso-Lateral Incline Press", () => {
    const names = similarExerciseNames("Iso-Lateral Incline Press");
    expect(names).toContain("Incline Smith Press");
    expect(names).toContain("Incline Bench Press (Dumbbell)");
  });
  it("treats iso-lateral as a machine when saved as Other", () => {
    expect(inferCategory("Iso-Lateral Incline Press", "Other")).toBe("Machine");
    expect(inferCategory("Bench Press (Dumbbell)", "Dumbbell")).toBe("Dumbbell");
  });
});
