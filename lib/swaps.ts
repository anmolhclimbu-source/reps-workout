import { formatKg, formatSet } from "./format";
import type { Category } from "./types";

/** How a weight is logged when it is not the whole load on one bar. */
export type PerUnit = "side" | "hand" | "arm";

export interface SwapOption {
  /** Library exercise name. Matched case-insensitively. */
  name: string;
  /** Equipment, used to round the suggestion. */
  category: Category;
  /** Multiplier on the source's working weight. */
  ratio?: number;
  /** A fixed suggestion in kg, for moves that do not scale with the source. */
  fixedKg?: number;
  /** Upper end when the suggestion is a range such as 2.5 to 5 kg. */
  fixedMaxKg?: number;
  /** Start from another exercise's logged weight instead of the source's. */
  basis?: { name: string; ratio: number; fallbackKg: number };
  bodyweight?: boolean;
  /** No safe number to give. Start light and adjust. */
  startLight?: boolean;
  /** The kg is the assistance, not the load. */
  assist?: boolean;
  per?: PerUnit;
  reps?: string;
  note?: string;
  /** Hide when the exercise is already in this session. */
  onlyIfNotInSession?: boolean;
}

export interface SwapSource {
  /** Every name this lift goes by in the library and in his templates. */
  names: readonly string[];
  /** Pulls: grip fails first, so every swap carries a straps note. */
  straps?: boolean;
  options: readonly SwapOption[];
}

export const FEELER_HINT = "First set is a feeler: about 3 reps in reserve, then adjust.";
export const STRAPS_NOTE = "Use straps";

type Extra = Partial<Omit<SwapOption, "name" | "category">>;
const opt = (name: string, category: Category, extra: Extra = {}): SwapOption => ({ name, category, ...extra });

// Incline press options. Ratios are against the per-side load of the plate
// machine. Smith is about 2.5x per side, so per side is Smith / 2.5.
function inclineOptions(perSideFactor: number, first?: SwapOption): SwapOption[] {
  const f = perSideFactor;
  return [
    ...(first ? [first] : []),
    opt("Incline DB press (neutral)", "Dumbbell", { ratio: 1 * f, per: "hand", note: "30°, neutral grip" }),
    opt("Incline Smith Press", "Smith", { ratio: 2.5 * f, note: "30° bench. Plates, plus the bar" }),
    opt("Incline machine chest press", "Machine", { ratio: 2 * f }),
    opt("Low-to-high cable fly", "Cable", { fixedKg: 5, per: "side", reps: "12–15 reps" }),
    opt("Incline Bench Press (Barbell)", "Barbell", {
      basis: { name: "Bench Press (Barbell)", ratio: 0.7, fallbackKg: 45 },
      note: "About 70% of your flat bench",
    }),
  ];
}

const LATERAL_RAISE_OPTIONS: SwapOption[] = [
  opt("Lateral Raise (Cable)", "Cable", { fixedKg: 2.5, fixedMaxKg: 5, note: "Single arm" }),
  opt("Machine lateral raise", "Machine", { startLight: true, reps: "15 reps", note: "Start light" }),
  opt("Lean-away DB lateral raise", "Dumbbell", { ratio: 1 }),
  opt("Seated DB lateral raise", "Dumbbell", { ratio: 1 }),
];

/**
 * Fitness Coach's swap list, in his order of preference. Takes priority over
 * SIMILARITY_GROUPS for every source named here.
 */
