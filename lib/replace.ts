import { isWarmup } from "./logic";
import type { Category, WorkoutExercise, WorkoutSet } from "./types";

/**
 * Exercises that train the same movement. Add a name to a group to offer it
 * as a substitute. Names must match the library.
 *
 * Incline press uses the library's closest matches: there is no separate
 * "Incline Machine Press" or "Low-to-High Cable Fly".
 */
export const SIMILARITY_GROUPS: Record<string, readonly string[]> = {
  "incline-press": [
    "Incline Bench Press (Barbell)",
    "Incline Bench Press (Dumbbell)",
    "Incline Smith Press",
    "Iso-Lateral Incline Press",
    "Incline DB press (neutral)",
    "Incline machine chest press",
    "Chest Press (Machine)",
    "Bench Press (Dumbbell)",
    "Pec Deck (Machine)",
  ],
  "flat-press": [
    "Bench Press (Barbell)",
    "Bench Press (Dumbbell)",
    "Bench Press (Smith)",
    "Chest Press (Machine)",
    "Iso-Lateral Chest Press",
    "Neutral-grip DB bench press",
    "Push Up",
    "Dip",
  ],
  "decline-press": ["Decline Bench Press (Barbell)", "Bench Press (Barbell)", "Chest Press (Machine)"],
  "chest-fly": ["Chest Fly (Dumbbell)", "Pec Deck (Machine)", "Dumbbell Pullover"],
  "shoulder-press": [
    "Overhead Press (Barbell)",
    "Military Press (Barbell)",
    "Shoulder Press (Dumbbell)",
    "Shoulder Press (Machine)",
    "Arnold Press (Dumbbell)",
  ],
  "lateral-raise": ["Lateral Raise (Dumbbell)", "Lateral Raise (Cable)", "Machine lateral raise", "Seated DB lateral raise", "Front Raise (Dumbbell)", "Y Raise"],
  "rear-delt": ["Face Pull (Cable)", "Reverse Fly (Dumbbell)", "Reverse pec deck", "Cable rear-delt fly"],
  squat: [
    "Squat (Barbell)",
    "Front Squat (Barbell)",
    "Goblet Squat (Dumbbell)",
    "Hack Squat (Machine)",
    "Smith squat",
    "Belt squat",
    "Leg Press (Machine)",
    "Single-leg leg press",
    "Zercher Squat (Barbell)",
  ],
  hinge: ["Romanian Deadlift (Barbell)", "Deadlift (Barbell)", "Good Morning (Barbell)", "Sumo Deadlift (Barbell)"],
  "hip-thrust": ["Hip Thrust (Barbell)", "Glute Bridge", "Hip thrust machine", "Smith hip thrust", "Barbell glute bridge"],
  lunge: ["Lunge (Barbell)", "Lunge (Dumbbell)", "Walking Lunge (Dumbbell)", "Bulgarian Split Squat (Dumbbell)", "Step Up (Dumbbell)"],
  "leg-curl": ["Leg Curl (Machine)", "Seated Leg Curl", "Lying leg curl", "Single-leg seated curl", "Standing cable leg curl", "Nordic Curl"],
  "leg-extension": ["Leg Extension (Machine)", "Single-leg extension", "Cable leg extension"],
  calf: ["Standing Calf Raise", "Seated Calf Raise (Machine)", "Calf Press (Leg Press)"],
  "hip-adductor": ["Hip Adductor (Machine)", "Hip Abductor (Machine)"],
  row: [
    "Bent Over Row (Barbell)",
    "Bent Over Row (Dumbbell)",
    "Pendlay Row (Barbell)",
    "Single Arm Row (Dumbbell)",
    "Seated Row (Cable)",
    "Row (Machine)",
    "Iso-Lateral Low Row",
    "Single-arm cable row",
    "Chest-supported DB row",
    "Chest-supported T-bar row",
    "Inverted Row",
  ],
  pulldown: [
    "Lat Pulldown (Cable)",
    "Neutral or close-grip pulldown",
    "Iso-Lateral Pulldown",
    "Single-arm cable pulldown",
    "Straight-arm pulldown",
    "Assisted pull-up",
    "Pull Up",
    "Chin Up",
  ],
  curl: [
    "Bicep Curl (Barbell)",
    "Bicep Curl (Cable)",
    "Bicep Curl (Dumbbell)",
    "Hammer Curl (Dumbbell)",
    "EZ Bar Curl",
    "Preacher Curl (Barbell)",
    "Concentration Curl (Dumbbell)",
    "Incline Curl (Dumbbell)",
    "Machine preacher curl",
  ],
  triceps: [
    "Triceps Pushdown (Cable)",
    "Triceps Extension (Cable)",
    "Rope pushdown",
    "Overhead cable extension",
    "Single-arm cable pushdown",
    "Triceps extension machine",
    "Skull Crusher (Barbell)",
    "Overhead Triceps Extension (Dumbbell)",
    "Close Grip Bench Press (Barbell)",
    "Bench Dip",
  ],
  shrug: ["Shrug (Barbell)", "Shrug (Dumbbell)", "Upright Row (Barbell)"],
  crunch: ["Cable Crunch", "Machine crunch", "Weighted decline sit-up", "Crunch", "Sit Up", "Bicycle Crunch", "Knee Raise", "Hanging Leg Raise", "Ab Wheel"],
  forearm: ["Reverse Curl (Barbell)", "Wrist Curl (Barbell)"],
};

