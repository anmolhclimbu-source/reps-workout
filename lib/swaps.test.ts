import { describe, expect, it } from "vitest";
import { COACH_ROWS, canonicalExerciseName, ensureSwapExercises } from "./coach";
import { buildSeed, libraryExercises } from "./seed";
import {
  FEELER_HINT,
  SWAP_SOURCES,
  adviceLabel,
  adviseSwap,
  findSwapOption,
  findSwapSource,
  needsStraps,
  normaliseName,
  perUnitFor,
} from "./swaps";
import { SWAP_LIBRARY } from "./swap-library";

function advise(source: string, target: string, sourceKg: number, extra: { basisKg?: number } = {}) {
  const found = findSwapSource(source)!;
  const option = findSwapOption(found, target)!;
  const advice = adviseSwap({ option, history: null, sourceKg, ...extra });
  return { option, advice, label: adviceLabel(advice, perUnitFor(option.name, option)) };
}

describe("Coach swap map lookup", () => {
  it("finds a source by name, alias, and case", () => {
    expect(findSwapSource("Lat Pulldown (Cable)")).toBe(findSwapSource("lat pulldown"));
    expect(findSwapSource("Seated Row (Cable)")).toBe(findSwapSource("Seated Cable Row"));
    expect(findSwapSource("cable lateral raise")).toBe(findSwapSource("Lateral Raise (Dumbbell)"));
    expect(findSwapSource("Triceps Extension (Cable)")).toBe(findSwapSource("Triceps Pushdown (Cable)"));
    expect(findSwapSource("EZ Bar Curl")).toBe(findSwapSource("Bicep Curl (Barbell)"));
    expect(findSwapSource("iso lateral incline press")).toBe(findSwapSource("Iso-Lateral Incline Press"));
    expect(findSwapSource("Bench Press (Barbell)")).not.toBeNull();
    expect(findSwapSource("Zottman Curl")).toBeNull();
  });

  it("covers every template exercise Coach listed, including aliases (Chest Press uses the generic fallback)", () => {
    for (const row of COACH_ROWS.filter((r) => r.exercise !== "Chest Press (Machine)")) {
      const name = canonicalExerciseName(row.exercise);
      expect(findSwapSource(name), `${row.exercise} -> ${name}`).not.toBeNull();
      expect(findSwapSource(row.exercise), row.exercise).not.toBeNull();
    }
  });

  it("only offers exercises that exist in the library, with no duplicate targets", () => {
    const names = new Set(libraryExercises().map((e) => normaliseName(e.name)));
    for (const source of SWAP_SOURCES) {
      const seen = new Set<string>();
      for (const option of source.options) {
        expect(names.has(normaliseName(option.name)), option.name).toBe(true);
        expect(seen.has(normaliseName(option.name)), `dup ${option.name}`).toBe(false);
        seen.add(normaliseName(option.name));
      }
    }
  });
});

describe("Coach ratios", () => {
  it("scales from a 65 kg bench, with per hand and per side labels", () => {
    expect(advise("Bench Press (Barbell)", "Neutral-grip DB bench press", 65).label).toBe("26 kg per hand suggested");
    expect(advise("Bench Press (Barbell)", "Iso-Lateral Chest Press", 65).label).toBe("25 kg per side suggested");
    expect(advise("Bench Press (Barbell)", "Chest Press (Machine)", 65).label).toBe("52.5 kg suggested");
    expect(advise("Bench Press (Barbell)", "Bench Press (Smith)", 65).label).toBe("62.5 kg suggested");
    expect(advise("Bench Press (Barbell)", "Push Up", 65).label).toBe("Bodyweight");
  });

  it("uses Coach's ratio, not the generic equipment factor", () => {
    const { advice } = advise("Lat Pulldown (Cable)", "Iso-Lateral Pulldown", 54);
    expect(advice).toEqual({ kg: 22.5, reps: null, suggested: true });
    expect(advise("Lat Pulldown", "Single-arm cable pulldown", 54).label).toBe("25 kg per arm suggested");
  });

  it("gives fixed kg, a range, an assist weight, and start light", () => {
    expect(advise("Lat Pulldown (Cable)", "Assisted pull-up", 54).label).toBe("25 kg assist suggested");
    expect(advise("Lateral Raise (Dumbbell)", "Lateral Raise (Cable)", 5).label).toBe("2.5–5 kg suggested");
    expect(advise("Lateral Raise (Dumbbell)", "Machine lateral raise", 5).label).toBe("Start light");
    expect(advise("Cable Crunch", "Weighted decline sit-up", 23.75).label).toBe("5–10 kg suggested");
    expect(advise("Cable Crunch", "Machine crunch", 23.75).label).toBe("25 kg suggested");
    // the fixed options do not need a source weight
    expect(advise("Lat Pulldown (Cable)", "Assisted pull-up", 0).advice?.kg).toBe(25);
    // ratio options do
    expect(advise("Lat Pulldown (Cable)", "Straight-arm pulldown", 0).advice).toBeNull();
  });

  it("scales leg lifts from his working weights", () => {
    expect(advise("Squat (Barbell)", "Hack Squat (Machine)", 87.5).label).toBe("52.5 kg suggested");
    expect(advise("Squat (Barbell)", "Goblet Squat (Dumbbell)", 87.5).advice?.kg).toBe(26);
    expect(advise("Leg Press (Machine)", "Bulgarian Split Squat (Dumbbell)", 105).label).toBe("16 kg per hand suggested");
    expect(advise("Seated Leg Curl", "DB Romanian deadlift", 60).label).toBe("18 kg per hand suggested");
  });

  it("keeps his own history first and not marked suggested", () => {
    const found = findSwapSource("Bench Press (Barbell)")!;
    const option = findSwapOption(found, "Iso-Lateral Chest Press")!;
    const advice = adviseSwap({ option, history: { kg: 30, reps: 10 }, sourceKg: 65 });
    expect(advice).toEqual({ kg: 30, reps: 10, suggested: false });
    expect(adviceLabel(advice, "side")).toMatch(/per side$/);
    expect(adviceLabel(advice, "side")).not.toMatch(/suggested/);
  });

  it("states a feeler hint for suggested weights", () => {
    expect(FEELER_HINT).toBe("First set is a feeler: about 3 reps in reserve, then adjust.");
  });
});

