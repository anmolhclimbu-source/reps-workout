import { describe, expect, it } from "vitest";
import { buildWorkoutFromTemplate } from "./logic";
import { applyOverload, overloadFor, overloadStep, suggestOverload, topOfRange } from "./overload";
import { buildSeed } from "./seed";
import type { Exercise, Template, Workout, WorkoutSet } from "./types";

const set = (kg: number, reps: number, setType: WorkoutSet["setType"] = "normal", completed = true): WorkoutSet => ({
  id: `${kg}-${reps}-${setType}-${Math.random()}`,
  kg,
  reps,
  completed,
  setType,
});

describe("progressive overload", () => {
  it("reads the top of a rep range", () => {
    expect(topOfRange("8-10")).toBe(10);
    expect(topOfRange("13–15")).toBe(15);
    expect(topOfRange("10")).toBe(10);
    expect(topOfRange(12)).toBe(12);
    expect(topOfRange("")).toBe(0);
  });

  it("adds 2.5 kg to compounds and 1.25 kg to isolation and cable lifts", () => {
    expect(overloadStep("Incline Smith Press", "Smith")).toBe(2.5);
    expect(overloadStep("Squat (Barbell)", "Barbell")).toBe(2.5);
    expect(overloadStep("Leg Press (Machine)", "Machine")).toBe(2.5);
    expect(overloadStep("Hip Thrust (Barbell)", "Barbell")).toBe(2.5);
    expect(overloadStep("Seated Row (Cable)", "Cable")).toBe(2.5);
    expect(overloadStep("Lat Pulldown (Cable)", "Cable")).toBe(2.5);
    expect(overloadStep("Chest Press (Machine)", "Machine")).toBe(2.5);
    expect(overloadStep("Lateral Raise (Cable)", "Cable")).toBe(1.25);
    expect(overloadStep("Leg Extension (Machine)", "Machine")).toBe(1.25);
    expect(overloadStep("Bicep Curl (Barbell)", "Barbell")).toBe(1.25);
    expect(overloadStep("Triceps Extension (Cable)", "Cable")).toBe(1.25);
    expect(overloadStep("Face Pull (Cable)", "Cable")).toBe(1.25);
  });

  it("suggests only when every working set hit the top at one weight, ignoring warm-ups and drop sets", () => {
    const hit = [set(20, 10, "warmup"), set(40, 10), set(40, 10), set(40, 11, "failure"), set(28, 6, "drop")];
    expect(suggestOverload({ lastSets: hit, repsTarget: "8-10", name: "Incline Smith Press", category: "Smith" })).toEqual({
      fromKg: 40,
      toKg: 42.5,
      stepKg: 2.5,
      reps: 10,
    });
    expect(suggestOverload({ lastSets: [set(6.25, 15), set(6.25, 15)], repsTarget: "13-15", name: "Lateral Raise (Cable)", category: "Cable" })?.toKg).toBe(7.5);
  });

  it("does not suggest when a set fell short, the weight changed, or there is no range", () => {
    const short = [set(40, 10), set(40, 9)];
    expect(suggestOverload({ lastSets: short, repsTarget: "8-10", name: "Squat (Barbell)", category: "Barbell" })).toBeNull();
    const mixed = [set(40, 10), set(42.5, 10)];
    expect(suggestOverload({ lastSets: mixed, repsTarget: "8-10", name: "Squat (Barbell)", category: "Barbell" })).toBeNull();
    expect(suggestOverload({ lastSets: [set(40, 10)], repsTarget: "", name: "Squat (Barbell)", category: "Barbell" })).toBeNull();
    expect(suggestOverload({ lastSets: null, repsTarget: "8-10", name: "Squat (Barbell)", category: "Barbell" })).toBeNull();
    expect(suggestOverload({ lastSets: [set(40, 10, "normal", false)], repsTarget: "8-10", name: "Squat (Barbell)", category: "Barbell" })).toBeNull();
  });

  it("finds the last session under an alias and applies only to this session's open working sets", () => {
    const exercises: Exercise[] = [
      { id: "ex-row", name: "Seated Row (Cable)", bodyPart: "Back", category: "Cable", custom: false },
      { id: "ex-row-coach", name: "Seated Cable Row", bodyPart: "Back", category: "Cable", custom: true },
    ];
    const workouts: Workout[] = [
      {
        id: "w",
        name: "Upper",
        templateId: null,
        startedAt: 1,
        finishedAt: 2,
        rest: null,
        exercises: [{ id: "e", exerciseId: "ex-row", restS: 90, notes: "", sets: [set(50, 10), set(50, 10)] }],
      },
    ];
    expect(overloadFor({ exerciseId: "ex-row-coach", repsTarget: "10", exercises, workouts, before: 10 })?.toKg).toBe(52.5);
    const applied = applyOverload([set(20, 8, "warmup", false), set(50, 10, "normal", true), set(50, 10, "normal", false), set(35, 8, "drop", false)], 52.5);
    expect(applied.map((s) => s.kg)).toEqual([20, 50, 52.5, 35]);
  });

  it("accepting on Start changes the session prefill, never the template", () => {
    const seed = buildSeed();
    const template: Template = structuredClone(seed.templates.find((t) => t.name === "Upper Short")!);
    const before = JSON.stringify(template);
    const first = template.exercises[0]!;
    const workout = buildWorkoutFromTemplate(template, [], 100, "w", seed.exercises, {
      overloads: { [first.id]: 45, [template.exercises[1]!.id]: "ignored" },
    });
    expect(workout.exercises[0]!.overload).toBe("accepted");
    expect(workout.exercises[0]!.sets.every((s) => s.kg === 45)).toBe(true);
    expect(workout.exercises[1]!.overload).toBe("ignored");
    expect(JSON.stringify(template)).toBe(before);
  });
});
