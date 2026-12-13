import { describe, expect, it } from "vitest";
import { buildActivity, calendarDaysBetween } from "./activity";
import { seedBodyWeightEntries } from "./body-weight";
import { localTs } from "./format";
import { COACH_ROWS, canonicalExerciseName, ensureCoachExercises } from "./coach";
import { resolveMuscles } from "./muscle-map";
import { colorLevel, focusFill, focusStatus, FOCUS_COLORS, rankFromFraction } from "./muscles";
import {
  FALLBACK_BODY_KG,
  SECONDARY_RANK_WEIGHT,
  bodyKgFor,
  buildRankReport,
  celebrateCompletedSet,
  performanceFraction,
  sessionCelebration,
  standardFor,
} from "./ranks";
import { FALLBACK_BODY_KG as RIDE_FALLBACK } from "./ride";
import { buildSeed, libraryExercises } from "./seed";
import { buildStreak, daySpan, streakMessage } from "./streak";
import { startOfLocalDay } from "./stats";
import type { BodyPart, Exercise, Workout, WorkoutSet } from "./types";

const QUIET = new Set([
  "Aerobics",
  "Jump Rope",
  "Hip Flexor Stretch",
  "Couch stretch",
  "Half-kneeling hip flexor stretch",
]);

const EXPECTED: Record<string, string> = {
  "Bench Press (Barbell)": "chest",
  "Incline Smith Press": "chest",
  "Pec Deck (Machine)": "chest",
  "Cable Lateral Raise": "sideDelts",
  "Lateral Raise (Cable)": "sideDelts",
  "Face Pull (Cable)": "rearDelts",
  "Lat Pulldown (Cable)": "lats",
  "Lat Pulldown": "lats",
  "Seated Cable Row": "lats",
  "Seated Row (Cable)": "lats",
  "Barbell Curl": "biceps",
  "Bicep Curl (Barbell)": "biceps",
  "Squat (Barbell)": "quads",
  "Barbell Squat": "quads",
  "Romanian Deadlift (Barbell)": "hamstrings",
  "Romanian Deadlift": "hamstrings",
  "Hip Thrust (Barbell)": "glutes",
  "Barbell Hip Thrust": "glutes",
  "Standing Calf Raise": "calves",
  "Calf Raise (Leg Press)": "calves",
  "Cable Crunch": "abs",
  "Captain's Chair Leg Raise": "abs",
  "Hanging Leg Raise": "abs",
  "Triceps Pushdown (Cable)": "triceps",
  "Cable Triceps Extension": "triceps",
  "Deadlift (Barbell)": "lowerBack",
  "Shrug (Barbell)": "traps",
  "Wrist Curl (Barbell)": "forearms",
  "Reverse Fly (Dumbbell)": "rearDelts",
  "Shoulder Press (Dumbbell)": "frontDelts",
  "DB Shoulder Press": "frontDelts",
  "Hammer Curl (Dumbbell)": "biceps",
  "Back Extension": "lowerBack",
  "Pull Up": "lats",
  Dip: "chest",
  "Bench Dip": "triceps",
  "Leg Extension (Machine)": "quads",
  "Leg Curl (Machine)": "hamstrings",
  "Seated Leg Curl": "hamstrings",
  "Leg Press (Machine)": "quads",
  "Incline Curl (Dumbbell)": "biceps",
  "Close Grip Bench Press (Barbell)": "triceps",
  "Upright Row (Barbell)": "sideDelts",
};

function exercise(name: string, bodyPart: BodyPart = "Chest", category: Exercise["category"] = "Barbell"): Exercise {
  return { id: name, name, bodyPart, category, custom: false };
}

function set(kg: number, reps: number, completed = true, setType?: WorkoutSet["setType"]): WorkoutSet {
  return { id: `${kg}-${reps}-${setType ?? "n"}`, kg, reps, completed, ...(setType ? { setType } : {}) };
}

function session(id: string, start: number, exercises: { exercise: Exercise; sets: WorkoutSet[] }[], finished = true): Workout {
  return {
    id,
    name: id,
    templateId: null,
    startedAt: start,
    finishedAt: finished ? start + 60 * 60_000 : null,
    rest: null,
    exercises: exercises.map((entry, index) => ({
      id: `${id}-e${index}`,
      exerciseId: entry.exercise.id,
      restS: 60,
      notes: "",
      sets: entry.sets,
    })),
  };
}

