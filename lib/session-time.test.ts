import { describe, expect, it } from "vitest";
import { localTs } from "./format";
import { budgetForTemplate, hhmmOf, remainingLabel, shiftEndFrom, timeStatus } from "./session-time";
import { buildEmptyWorkout, buildWorkoutFromTemplate } from "./logic";
import { buildSeed } from "./seed";

const START = localTs(2026, 12, 8, 20, 30);
const MIN = 60_000;

describe("session time budget", () => {
  it("defaults Short to 30 and Full to 75, and the PPL plans to Coach's minutes", () => {
    expect(budgetForTemplate("Upper Short")).toBe(30);
    expect(budgetForTemplate("Lower Full")).toBe(75);
    expect(budgetForTemplate("Push Day")).toBe(60);
    expect(budgetForTemplate("Push Full")).toBe(75);
    expect(budgetForTemplate("Pull Full")).toBe(67);
    expect(budgetForTemplate("Push Short")).toBe(40);
    expect(budgetForTemplate("Legs Short")).toBe(40);
  });

  it("is quiet early, warns at 80%, and alerts when over", () => {
    expect(timeStatus({ now: START + 10 * MIN, startedAt: START, budgetMin: 30 })).toMatchObject({ budget: "ok", message: null });
    const soft = timeStatus({ now: START + 24 * MIN, startedAt: START, budgetMin: 30 });
    expect(soft).toMatchObject({ budget: "soft", tone: "warn" });
    expect(soft.message).toBe("6 min left of your 30 min plan.");
    expect(remainingLabel(soft)).toBe("6 min left");
    const over = timeStatus({ now: START + 37 * MIN, startedAt: START, budgetMin: 30 });
    expect(over).toMatchObject({ budget: "over", tone: "alert" });
    expect(remainingLabel(over)).toBe("7 min over");
  });

  it("warns 15 and 5 minutes before the shift stop and after it passes", () => {
    const stop = shiftEndFrom(START, "21:30")!;
    expect(hhmmOf(stop)).toBe("21:30");
    expect(stop - START).toBe(60 * MIN);
    expect(timeStatus({ now: START + 40 * MIN, startedAt: START, shiftEndAt: stop }).shift).toBe("ok");
    const soon = timeStatus({ now: START + 46 * MIN, startedAt: START, shiftEndAt: stop });
    expect(soon).toMatchObject({ shift: "soon", tone: "warn", message: "14 min to your 21:30 stop." });
    expect(timeStatus({ now: START + 56 * MIN, startedAt: START, shiftEndAt: stop })).toMatchObject({ shift: "imminent", tone: "alert" });
    expect(timeStatus({ now: START + 61 * MIN, startedAt: START, shiftEndAt: stop })).toMatchObject({
      shift: "passed",
      message: "Past your 21:30 stop. Finish now.",
    });
  });

  it("rolls a stop time that has already gone to the next day", () => {
    const late = localTs(2026, 12, 8, 22, 0);
    expect(shiftEndFrom(late, "21:30")! - late).toBe(23.5 * 60 * MIN);
    expect(shiftEndFrom(late, "nope")).toBeNull();
  });

  it("stores the budget and stop on the session so a reload keeps them", () => {
    const seed = buildSeed();
    const upper = seed.templates.find((t) => t.name === "Push Short")!;
    const stop = shiftEndFrom(START, "21:30");
    const workout = buildWorkoutFromTemplate(upper, [], START, "w", seed.exercises, { budgetMin: 40, shiftEndAt: stop });
    const reloaded = JSON.parse(JSON.stringify(workout));
    expect(reloaded.budgetMin).toBe(40);
    expect(reloaded.shiftEndAt).toBe(stop);
    expect(buildEmptyWorkout(START, "e", "Workout", { budgetMin: 60 }).budgetMin).toBe(60);
  });
});