export const SWAP_SOURCES: readonly SwapSource[] = [
  {
    names: ["Bench Press (Barbell)", "Bench Press", "Barbell Bench Press", "Flat Bench Press"],
    options: [
      opt("Neutral-grip DB bench press", "Dumbbell", { ratio: 0.4, per: "hand", note: "Neutral grip is easier on the wrists" }),
      opt("Iso-Lateral Chest Press", "Machine", { ratio: 0.4, per: "side" }),
      opt("Chest Press (Machine)", "Machine", { ratio: 0.8 }),
      opt("Bench Press (Smith)", "Smith", { ratio: 0.95 }),
      opt("Push Up", "Bodyweight", { bodyweight: true }),
    ],
  },
  {
    names: ["Iso-Lateral Incline Press", "Iso Lateral Incline Press", "Isolateral Incline Press"],
    options: inclineOptions(1),
  },
  {
    // Smith load is about 2.5x the per-side load, so everything is scaled by 1 / 2.5.
    names: ["Incline Smith Press", "Smith Incline Press"],
    options: inclineOptions(
      0.4,
      opt("Iso-Lateral Incline Press", "Machine", { ratio: 0.4, per: "side" }),
    ),
  },
  {
    names: ["Lat Pulldown (Cable)", "Lat Pulldown", "Lat Pull Down"],
    straps: true,
    options: [
      opt("Neutral or close-grip pulldown", "Cable", { ratio: 1 }),
      opt("Iso-Lateral Pulldown", "Machine", { ratio: 0.4, per: "side" }),
      opt("Single-arm cable pulldown", "Cable", { ratio: 0.45, per: "arm" }),
      opt("Assisted pull-up", "Machine", {
        fixedKg: 25,
        assist: true,
        note: "Assist = bodyweight minus pulldown weight",
      }),
      opt("Straight-arm pulldown", "Cable", { ratio: 0.4 }),
    ],
  },
  {
    names: ["Seated Row (Cable)", "Seated Cable Row", "Cable Row", "Seated Row"],
    straps: true,
    options: [
      opt("Row (Machine)", "Machine", { ratio: 0.8, note: "Chest-supported, neutral grip" }),
      opt("Iso-Lateral Low Row", "Machine", { ratio: 0.4, per: "side" }),
      opt("Single-arm cable row", "Cable", { ratio: 0.45, per: "arm" }),
      opt("Chest-supported DB row", "Dumbbell", { ratio: 0.35, per: "hand" }),
      opt("Chest-supported T-bar row", "Machine", { ratio: 0.6, note: "Plate-loaded" }),
    ],
  },
  {
    names: ["Lateral Raise (Dumbbell)", "Lateral Raise", "Lateral Raise (Cable)", "Cable Lateral Raise", "DB Lateral Raise"],
    options: LATERAL_RAISE_OPTIONS,
  },
  {
    names: ["Face Pull (Cable)", "Face Pull"],
    options: [
      opt("Reverse pec deck", "Machine", { ratio: 1 }),
      opt("Cable rear-delt fly", "Cable", { ratio: 0.35 }),
      opt("Chest-supported rear-delt DB raise", "Dumbbell", { ratio: 0.3, per: "hand" }),
      opt("Band pull-apart", "Band", { bodyweight: true }),
    ],
  },
  {
    names: ["Bicep Curl (Barbell)", "EZ Bar Curl", "Barbell Curl", "EZ Curl", "Curl"],
    options: [
      opt("Hammer Curl (Dumbbell)", "Dumbbell", { ratio: 0.4, per: "hand", note: "Wrist-friendly" }),
      opt("Bicep Curl (Cable)", "Cable", { ratio: 0.75, note: "Rope or EZ attachment" }),
      opt("Incline Curl (Dumbbell)", "Dumbbell", { ratio: 0.3, per: "hand" }),
      opt("Machine preacher curl", "Machine", { ratio: 0.7 }),
    ],
  },
  {
    names: [
      "Triceps Pushdown (Cable)",
      "Triceps Extension (Cable)",
      "Triceps Pushdown",
      "Triceps Extension",
      "Tricep Pushdown",
    ],
    options: [
      opt("Rope pushdown", "Cable", { ratio: 0.9 }),
      opt("Overhead cable extension", "Cable", { ratio: 0.7, note: "Rope" }),
      opt("Single-arm cable pushdown", "Cable", { ratio: 0.45, per: "arm" }),
      opt("Triceps extension machine", "Machine", { ratio: 0.8 }),
      opt("Overhead Triceps Extension (Dumbbell)", "Dumbbell", { ratio: 0.4, note: "Two hands, one dumbbell" }),
    ],
  },
  {
    names: ["Squat (Barbell)", "Squat", "Barbell Squat", "Back Squat"],
    options: [
      opt("Hack Squat (Machine)", "Machine", { ratio: 0.6, note: "Plates" }),
      opt("Smith squat", "Smith", { ratio: 0.95 }),
      opt("Leg Press (Machine)", "Machine", { ratio: 1.5, onlyIfNotInSession: true, note: "Only if not already in this session" }),
      opt("Belt squat", "Machine", { ratio: 0.8 }),
      opt("Goblet Squat (Dumbbell)", "Dumbbell", { ratio: 0.3, reps: "12–15 reps" }),
    ],
  },
  {
    names: ["Hip Thrust (Barbell)", "Hip Thrust"],
    options: [
      opt("Hip thrust machine", "Machine", { ratio: 0.8 }),
      opt("Smith hip thrust", "Smith", { ratio: 0.95 }),
      opt("Barbell glute bridge", "Barbell", { ratio: 1 }),
      opt("Cable pull-through", "Cable", { ratio: 0.4 }),
      opt("Single-leg DB hip thrust", "Dumbbell", { ratio: 0.3 }),
    ],
  },
  {
    names: ["Leg Press (Machine)", "Leg Press"],
    options: [
      opt("Hack Squat (Machine)", "Machine", { ratio: 0.5 }),
      opt("Single-leg leg press", "Machine", { ratio: 0.45, note: "Each leg" }),
      opt("Smith squat", "Smith", { ratio: 0.6 }),
      opt("Bulgarian Split Squat (Dumbbell)", "Dumbbell", { ratio: 0.15, per: "hand" }),
      opt("Goblet Squat (Dumbbell)", "Dumbbell", { ratio: 0.2 }),
    ],
  },
  {
    names: ["Seated Leg Curl", "Seated Leg Curl (Machine)"],
    options: [
      opt("Lying leg curl", "Machine", { ratio: 0.75 }),
      opt("Single-leg seated curl", "Machine", { ratio: 0.45 }),
      opt("DB Romanian deadlift", "Dumbbell", { ratio: 0.3, per: "hand", reps: "8–10 reps" }),
      opt("Standing cable leg curl", "Cable", { ratio: 0.15 }),
      opt("Slider leg curl", "Bodyweight", { bodyweight: true }),
    ],
  },
  {
    names: ["Leg Extension (Machine)", "Leg Extension"],
    options: [
      opt("Single-leg extension", "Machine", { ratio: 0.45 }),
      opt("Cable leg extension", "Cable", { ratio: 0.15, note: "With an ankle strap" }),
      opt("Hack Squat (Machine)", "Machine", { ratio: 0.4, note: "Narrow stance" }),
      opt("Spanish squat", "Band", { bodyweight: true, note: "With a band" }),
    ],
  },
  {
    names: ["Hip Adductor (Machine)", "Hip Adductor"],
    options: [
      opt("Cable hip adduction", "Cable", { ratio: 0.15 }),
      opt("Goblet Squat (Dumbbell)", "Dumbbell", { ratio: 0.3, note: "Wide stance" }),
      opt("Copenhagen plank", "Bodyweight", { bodyweight: true }),
    ],
  },
  {
    names: ["Cable Crunch", "Cable Crunch (Cable)"],
    options: [
      opt("Machine crunch", "Machine", { ratio: 1 }),
      opt("Knee Raise", "Bodyweight", { bodyweight: true, note: "Hanging" }),
      opt("Weighted decline sit-up", "Other", { fixedKg: 5, fixedMaxKg: 10, note: "Hold a plate" }),
      opt("Ab Wheel", "Bodyweight", { bodyweight: true, note: "Rollout" }),
    ],
  },
  {
    names: ["Hip Flexor Stretch"],
    options: [
      opt("Couch stretch", "Bodyweight", { bodyweight: true }),
      opt("Half-kneeling hip flexor stretch", "Bodyweight", { bodyweight: true, note: "Squeeze the glute" }),
    ],
  },
];

