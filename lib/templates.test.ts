import { describe, expect, it } from "vitest";
import { PUSH_SHORT_DESCRIPTION } from "./coach";
import { buildSeed } from "./seed";
import { restoreCoachTemplates } from "./templates";

const NOW = Date.UTC(2026, 11, 13, 9, 0);

describe("restoreCoachTemplates", () => {
  it("resets an edited PPL plan, restores the short description, and leaves custom templates", () => {
    const seed = buildSeed();
    const push = seed.templates.find((template) => template.id === "tpl-push-short")!;
    const edited = {
      ...push,
      description: "temporary",
      exercises: [...push.exercises].reverse().map((exercise) => ({ ...exercise, notes: "changed", weightKg: exercise.weightKg + 5 })),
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
    const upper = {
      id: "tpl-upper-full",
      name: "Upper Full",
      createdAt: 1,
      updatedAt: 1,
      position: 2,
      exercises: push.exercises.slice(0, 1),
    };
    const withoutLegs = seed.templates.filter((template) => template.id !== "tpl-legs-short");
    const result = restoreCoachTemplates(
      seed.exercises,
      [custom, upper, ...withoutLegs.map((template) => (template.id === push.id ? edited : template))],
      NOW,
    );

    const restored = result.templates.find((template) => template.id === "tpl-push-short")!;
    expect(restored.description).toBe(PUSH_SHORT_DESCRIPTION);
    expect(restored.exercises.map((exercise) => exercise.notes)).toEqual(push.exercises.map((exercise) => exercise.notes));
    expect(restored.exercises[0]!.weightKg).toBe(push.exercises[0]!.weightKg);
    expect(result.templates.find((template) => template.id === "tpl-arms")).toMatchObject({
      name: "Arms",
      position: 0,
      exercises: custom.exercises,
    });
    expect(result.templates.find((template) => template.id === "tpl-upper-full")?.archived).toBe(true);
    expect(result.templates.some((template) => template.id === "tpl-legs-short")).toBe(true);
    expect(result.templates.find((template) => template.id === "tpl-legs-short")?.description).toMatch(/supersetted/i);
    expect(result.changed).toBe(true);

    const again = restoreCoachTemplates(result.exercises, result.templates, NOW + 1000);
    expect(again.changed).toBe(false);
    expect(again.templates).toEqual(result.templates);
  });
});