describe("muscle mapping", () => {
  it("maps the library, coach plan, and aliases, and leaves cardio and stretches blank", () => {
    const library = ensureCoachExercises(libraryExercises());
    for (const entry of library) {
      const hit = resolveMuscles(entry.name, entry.bodyPart);
      if (QUIET.has(entry.name) || entry.bodyPart === "Cardio") expect(hit.primary, entry.name).toBeNull();
      else expect(hit.primary, entry.name).not.toBeNull();
    }
    for (const [name, primary] of Object.entries(EXPECTED)) {
      const body: BodyPart = "Full Body";
      expect(resolveMuscles(name, body).primary, name).toBe(primary);
    }
    for (const row of COACH_ROWS) {
      const canonical = canonicalExerciseName(row.exercise);
      expect(resolveMuscles(row.exercise, "Full Body").primary, row.exercise).toBe(
        resolveMuscles(canonical, "Full Body").primary,
      );
      expect(resolveMuscles(row.exercise, "Full Body").primary, row.exercise).not.toBeNull();
    }
  });

  it("falls back to the body part for custom names and keywords when it can", () => {
    expect(resolveMuscles("Landmine Press", "Shoulders").primary).toBe("frontDelts");
    expect(resolveMuscles("Mystery Machine", "Legs").primary).toBe("quads");
    expect(resolveMuscles("Evening Spin", "Cardio").primary).toBeNull();
    expect(resolveMuscles("Rear Delt Swing", "Shoulders").primary).toBe("rearDelts");
    const bench = resolveMuscles("Bench Press (Barbell)", "Chest");
    expect(bench.secondary).toEqual(["frontDelts", "triceps"]);
  });
});

describe("activity colour decay", () => {
  it("buckets days since the last session", () => {
    expect(focusStatus(0)).toBe("active");
    expect(focusStatus(2)).toBe("active");
    expect(focusStatus(3)).toBe("fresh");
    expect(focusStatus(6)).toBe("fresh");
    expect(focusStatus(7)).toBe("fading");
    expect(focusStatus(13)).toBe("fading");
    expect(focusStatus(14)).toBe("needs-focus");
    expect(focusStatus(null)).toBe("needs-focus");
  });

  it("keeps active brighter than fresh, fresh brighter than fading, and fading above grey", () => {
    for (const sets of [0, 4, 12, 40]) {
      expect(colorLevel("active", sets)).toBeGreaterThan(colorLevel("fresh", sets));
      expect(colorLevel("fresh", sets)).toBeGreaterThan(colorLevel("fading", sets));
      expect(colorLevel("fading", sets)).toBeGreaterThan(colorLevel("needs-focus", sets));
    }
    expect(colorLevel("active", 0)).toBeGreaterThan(colorLevel("fresh", 100));
    expect(colorLevel("fresh", 0)).toBeGreaterThan(colorLevel("fading", 100));
    expect(colorLevel("active", 12)).toBeGreaterThan(colorLevel("active", 0));
    expect(focusFill("needs-focus", 20)).toBe(FOCUS_COLORS["needs-focus"]);
    expect(focusFill("active", 12)).not.toBe(focusFill("fading", 12));
    expect(focusFill("fresh", 8)).not.toBe(focusFill("needs-focus", 8));
  });

  it("fades logged history and counts primary sets fully and secondary sets by half", () => {
    const now = localTs(2026, 6, 20, 12, 0);
    const bench = exercise("Bench Press (Barbell)");
    const curl = exercise("Bicep Curl (Barbell)", "Biceps");
    const today = session("today", now - 60 * 60_000, [{ exercise: bench, sets: [set(60, 8), set(20, 10, true, "warmup"), set(40, 8, false)] }]);
    const fresh = session("fresh", localTs(2026, 6, 16, 9, 0), [{ exercise: curl, sets: [set(30, 8)] }]);
    const fading = session("fading", localTs(2026, 6, 10, 9, 0), [{ exercise: bench, sets: [set(50, 5)] }]);
    const old = session("old", localTs(2026, 5, 1, 9, 0), [{ exercise: bench, sets: [set(80, 3)] }]);
    const report = buildActivity([today, fresh, fading, old], [bench, curl], now);
    expect(report.byMuscle.chest.status).toBe("active");
    expect(report.byMuscle.chest.daysAgo).toBe(0);
    expect(report.byMuscle.chest.sets7).toBe(1);
    expect(report.byMuscle.chest.weighted14).toBe(2);
    expect(report.byMuscle.frontDelts.weighted14).toBe(1);
    expect(report.byMuscle.frontDelts.sets14).toBe(2);
    expect(report.byMuscle.biceps.status).toBe("fresh");
    expect(report.byMuscle.biceps.daysAgo).toBe(4);
    expect(calendarDaysBetween(localTs(2026, 6, 10, 9, 0), now)).toBe(10);
    expect(report.byMuscle.chest.recent.map((hit) => hit.name)).toContain("Bench Press (Barbell)");
    const onlyOld = buildActivity([old], [bench], now);
    expect(onlyOld.byMuscle.chest.status).toBe("needs-focus");
    expect(onlyOld.byMuscle.chest.daysAgo).toBeGreaterThanOrEqual(14);
    expect(onlyOld.needsFocus).toBe(15);
  });

  it("lights the seeded history: upper body fading on 13 Dec, legs already grey", () => {
    const now = localTs(2026, 12, 13, 12, 0);
    const seed = buildSeed();
    const report = buildActivity(seed.workouts, seed.exercises, now);
    expect(report.byMuscle.chest.status).toBe("fading");
    expect(report.byMuscle.chest.daysAgo).toBe(13);
    expect(report.byMuscle.chest.sets7).toBe(0);
    expect(report.byMuscle.chest.sets14).toBeGreaterThan(0);
    expect(report.byMuscle.lats.status).toBe("fading");
    expect(report.byMuscle.biceps.status).toBe("fading");
    expect(report.byMuscle.quads.status).toBe("needs-focus");
    expect(report.byMuscle.quads.daysAgo).toBe(28);
    expect(report.byMuscle.hamstrings.status).toBe("needs-focus");
    expect(report.byMuscle.glutes.status).toBe("needs-focus");
    expect(report.byMuscle.abs.status).toBe("needs-focus");
    expect(report.fresh + report.active + report.fading + report.needsFocus).toBe(15);
  });
});