/** Case, spacing and punctuation do not matter: "Iso-Lateral" equals "iso lateral". */
export function normaliseName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const SOURCE_INDEX = (() => {
  const index = new Map<string, SwapSource>();
  for (const source of SWAP_SOURCES) {
    for (const name of source.names) index.set(normaliseName(name), source);
  }
  return index;
})();

/** Finds Coach's swap entry by name or alias. Also tries the name without a "(Cable)" style suffix. */
export function findSwapSource(name: string): SwapSource | null {
  const full = SOURCE_INDEX.get(normaliseName(name));
  if (full) return full;
  const bare = name.replace(/\s*\([^)]*\)\s*$/, "");
  return bare && bare !== name ? (SOURCE_INDEX.get(normaliseName(bare)) ?? null) : null;
}

/** The option for this exercise name inside a source's list, if Coach listed it. */
export function findSwapOption(source: SwapSource, exerciseName: string): SwapOption | null {
  const wanted = normaliseName(exerciseName);
  return source.options.find((option) => normaliseName(option.name) === wanted) ?? null;
}

const PULL_PATTERN = /(pulldown|pull ?down|pull[- ]?up|chin[- ]?up|(^|[^a-z])row($|[^a-z]))/i;

/** Straps note: on every row and pulldown, whether it is the lift or the swap. */
export function needsStraps(sourceName: string, optionName: string, source?: SwapSource | null): boolean {
  const pull = (name: string) => PULL_PATTERN.test(name) && !/upright/i.test(name);
  return Boolean(source?.straps) || pull(sourceName) || pull(optionName);
}