describe("Iso-Lateral Incline Press swaps from 10 kg per side", () => {
  const labels = (SWAP_SOURCES.find((s) => s.names.includes("Iso-Lateral Incline Press"))?.options ?? []).map((option) => {
    const advice = adviseSwap({ option, history: null, sourceKg: 10 });
    return [option.name, adviceLabel(advice, perUnitFor(option.name, option))];
  });
  it("lists Coach's five options in order with weights", () => {
    expect(labels).toEqual([
      ["Incline DB press (neutral)", "10 kg per hand suggested"],
      ["Incline Smith Press", "25 kg suggested"],
      ["Incline machine chest press", "20 kg suggested"],
      ["Low-to-high cable fly", "5 kg per side suggested"],
      ["Incline Bench Press (Barbell)", "45 kg suggested"],
    ]);
  });
  it("uses 70% of his flat bench history for the incline barbell when he has it", () => {
    expect(advise("Iso-Lateral Incline Press", "Incline Bench Press (Barbell)", 10, { basisKg: 70 }).advice?.kg).toBe(50);
  });
  it("derives the Smith incline list from per side = Smith / 2.5", () => {
    const smith = findSwapSource("Incline Smith Press")!;
    expect(smith.options[0]!.name).toBe("Iso-Lateral Incline Press");
    expect(advise("Incline Smith Press", "Iso-Lateral Incline Press", 50).label).toBe("20 kg per side suggested");
    expect(advise("Incline Smith Press", "Incline machine chest press", 50).label).toBe("40 kg suggested");
  });
});

describe("straps and per side", () => {
  it("adds straps to every row and pulldown swap", () => {
    for (const name of ["Lat Pulldown (Cable)", "Seated Row (Cable)"]) {
      const source = findSwapSource(name)!;
      expect(source.options.every((o) => needsStraps(name, o.name, source))).toBe(true);
    }
    expect(needsStraps("Bench Press (Barbell)", "Iso-Lateral Chest Press", findSwapSource("Bench Press (Barbell)"))).toBe(false);
    expect(needsStraps("Custom Cable Row", "Single-arm cable row")).toBe(true);
    expect(needsStraps("Face Pull (Cable)", "Reverse pec deck")).toBe(false);
  });
  it("logs plate-loaded Iso-Lateral machines per side", () => {
    expect(perUnitFor("Iso-Lateral Incline Press")).toBe("side");
    expect(perUnitFor("Hack Squat (Machine)")).toBeUndefined();
  });
});

describe("version 3 library migration", () => {
  it("adds every swap exercise once, matching names without case", () => {
    const base = libraryExercises().filter((e) => !SWAP_LIBRARY.some((s) => s.name === e.name));
    const first = ensureSwapExercises(base);
    expect(first.changed).toBe(true);
    expect(first.exercises).toHaveLength(base.length + SWAP_LIBRARY.length);
    const second = ensureSwapExercises(first.exercises);
    expect(second.changed).toBe(false);
    expect(second.exercises).toHaveLength(first.exercises.length);
    const lower = first.exercises.map((e) => e.name.toLowerCase());
    expect(new Set(lower).size).toBe(lower.length);
    expect(new Set(first.exercises.map((e) => e.id)).size).toBe(first.exercises.length);
  });

  it("does not duplicate an entry he typed in different case", () => {
    const base = libraryExercises().filter((e) => !SWAP_LIBRARY.some((s) => s.name === e.name));
    const mine = { id: "mine", name: "couch STRETCH", bodyPart: "Legs" as const, category: "Bodyweight" as const, custom: true };
    const { exercises } = ensureSwapExercises([...base, mine]);
    expect(exercises.filter((e) => e.name.toLowerCase() === "couch stretch")).toEqual([mine]);
  });

  it("upgrades his custom Iso-Lateral Incline Press to Machine and Chest, keeping its id", () => {
    const base = libraryExercises().filter((e) => !SWAP_LIBRARY.some((s) => s.name === e.name));
    const custom = { id: "custom-iso", name: "Iso-Lateral Incline Press", bodyPart: "Full Body" as const, category: "Other" as const, custom: true };
    const { exercises, changed } = ensureSwapExercises([...base, custom]);
    expect(changed).toBe(true);
    const found = exercises.filter((e) => e.name === "Iso-Lateral Incline Press");
    expect(found).toEqual([{ ...custom, category: "Machine", bodyPart: "Chest" }]);
  });

  it("leaves a custom exercise alone when he already chose a category", () => {
    const base = libraryExercises().filter((e) => !SWAP_LIBRARY.some((s) => s.name === e.name));
    const custom = { id: "c", name: "Iso-Lateral Incline Press", bodyPart: "Chest" as const, category: "Smith" as const, custom: true };
    const { exercises } = ensureSwapExercises([...base, custom]);
    expect(exercises.find((e) => e.id === "c")?.category).toBe("Smith");
  });

  it("seed already contains them for new installs", () => {
    const names = buildSeed().exercises.map((e) => e.name);
    for (const row of SWAP_LIBRARY) expect(names).toContain(row.name);
  });
});
