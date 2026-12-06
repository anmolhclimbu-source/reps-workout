import { describe, expect, it } from "vitest";
import {
  DEFAULT_BODY_WEIGHT_SEED,
  DEFAULT_TARGET_DATE,
  DEFAULT_TARGET_WEIGHT_KG,
  bodyWeightSummary,
  formatCurrentWeight,
  formatTargetDate,
  localNoon,
  roundKg,
  seedBodyWeightEntries,
  upsertBodyWeight,
  weeksUntil,
  withSeededBodyWeights,
} from "./body-weight";

const NOW = localNoon("2026-12-06");

describe("body-weight store", () => {
  it("seeds Coach's two readings only when the log is empty", () => {
    const first = withSeededBodyWeights([]);
    expect(first.changed).toBe(true);
    expect(first.entries).toEqual([
      { id: "bw-2026-11-27", kg: 80.2, recordedAt: localNoon("2026-11-27"), inClothes: true },
      { id: "bw-2026-12-06", kg: 79.9, recordedAt: localNoon("2026-12-06"), inClothes: true },
    ]);
    expect(DEFAULT_BODY_WEIGHT_SEED).toHaveLength(2);
    const again = withSeededBodyWeights(first.entries);
    expect(again.changed).toBe(false);
    expect(again.entries).toBe(first.entries);
    const kept = withSeededBodyWeights([{ id: "mine", kg: 81, recordedAt: NOW, inClothes: false }]);
    expect(kept.changed).toBe(false);
    expect(kept.entries).toHaveLength(1);
  });

  it("uses the latest reading when there are not two entries in the last 7 days, and labels in clothes", () => {
    const entries = seedBodyWeightEntries();
    // 80.2 was 9 days earlier than 6 Dec, so the 7-day window only has 79.9
    const summary = bodyWeightSummary(entries, DEFAULT_TARGET_WEIGHT_KG, DEFAULT_TARGET_DATE, NOW);
    expect(summary.useAverage).toBe(false);
    expect(summary.currentKg).toBe(79.9);
    expect(summary.inClothes).toBe(true);
    expect(summary.toGoKg).toBe(7.9);
    expect(formatCurrentWeight(summary)).toBe("79.9 kg");
    expect(formatTargetDate(DEFAULT_TARGET_DATE)).toBe("11 Feb 2027");
    const weeks = weeksUntil(DEFAULT_TARGET_DATE, NOW);
    expect(weeks).toBeGreaterThan(9);
    expect(weeks).toBeLessThan(11);
    expect(summary.kgPerWeek).toBe(roundKg(7.9 / weeks));
  });

  it("uses a 7-day average when two or more entries fall in that window", () => {
    const entries = [
      { id: "a", kg: 80.2, recordedAt: localNoon("2026-12-02"), inClothes: true },
      { id: "b", kg: 79.8, recordedAt: localNoon("2026-12-05"), inClothes: true },
      { id: "c", kg: 79.6, recordedAt: localNoon("2026-12-06"), inClothes: true },
    ];
    const summary = bodyWeightSummary(entries, 72, DEFAULT_TARGET_DATE, NOW);
    expect(summary.useAverage).toBe(true);
    expect(summary.currentKg).toBe(79.9);
    expect(formatCurrentWeight(summary)).toBe("7-day avg 79.9 kg");
    expect(summary.inClothes).toBe(true);
  });

  it("updates today's entry instead of adding a second one", () => {
    const first = upsertBodyWeight([], { kg: 79.9, inClothes: true, recordedAt: NOW });
    const second = upsertBodyWeight(first, { kg: 79.5, inClothes: false, recordedAt: NOW + 3_600_000 });
    expect(second).toHaveLength(1);
    expect(second[0]).toMatchObject({ kg: 79.5, inClothes: false });
    expect(DEFAULT_TARGET_WEIGHT_KG).toBe(72);
  });
});

describe("body weights in backups and the sheet", () => {
  it("round-trips through a JSON backup and keeps older backups working", async () => {
    const { parseBackup } = await import("./logic");
    const { buildSeed } = await import("./seed");
    const seed = buildSeed();
    const base = { version: 1, exportedAt: "2026-12-06T00:00:00.000Z", exercises: seed.exercises, templates: [], workouts: [], settings: {} };
    const withWeights = parseBackup(JSON.stringify({ ...base, bodyWeights: seedBodyWeightEntries() }));
    expect(withWeights.ok && withWeights.data.bodyWeights?.map((e) => e.kg)).toEqual([80.2, 79.9]);
    const old = parseBackup(JSON.stringify(base));
    expect(old.ok && old.data.bodyWeights).toBeUndefined();
    const junk = parseBackup(JSON.stringify({ ...base, bodyWeights: [{ kg: "x" }, { kg: 80, recordedAt: 5 }] }));
    expect(junk.ok && junk.data.bodyWeights).toEqual([{ id: "bw-5", kg: 80, recordedAt: 5, inClothes: false }]);
  });

  it("writes one sheet row per day with the clothes flag", async () => {
    const { bodyWeightsToRows } = await import("./sheet");
    expect(bodyWeightsToRows(seedBodyWeightEntries())).toEqual([
      { id: "bw-2026-11-27", date: "2026-11-27", kg: 80.2, in_clothes: "TRUE" },
      { id: "bw-2026-12-06", date: "2026-12-06", kg: 79.9, in_clothes: "TRUE" },
    ]);
  });
});