/** Plate-loaded Iso-Lateral machines are logged per side. */
export function perUnitFor(name: string, option?: SwapOption | null): PerUnit | undefined {
  if (option?.per) return option.per;
  return /iso-?lateral/i.test(name) ? "side" : undefined;
}

export function roundTo(kg: number, increment: number): number {
  if (!(kg > 0) || !(increment > 0)) return 0;
  return Math.round(Math.round(kg / increment) * increment * 100) / 100;
}

const INCREMENT: Record<Category, number> = {
  Barbell: 2.5,
  Smith: 2.5,
  Machine: 2.5,
  Cable: 2.5,
  Dumbbell: 2,
  Kettlebell: 2,
  Bodyweight: 1,
  Band: 1,
  Cardio: 1,
  Other: 2.5,
};

export interface SwapAdvice {
  kg: number;
  reps: number | null;
  suggested: boolean;
  maxKg?: number;
  bodyweight?: boolean;
  startLight?: boolean;
  assist?: boolean;
}

/**
 * Own history wins. Without it, use Coach's number for this swap: bodyweight,
 * a fixed kg, a share of another lift, or his ratio against the source weight.
 * Always marked suggested, and null when there is nothing to base it on.
 */
export function adviseSwap(input: {
  option: SwapOption;
  history: { kg: number; reps: number } | null;
  sourceKg: number;
  /** Logged weight of option.basis.name, when he has any. */
  basisKg?: number | null;
}): SwapAdvice | null {
  const { option, history } = input;
  if (history && (history.kg > 0 || history.reps > 0)) {
    return { kg: history.kg, reps: history.reps, suggested: false };
  }
  if (option.bodyweight) return { kg: 0, reps: null, suggested: true, bodyweight: true };
  if (option.startLight) return { kg: 0, reps: null, suggested: true, startLight: true };
  if (option.fixedKg != null) {
    return {
      kg: option.fixedKg,
      reps: null,
      suggested: true,
      ...(option.fixedMaxKg != null ? { maxKg: option.fixedMaxKg } : {}),
      ...(option.assist ? { assist: true } : {}),
    };
  }
  const step = INCREMENT[option.category];
  if (option.basis) {
    const base = input.basisKg ?? 0;
    const kg = base > 0 ? roundTo(base * option.basis.ratio, step) : option.basis.fallbackKg;
    return { kg, reps: null, suggested: true };
  }
  if (option.ratio != null && input.sourceKg > 0) {
    return { kg: roundTo(input.sourceKg * option.ratio, step), reps: null, suggested: true };
  }
  return null;
}

/** What the weight column shows. `per` adds "per side", "per hand" or "per arm". */
export function adviceLabel(advice: SwapAdvice | null, per?: PerUnit): string {
  if (advice == null) return "No weight yet";
  const perText = per ? ` per ${per}` : "";
  if (!advice.suggested) return `${formatSet(advice.kg, advice.reps ?? 0)}${perText}`;
  if (advice.bodyweight) return "Bodyweight";
  if (advice.startLight) return "Start light";
  const range = advice.maxKg != null ? `${formatKg(advice.kg)}–${formatKg(advice.maxKg)}` : formatKg(advice.kg);
  if (advice.assist) return `${range} kg assist suggested`;
  return `${range} kg${perText} suggested`;
}