describe("strength ranks", () => {
  const bench = standardFor("Bench Press (Barbell)", "Chest");

  it("uses 75 kg only when no body weight is logged, matching the ride fallback", () => {
    expect(FALLBACK_BODY_KG).toBe(75);
    expect(FALLBACK_BODY_KG).toBe(RIDE_FALLBACK);
    expect(bodyKgFor([], localTs(2026, 12, 1)).fallback).toBe(true);
    expect(bodyKgFor([], localTs(2026, 12, 1)).kg).toBe(75);
    const later = { id: "bw", kg: 80.2, recordedAt: localTs(2026, 11, 27, 8, 0), inClothes: true };
    const before = bodyKgFor([later], localTs(2026, 11, 12, 10, 0));
    expect(before.fallback).toBe(false);
    expect(before.kg).toBe(80.2);
    const after = bodyKgFor(
      [later, { id: "bw2", kg: 79.9, recordedAt: localTs(2026, 12, 6, 8, 0), inClothes: true }],
      localTs(2026, 12, 13, 12, 0),
    );
    expect(after.kg).toBe(79.9);
  });

  it("places a 70 kg × 5 bench at 75 kg in Gold III and a light bench below Iron", () => {
    const strong = performanceFraction(70, 5, bench, 75);
    const light = performanceFraction(25, 5, bench, 75);
    const elite = performanceFraction(130, 3, bench, 75);
    expect(strong).not.toBeNull();
    expect(rankFromFraction(strong!)?.label).toBe("Gold III");
    expect(rankFromFraction(light!)).toBeNull();
    expect(rankFromFraction(elite!)?.label).toBe("Symmetric III");
    expect(performanceFraction(70, 5, bench, 75)!).toBeGreaterThan(performanceFraction(70, 5, bench, 100)!);
  });

  it("scores pull-ups against bodyweight and ignores warm-up sets", () => {
    const pull = standardFor("Pull Up", "Back");
    const eight = performanceFraction(0, 8, pull, 75)!;
    const one = performanceFraction(0, 1, pull, 75)!;
    expect(rankFromFraction(eight)).not.toBeNull();
    expect(eight).toBeGreaterThan(one);
    const lift = exercise("Bench Press (Barbell)");
    const report = buildRankReport(
      [session("w", localTs(2026, 1, 1), [{ exercise: lift, sets: [set(100, 5, true, "warmup"), set(40, 5)] }])],
      [lift],
      [],
    );
    expect(report.fallbackBodyKg).toBe(true);
    expect(report.muscles.chest.rank?.label).toBe("Iron III");
    expect(report.lifts).toHaveLength(1);
  });

  it("gives secondary muscles a discounted score", () => {
    const face = exercise("Face Pull (Cable)", "Shoulders", "Cable");
    const report = buildRankReport(
      [session("w", localTs(2026, 1, 2), [{ exercise: face, sets: [set(14, 15)] }])],
      [face],
      [],
    );
    expect(report.muscles.rearDelts.fraction).toBeGreaterThan(0);
    expect(report.muscles.traps.fraction).toBeCloseTo(report.muscles.rearDelts.fraction * SECONDARY_RANK_WEIGHT, 5);
    expect(report.muscles.rearDelts.exerciseName).toBe("Face Pull (Cable)");
  });

  it("celebrates a tier crossing and a PR, and skips a set that does neither", () => {
    const lift = exercise("Bench Press (Barbell)");
    const first = session("old", localTs(2026, 2, 1), [{ exercise: lift, sets: [set(40, 5)] }]);
    const quiet = celebrateCompletedSet({
      workouts: [first],
      exercises: [lift],
      bodyWeights: [],
      exercise: lift,
      set: set(40, 5),
      at: localTs(2026, 3, 1),
      workoutId: "new",
    });
    expect(quiet).toBeNull();
    const jump = celebrateCompletedSet({
      workouts: [first],
      exercises: [lift],
      bodyWeights: [],
      exercise: lift,
      set: set(70, 5),
      at: localTs(2026, 3, 1),
      workoutId: "new",
    });
    expect(jump?.rankUps.some((change) => change.kind === "lift" && change.toLabel === "Gold III" && change.fromLabel === "Iron III")).toBe(true);
    expect(jump?.prs[0]?.label).toBe("70 kg × 5");
    const warmup = celebrateCompletedSet({
      workouts: [],
      exercises: [lift],
      bodyWeights: [],
      exercise: lift,
      set: set(70, 5, true, "warmup"),
      at: localTs(2026, 3, 1),
      workoutId: "new",
    });
    expect(warmup).toBeNull();
  });

  it("rolls a whole session up to the net tier change", () => {
    const lift = exercise("Bench Press (Barbell)");
    const prior = session("old", localTs(2026, 2, 1), [{ exercise: lift, sets: [set(40, 5)] }]);
    const next = session("new", localTs(2026, 3, 1), [{ exercise: lift, sets: [set(50, 5), set(70, 5)] }]);
    const party = sessionCelebration(next, [prior, next], [lift], []);
    const liftUp = party?.rankUps.find((change) => change.kind === "lift");
    expect(liftUp?.fromLabel).toBe("Iron III");
    expect(liftUp?.toLabel).toBe("Gold III");
    expect(party?.prs.map((pr) => pr.name)).toEqual(["Bench Press (Barbell)"]);
  });

  it("ranks the seeded bench against the logged body weight", () => {
    const now = localTs(2026, 12, 13, 12, 0);
    const seed = buildSeed();
    const report = buildRankReport(seed.workouts, seed.exercises, seedBodyWeightEntries(), now);
    expect(report.fallbackBodyKg).toBe(false);
    expect(report.bodyKg).toBe(79.9);
    expect(report.muscles.chest.rank).not.toBeNull();
    expect(report.muscles.quads.rank).not.toBeNull();
    expect(report.lifts.some((lift) => lift.name === "Squat (Barbell)" && lift.rank)).toBe(true);
  });
});