/** Load as a fraction of a barbell working weight. Dumbbells are per hand. */
export const EQUIPMENT_FACTOR: Record<Category, number> = {
  Barbell: 1,
  Smith: 0.95,
  Machine: 0.8,
  Cable: 0.5,
  Dumbbell: 0.4,
  Kettlebell: 0.4,
  Bodyweight: 0,
  Band: 0,
  Cardio: 0,
  Other: 0,
};

/** Plate or dumbbell step the suggestion is rounded to. */
export const EQUIPMENT_INCREMENT: Record<Category, number> = {
  Barbell: 2.5,
  Smith: 2.5,
  Machine: 2.5,
  Cable: 1.25,
  Dumbbell: 2,
  Kettlebell: 2,
  Bodyweight: 1,
  Band: 1,
  Cardio: 1,
  Other: 2.5,
};

/**
 * Fallback for custom exercises that are not in any group: match on words in
 * the name. Order matters; the first match wins.
 */
export const KEYWORD_GROUPS: readonly [RegExp, string][] = [
  [/incline.*(press|bench)|(press|bench).*incline/i, "incline-press"],
  [/decline/i, "decline-press"],
  [/(fly|flye|pec deck|crossover)/i, "chest-fly"],
  [/(shoulder|overhead|military|arnold).*press|press.*shoulder/i, "shoulder-press"],
  [/(lateral|side|front|y) raise/i, "lateral-raise"],
  [/(face pull|rear delt|reverse fly)/i, "rear-delt"],
  [/(chest press|bench press|push ?up|\bdip)/i, "flat-press"],
  [/(pulldown|pull ?down|pull ?up|chin ?up)/i, "pulldown"],
  [/row/i, "row"],
  [/(hip thrust|glute bridge)/i, "hip-thrust"],
  [/(lunge|split squat|step up)/i, "lunge"],
  [/(squat|leg press|hack)/i, "squat"],
  [/(deadlift|rdl|good morning|hinge)/i, "hinge"],
  [/(leg curl|hamstring curl|nordic)/i, "leg-curl"],
  [/leg extension/i, "leg-extension"],
  [/calf/i, "calf"],
  [/(adductor|abductor)/i, "hip-adductor"],
  [/(tricep|pushdown|skull|kickback)/i, "triceps"],
  [/curl/i, "curl"],
  [/shrug/i, "shrug"],
  [/(crunch|sit up|leg raise|knee raise|ab wheel)/i, "crunch"],
  [/press/i, "flat-press"],
];

