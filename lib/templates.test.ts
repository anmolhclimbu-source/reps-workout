import { describe, expect, it } from "vitest";
import { buildSeed } from "./seed";
import { restoreCoachTemplates } from "./templates";

const NOW = Date.UTC(2026, 11, 13, 9, 0);

describe("restoreCoachTemplates", () => {
  it("resets an edited coach plan and leaves custom templates, in their order", () => {
    const seed = buildSeed();
    const upper = seed.templates.find((template) => template.id === "tpl-upper-full")!;
    const edited = {
      ...upper,
      name: "Upper Full",
      exercises: [...upper.exercises].reverse().map((exercise) => ({ ...exercise, weightKg: exercise.weightKg + 5 })),
      updatedAt: NOW - 1000,
    };
    const custom = {
      id: "tpl-arms",
      name: "Arms",
      createdAt: NOW - 5000,
      updatedAt: NOW - 5000,
      position: 0,
      exercises: [
        {
          id: "arms-1",
          exerciseId: seed.exercises[0]!.id,
          sets: 3,
          reps: 12,
          weightKg: 10,
          restS: 60,
          notes: "slow",
        },
      ],
    };
    const withoutShort = seed.templates.filter((template) => template.id !== "tpl-lower-short");
    const result = restoreCoachTemplates(
      seed.exercises,
      [custom, ...withoutShort.map((template) => (template.id === upper.id ? edited : template))],
      NOW,
    );

    const restored = result.templates.find((template) => template.id === "tpl-upper-full")!;
    expect(restored.exercises.map((exercise) => exercise.exerciseId)).toEqual(upper.exercises.map((exercise) => exercise.exerciseId));
    expect(restored.exercises[0]!.weightKg).toBe(upper.exercises[0]!.weightKg);
    expect(result.templates.find((template) => template.id === "tpl-arms")).toMatchObject({
      name: "Arms",
      position: 0,
      exercises: custom.exercises,
    });
    expect(result.templates.some((template) => template.id === "tpl-lower-short")).toBe(true);
    expect(result.templates.filter((template) => template.archived).map((template) => template.name).sort()).toEqual([
      "Legs And Abs",
      "Pull Day",
      "Push Day",
    ]);
    expect(result.changed).toBe(true);

    const again = restoreCoachTemplates(result.exercises, result.templates, NOW + 1000);
    expect(again.changed).toBe(false);
    expect(again.templates).toEqual(result.templates);
  });
});
