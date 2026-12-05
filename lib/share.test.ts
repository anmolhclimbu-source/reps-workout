import { describe, expect, it, vi } from "vitest";
import { localTs } from "./format";
import { formatWorkoutShare, shareOrCopy } from "./share";
import type { ShareWorkout } from "./share";

const started = localTs(2026, 12, 4, 18, 2);
const finished = started + (60 + 39) * 60_000;

function workout(overrides: Partial<ShareWorkout> = {}): ShareWorkout {
  return {
    name: "Upper Short",
    startedAt: started,
    finishedAt: finished,
    exercises: [
      {
        exerciseId: "incline",
        notes: "Hard stop 21:30",
        sets: [
          { kg: 20, reps: 8, completed: true, setType: "warmup" },
          { kg: 50, reps: 8, completed: true, setType: "normal" },
          { kg: 50, reps: 8, completed: true },
          { kg: 50, reps: 6, completed: true, setType: "failure" },
        ],
      },
      {
        exerciseId: "crunch",
        notes: "  ",
        sets: [
          { kg: 20, reps: 12, completed: true, setType: "drop" },
          { kg: 0, reps: 8, completed: false },
        ],
      },
      {
        exerciseId: "empty",
        notes: "Skipped today.",
        sets: [],
      },
    ],
    ...overrides,
  };
}

describe("formatWorkoutShare", () => {
  it("writes a compact chat summary with every set", () => {
    const text = formatWorkoutShare(workout(), (id) =>
      id === "incline" ? "Incline Smith Press" : id === "crunch" ? "Cable Crunch" : "Face Pull",
    );
    expect(text).toBe(
      [
        "Upper Short",
        "Friday, 4 Dec 2026",
        "18:02–19:41 · 1h 39m",
        "",
        "Incline Smith Press",
        "Hard stop 21:30",
        "W. 20 kg × 8",
        "1. 50 kg × 8",
        "2. 50 kg × 8",
        "F. 50 kg × 6",
        "",
        "Cable Crunch",
        "D. 20 kg × 12",
        "2. 8 reps · not done",
        "",
        "Face Pull",
        "Skipped today.",
      ].join("\n"),
    );
  });

  it("marks a legacy to-failure set with F", () => {
    const text = formatWorkoutShare(
      workout({
        exercises: [{ exerciseId: "curl", sets: [{ kg: 30, reps: 8, completed: true, toFailure: true }] }],
      }),
      () => "Bicep Curl",
    );
    expect(text).toContain("F. 30 kg × 8");
  });

  it("uses the start time when the workout has no end yet", () => {
    const text = formatWorkoutShare(workout({ finishedAt: null, exercises: [] }), () => "Exercise");
    expect(text).toBe(["Upper Short", "Friday, 4 Dec 2026", "18:02–18:02 · 1s"].join("\n"));
  });
});

describe("shareOrCopy", () => {
  it("opens the share sheet and does not copy", async () => {
    const share = vi.fn(async () => {});
    const copy = vi.fn(async () => {});
    await expect(shareOrCopy("hello", { share, copy })).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ text: "hello" });
    expect(copy).not.toHaveBeenCalled();
  });

  it("stays quiet when the sheet is dismissed", async () => {
    const share = vi.fn(async () => {
      throw Object.assign(new Error("abort"), { name: "AbortError" });
    });
    const copy = vi.fn(async () => {});
    await expect(shareOrCopy("hello", { share, copy })).resolves.toBe("dismissed");
    expect(copy).not.toHaveBeenCalled();
  });

  it("copies when share is missing or fails", async () => {
    const copy = vi.fn(async () => {});
    await expect(shareOrCopy("hello", { copy })).resolves.toBe("copied");
    const share = vi.fn(async () => {
      throw new Error("unsupported");
    });
    await expect(shareOrCopy("hello", { share, copy })).resolves.toBe("copied");
    expect(copy).toHaveBeenCalledTimes(2);
  });
});
