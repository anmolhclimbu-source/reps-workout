import { describe, expect, it } from "vitest";
import {
  coachBaseline,
  equivalentNames,
  lastLoggedBest,
  namesAreEquivalent,
  prefillKg,
  previousColumnText,
  previousFor,
  previousLoggedSets,
  relatedExerciseIds,
  relatedHistoryFloorKg,
} from "./history";
import type { Exercise, Workout } from "./types";

function ex(name: string, id = ""): Exercise {
  return {
    id: id || `ex-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name,
    bodyPart: "Chest",
    category: "Dumbbell",
    custom: false,
  };
}

function workout(id: string, startedAt: number, blocks: { exerciseId: string; sets: [number, number][] }[]): Workout {
  return {
    id,
    name: id,
    templateId: null,
    startedAt,
    finishedAt: startedAt + 1,
    rest: null,
    exercises: blocks.map((block, i) => ({
      id: `${id}-${i}`,
      exerciseId: block.exerciseId,
      restS: 90,
      notes: "",
      sets: block.sets.map(([kg, reps], j) => ({
        id: `${id}-${i}-${j}`,
        kg,
        reps,
        completed: true,
        setType: "normal" as const,
      })),
    })),
  };
}

const inclineDb = ex("Incline DB press (neutral)");
const inclineOld = ex("Incline Bench Press (Dumbbell)");
const benchDb = ex("Bench Press (Dumbbell)");
const neutral = ex("Neutral-grip DB bench press");
const pulldown = ex("Lat Pulldown (Cable)");
const pulldownShort = ex("Lat Pulldown", "ex-lat-pulldown-custom");
const exercises = [inclineDb, inclineOld, benchDb, neutral, pulldown, pulldownShort];

describe("alias history lookup", () => {
  it("treats older library names as the same lift", () => {
    expect(namesAreEquivalent("Incline DB press (neutral)", "Incline Bench Press (Dumbbell)")).toBe(true);
    expect(namesAreEquivalent("Neutral-grip DB bench press", "Bench Press (Dumbbell)")).toBe(true);
    expect(namesAreEquivalent("Lateral Raise (Cable)", "Cable lateral raise")).toBe(true);
    expect(namesAreEquivalent("Lat Pulldown (Cable)", "Lat Pulldown")).toBe(true);
    expect(namesAreEquivalent("Leg Press (Machine)", "Leg Press")).toBe(true);
    expect(equivalentNames("Seated Cable Row")).toContain("seated row cable");
  });

  it("uses a 24 kg incline dumbbell log for the new neutral-grip name", () => {
    const history = [workout("old", 1, [{ exerciseId: inclineOld.id, sets: [[24, 8], [24, 8]] }])];
    const ids = relatedExerciseIds(inclineDb.id, exercises);
    expect(ids).toEqual(expect.arrayContaining([inclineDb.id, inclineOld.id]));
    expect(previousLoggedSets(inclineDb.id, 10, history, ids)).toEqual([
      { kg: 24, reps: 8 },
      { kg: 24, reps: 8 },
    ]);
    expect(lastLoggedBest(inclineDb.id, history, ids)).toEqual({ kg: 24, reps: 8 });
    const session = previousFor(inclineDb.id, 10, history, exercises);
    expect(session).toMatchObject({ origin: "log" });
    expect(previousColumnText(session, 0)).toEqual({ weight: "24 kg × 8" });
  });

  it("maps a short template name onto the library exercise", () => {
    const history = [workout("old", 1, [{ exerciseId: pulldown.id, sets: [[54, 10]] }])];
    expect(lastLoggedBest(pulldownShort.id, history, relatedExerciseIds(pulldownShort.id, exercises))).toEqual({
      kg: 54,
      reps: 10,
    });
  });

  it("floors an estimate at what he has logged on a closely related movement", () => {
    const history = [workout("old", 1, [{ exerciseId: inclineOld.id, sets: [[24, 8]] }])];
    expect(relatedHistoryFloorKg({ id: inclineDb.id, name: inclineDb.name }, history, exercises)).toBe(24);
  });
});

describe("previous-set mapping", () => {
  it("maps each set number from the last session, including under an alias", () => {
    const history = [workout("old", 1, [{ exerciseId: benchDb.id, sets: [[22, 8], [24, 7]] }])];
    const session = previousFor(neutral.id, 10, history, exercises);
    expect(session?.origin).toBe("log");
    expect(previousColumnText(session, 0).weight).toBe("22 kg × 8");
    expect(previousColumnText(session, 1).weight).toBe("24 kg × 7");
    expect(previousColumnText(session, 2).weight).toBe("—");
    expect(prefillKg(session, 0, 0)).toBe(22);
    expect(prefillKg(session, 2, 0)).toBe(24);
  });

  it("falls back to a Coach baseline when there is no log, and never invents a workout", () => {
    expect(coachBaseline("Iso-Lateral Incline Press")).toMatchObject({ kg: 20, per: "side" });
    const iso = ex("Iso-Lateral Incline Press", "ex-iso");
    iso.category = "Machine";
    const session = previousFor(iso.id, 10, [], [...exercises, iso]);
    expect(session).toEqual({
      sets: [{ kg: 20, reps: 0 }],
      origin: "baseline",
      per: "side",
    });
    expect(previousColumnText(session, 0)).toEqual({ weight: "20/side", caption: "Coach baseline" });
    expect(prefillKg(session, 0, 10)).toBe(20);
  });

  it("lets a real log beat the baseline", () => {
    const iso = ex("Iso-Lateral Incline Press", "ex-iso");
    iso.category = "Machine";
    const history = [workout("done", 1, [{ exerciseId: iso.id, sets: [[25, 8]] }])];
    const session = previousFor(iso.id, 10, history, [...exercises, iso]);
    expect(session?.origin).toBe("log");
    expect(session?.sets[0]).toEqual({ kg: 25, reps: 8 });
  });

  it("has a 55 kg Incline Smith Press baseline including the bar", () => {
    expect(coachBaseline("Incline Smith Press")?.kg).toBe(55);
    expect(coachBaseline("smith incline press")?.kg).toBe(55);
  });

  it("reads a hanging-leg-raise log as the previous for Captain's Chair", () => {
    const hanging = ex("Hanging Leg Raise", "ex-hanging");
    const captain = ex("Captain's Chair Leg Raise", "ex-captain");
    const history = [workout("legs", 1, [{ exerciseId: hanging.id, sets: [[0, 12]] }])];
    const session = previousFor(captain.id, 10, history, [hanging, captain]);
    expect(session?.origin).toBe("log");
    expect(session?.sets).toEqual([{ kg: 0, reps: 12 }]);
    expect(namesAreEquivalent("Pec Deck", "Pec Deck (Machine)")).toBe(true);
    expect(namesAreEquivalent("Calf Raise (Leg Press)", "Calf Press (Leg Press)")).toBe(true);
    expect(namesAreEquivalent("Single-Arm DB Row", "Single Arm Row (Dumbbell)")).toBe(true);
  });
});