describe("rest-day streak", () => {
  function gym(start: number, id = `g-${start}`): Workout {
    return session(id, start, [{ exercise: exercise("Squat (Barbell)", "Legs"), sets: [set(100, 5)] }]);
  }
  function ride(start: number): Workout {
    return {
      ...session(`r-${start}`, start, []),
      name: "Ride",
      exercises: [],
      ride: { direction: "in", distanceKm: 8, movingS: 1800, kcal: 150, bodyKg: 79.9 },
    };
  }

  it("counts training days, allows two rest days, and resets on the third", () => {
    const today = localTs(2026, 12, 13, 18, 0);
    expect(daySpan(localTs(2026, 12, 10, 9, 0), today)).toBe(3);
    const mon = localTs(2026, 12, 7, 9, 0);
    const tue = localTs(2026, 12, 8, 9, 0);
    const fri = localTs(2026, 12, 11, 9, 0);
    const kept = buildStreak([gym(mon), gym(tue), gym(fri)], today);
    expect(kept.current).toBe(3);
    expect(kept.restDaysUsed).toBe(2);
    expect(kept.status).toBe("rest-2");
    expect(kept.message).toBe(streakMessage("rest-2"));
    expect(kept.message).toBe("2 rest days used — train today to keep streak");

    const oneRest = buildStreak([gym(localTs(2026, 12, 12, 9, 0))], today);
    expect(oneRest.current).toBe(1);
    expect(oneRest.status).toBe("rest-1");
    expect(oneRest.message).toBe("1 rest day used — train within 2 days to keep streak");

    const trained = buildStreak([gym(today)], today);
    expect(trained.status).toBe("trained-today");
    expect(trained.current).toBe(1);
    expect(trained.restDaysUsed).toBe(0);

    const reset = buildStreak([gym(localTs(2026, 12, 10, 9, 0))], today);
    expect(reset.current).toBe(0);
    expect(reset.status).toBe("broken");
    expect(reset.longest).toBe(1);

    const empty = buildStreak([], today);
    expect(empty.status).toBe("none");
    expect(empty.current).toBe(0);
    expect(empty.longest).toBe(0);
  });

  it("keeps a chain across two rest days and splits it across three", () => {
    const today = localTs(2026, 12, 7, 18, 0);
    const chain = buildStreak(
      [gym(localTs(2026, 12, 1, 8, 0)), gym(localTs(2026, 12, 4, 8, 0)), gym(localTs(2026, 12, 7, 8, 0))],
      today,
    );
    expect(chain.current).toBe(3);
    expect(chain.longest).toBe(3);

    const broken = buildStreak(
      [gym(localTs(2026, 12, 1, 8, 0)), gym(localTs(2026, 12, 5, 8, 0))],
      localTs(2026, 12, 5, 18, 0),
    );
    expect(broken.current).toBe(1);
    expect(broken.longest).toBe(1);
  });

  it("counts a ride, ignores an unfinished workout, and paints the calendar", () => {
    const today = localTs(2026, 12, 9, 12, 0);
    const open = session("open", localTs(2026, 12, 8, 9, 0), [{ exercise: exercise("Squat (Barbell)", "Legs"), sets: [set(100, 5)] }], false);
    const snapshot = buildStreak([gym(localTs(2026, 12, 7, 9, 0)), ride(localTs(2026, 12, 9, 7, 0)), open], today);
    expect(snapshot.current).toBe(2);
    expect(snapshot.status).toBe("trained-today");
    const flat = snapshot.weeks.flat();
    expect(snapshot.weeks).toHaveLength(20);
    expect(snapshot.weeks[0]).toHaveLength(7);
    const gymDay = flat.find((day) => day.ts === startOfLocalDay(localTs(2026, 12, 7, 9, 0)));
    const rideDay = flat.find((day) => day.ts === startOfLocalDay(today));
    const future = flat.find((day) => day.ts === startOfLocalDay(localTs(2026, 12, 13, 9, 0)));
    expect(gymDay?.kind).toBe("gym");
    expect(rideDay?.kind).toBe("ride");
    expect(rideDay?.today).toBe(true);
    expect(future?.future).toBe(true);
    expect(future?.kind).toBeNull();

    const both = buildStreak([gym(today), ride(today)], today);
    const todayCell = both.weeks.flat().find((day) => day.today);
    expect(todayCell?.kind).toBe("both");
  });

  it("remembers the longest chain after a later one is shorter", () => {
    const early = [1, 2, 3, 4, 5].map((day) => gym(localTs(2026, 11, day, 8, 0), `e-${day}`));
    const later = [gym(localTs(2026, 12, 12, 8, 0)), gym(localTs(2026, 12, 13, 8, 0))];
    const snapshot = buildStreak([...early, ...later], localTs(2026, 12, 13, 18, 0));
    expect(snapshot.current).toBe(2);
    expect(snapshot.longest).toBe(5);
  });
});