export function similarExerciseNames(name: string): string[] {
  for (const names of Object.values(SIMILARITY_GROUPS)) {
    if (names.includes(name)) return names.filter((item) => item !== name);
  }
  for (const [pattern, key] of KEYWORD_GROUPS) {
    if (pattern.test(name)) return (SIMILARITY_GROUPS[key] ?? []).filter((item) => item !== name);
  }
  return [];
}

/** Custom exercises are often saved as "Other"; guess the equipment from the name. */
export function inferCategory(name: string, category: Category | null | undefined): Category {
  if (category && category !== "Other") return category;
  if (/(dumbbell|\bdb\b)/i.test(name)) return "Dumbbell";
  if (/smith/i.test(name)) return "Smith";
  if (/cable/i.test(name)) return "Cable";
  if (/barbell|\bbb\b/i.test(name)) return "Barbell";
  if (/(machine|iso-?lateral|hammer|plate|leg press|pec deck|hack)/i.test(name)) return "Machine";
  return category ?? "Other";
}

export function roundToIncrement(kg: number, increment: number): number {
  if (!(kg > 0) || !(increment > 0)) return 0;
  const steps = Math.round(kg / increment);
  return Math.round(steps * increment * 100) / 100;
}

export interface WeightAdvice {
  kg: number;
  /** Reps from his own log. Null when the weight is only an estimate. */
  reps: number | null;
  suggested: boolean;
}

/**
 * Prefer the last logged top set for the replacement. Otherwise convert the
 * weight on the exercise being replaced. `suggested` is true only for estimates.
 */
export function adviseReplacement(input: {
  history: { kg: number; reps: number } | null;
  sourceKg: number;
  sourceCategory: Category;
  targetCategory: Category;
}): WeightAdvice | null {
  if (input.history && (input.history.kg > 0 || input.history.reps > 0)) {
    return { kg: input.history.kg, reps: input.history.reps, suggested: false };
  }
  const from = EQUIPMENT_FACTOR[input.sourceCategory];
  const to = EQUIPMENT_FACTOR[input.targetCategory];
  if (!(input.sourceKg > 0) || !(from > 0)) return null;
  if (!(to > 0)) return { kg: 0, reps: null, suggested: true };
  const raw = input.sourceKg * (to / from);
  return {
    kg: roundToIncrement(raw, EQUIPMENT_INCREMENT[input.targetCategory]),
    reps: null,
    suggested: true,
  };
}

/** Last non-warm-up load on this block, which is what a conversion starts from. */
export function workingWeightKg(sets: { kg: number; setType?: WorkoutSet["setType"]; toFailure?: boolean }[]): number {
  const working = sets.filter((set) => !isWarmup(set) && set.kg > 0);
  return working.length ? working[working.length - 1]!.kg : 0;
}

function withAdvisedWeight(sets: WorkoutSet[], advisedKg: number | null): WorkoutSet[] {
  if (advisedKg == null) return sets;
  return sets.map((set) => (isWarmup(set) ? set : { ...set, kg: advisedKg }));
}

/**
 * Swaps the exercise in place. Completed sets stay on the original exercise.
 * The replacement keeps the same set count, reps, and set types.
 */
export function replaceWorkoutExercise(
  entry: WorkoutExercise,
  nextExerciseId: string,
  advisedKg: number | null,
  id: () => string,
): WorkoutExercise[] {
  const planned = withAdvisedWeight(
    entry.sets.map((set) => ({ ...set, id: id(), completed: false })),
    advisedKg,
  );
  const completed = entry.sets.filter((set) => set.completed);
  if (completed.length === 0) {
    return [
      {
        ...entry,
        exerciseId: nextExerciseId,
        sets: withAdvisedWeight(entry.sets, advisedKg),
      },
    ];
  }
  return [
    { ...entry, sets: completed },
    {
      ...entry,
      id: id(),
      exerciseId: nextExerciseId,
      sets: planned,
    },
  ];
}
