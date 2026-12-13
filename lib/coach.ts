import { repsLowerBound, slugId } from "./logic";
import { SWAP_LIBRARY } from "./swap-library";
import type { BodyPart, Category, Exercise, Template, TemplateExercise } from "./types";

/** Coach names that are the same lift already in the library, so previous sets still show. */
export const COACH_EXERCISE_ALIASES: Record<string, string> = {
  "Lat Pulldown": "Lat Pulldown (Cable)",
  "Seated Cable Row": "Seated Row (Cable)",
  "Cable Lateral Raise": "Lateral Raise (Cable)",
  "Face Pull": "Face Pull (Cable)",
  "Cable Face Pull": "Face Pull (Cable)",
  "Leg Press": "Leg Press (Machine)",
  "Leg Extension": "Leg Extension (Machine)",
  "Hip Adductor": "Hip Adductor (Machine)",
  "Pec Deck": "Pec Deck (Machine)",
  "Chest Press Machine": "Chest Press (Machine)",
  "DB Shoulder Press": "Shoulder Press (Dumbbell)",
  "Cable Triceps Extension": "Triceps Extension (Cable)",
  "DB Overhead Triceps Extension": "Overhead Triceps Extension (Dumbbell)",
  "Single-Arm DB Row": "Single Arm Row (Dumbbell)",
  "Reverse Fly (Pec Deck)": "Reverse pec deck",
  "Barbell Curl": "Bicep Curl (Barbell)",
  "DB Hammer Curl": "Hammer Curl (Dumbbell)",
  "Barbell Squat": "Squat (Barbell)",
  "Barbell Hip Thrust": "Hip Thrust (Barbell)",
  "Romanian Deadlift": "Romanian Deadlift (Barbell)",
  "Calf Raise (Leg Press)": "Calf Press (Leg Press)",
};

export const COACH_NEW_EXERCISES: { name: string; bodyPart: BodyPart; category: Category }[] = [
  { name: "Incline Smith Press", bodyPart: "Chest", category: "Smith" },
  { name: "Seated Leg Curl", bodyPart: "Legs", category: "Machine" },
  { name: "Captain's Chair Leg Raise", bodyPart: "Core", category: "Bodyweight" },
];

export const ARCHIVED_TEMPLATE_NAMES = ["Push Day", "Pull Day", "Legs And Abs"] as const;

/** The Upper/Lower plans this split replaces. Kept on the phone, hidden from Start. */
export const RETIRED_TEMPLATE_IDS = ["tpl-upper-full", "tpl-lower-full", "tpl-upper-short", "tpl-lower-short"] as const;

export const RETIRED_TEMPLATE_NAMES = ["Upper Full", "Lower Full", "Upper Short", "Lower Short"] as const;

export const DATA_VERSION = 7;

export const PUSH_SHORT_DESCRIPTION =
  "2 hard working sets per exercise (≤40 min, hard stop 21:30). Warm up properly first. Compound (Incline Smith): Set 1 at 1–2 reps in reserve, Set 2 to true failure. Isolations/cables: take BOTH sets to true failure.";

export const PULL_SHORT_DESCRIPTION =
  "2 hard working sets per exercise (≤40 min, hard stop 21:30). Use lifting straps on both pulls. Warm up properly first. Big pulls (Lat Pulldown, Seated Row): Set 1 at 1–2 reps in reserve, Set 2 to true failure. Face Pull & Barbell Curl: take BOTH sets to true failure.";

export const LEGS_SHORT_DESCRIPTION =
  "2 hard working sets per exercise (≤40 min, hard stop 21:30). Warm up properly first. Heavy compounds (Squat, Leg Press): Set 1 at 1–2 reps in reserve, Set 2 to technical failure (safety arms set on Squat). Leg Curl & Calf Raise: take BOTH sets to true failure, supersetted.";

const TEMPLATE_DESCRIPTIONS: Record<string, string> = {
  "Push Short": PUSH_SHORT_DESCRIPTION,
  "Pull Short": PULL_SHORT_DESCRIPTION,
  "Legs Short": LEGS_SHORT_DESCRIPTION,
};

type CoachRow = {
  template: string;
  order: number;
  exercise: string;
  sets: number;
  reps: string;
  kg: number;
  rest: number;
  notes: string;
};

/** The coach's plan, one row per exercise. Reps stay as written, including ranges. */
export const COACH_ROWS: CoachRow[] = [
  { template: "Push Full", order: 1, exercise: "Incline Smith Press", sets: 3, reps: "8-10", kg: 55, rest: 120, notes: "Bench ~30 deg" },
  { template: "Push Full", order: 2, exercise: "Chest Press Machine", sets: 2, reps: "8-10", kg: 50, rest: 90, notes: "" },
  { template: "Push Full", order: 3, exercise: "Pec Deck", sets: 2, reps: "8-12", kg: 57.5, rest: 90, notes: "" },
  { template: "Push Full", order: 4, exercise: "DB Shoulder Press", sets: 2, reps: "8-10", kg: 14, rest: 120, notes: "Neutral grip. Each dumbbell." },
  { template: "Push Full", order: 5, exercise: "Cable Lateral Raise", sets: 2, reps: "12-15", kg: 6.25, rest: 90, notes: "" },
  { template: "Push Full", order: 6, exercise: "Cable Triceps Extension", sets: 2, reps: "10-12", kg: 23.75, rest: 90, notes: "" },
  { template: "Push Full", order: 7, exercise: "DB Overhead Triceps Extension", sets: 2, reps: "10-12", kg: 10, rest: 90, notes: "" },
  { template: "Push Full", order: 8, exercise: "Cable Crunch", sets: 2, reps: "12-15", kg: 23.75, rest: 75, notes: "Crunch machine is fine. Rest 60–90s." },
  { template: "Push Full", order: 9, exercise: "Captain's Chair Leg Raise", sets: 2, reps: "10-12", kg: 0, rest: 75, notes: "Bodyweight. Rest 60–90s." },
  { template: "Pull Full", order: 1, exercise: "Lat Pulldown", sets: 3, reps: "10-12", kg: 54, rest: 120, notes: "Straps." },
  { template: "Pull Full", order: 2, exercise: "Seated Cable Row", sets: 2, reps: "8-10", kg: 50, rest: 120, notes: "Straps. Neutral grip." },
  { template: "Pull Full", order: 3, exercise: "Single-Arm DB Row", sets: 2, reps: "10-12", kg: 18, rest: 90, notes: "Each arm. Straps." },
  { template: "Pull Full", order: 4, exercise: "Reverse Fly (Pec Deck)", sets: 2, reps: "12-15", kg: 30, rest: 90, notes: "" },
  { template: "Pull Full", order: 5, exercise: "Cable Face Pull", sets: 2, reps: "15", kg: 13.75, rest: 90, notes: "" },
  { template: "Pull Full", order: 6, exercise: "Barbell Curl", sets: 2, reps: "6-8", kg: 30, rest: 90, notes: "" },
  { template: "Pull Full", order: 7, exercise: "DB Hammer Curl", sets: 2, reps: "8-10", kg: 12, rest: 90, notes: "Each dumbbell." },
  { template: "Legs Full", order: 1, exercise: "Barbell Squat", sets: 3, reps: "6-8", kg: 90, rest: 120, notes: "" },
  { template: "Legs Full", order: 2, exercise: "Barbell Hip Thrust", sets: 2, reps: "10-12", kg: 65, rest: 120, notes: "" },
  { template: "Legs Full", order: 3, exercise: "Romanian Deadlift", sets: 2, reps: "8-10", kg: 50, rest: 120, notes: "Straps." },
  { template: "Legs Full", order: 4, exercise: "Leg Press", sets: 2, reps: "12", kg: 105, rest: 90, notes: "" },
  { template: "Legs Full", order: 5, exercise: "Seated Leg Curl", sets: 2, reps: "10-12", kg: 60, rest: 90, notes: "" },
  { template: "Legs Full", order: 6, exercise: "Leg Extension", sets: 2, reps: "10-12", kg: 65, rest: 90, notes: "" },
  { template: "Legs Full", order: 7, exercise: "Calf Raise (Leg Press)", sets: 2, reps: "12-15", kg: 60, rest: 60, notes: "" },
  { template: "Legs Full", order: 8, exercise: "Cable Crunch", sets: 2, reps: "12-15", kg: 23.75, rest: 75, notes: "Crunch machine is fine. Rest 60–90s." },
  { template: "Legs Full", order: 9, exercise: "Captain's Chair Leg Raise", sets: 2, reps: "10-12", kg: 0, rest: 60, notes: "Bodyweight." },
  { template: "Push Short", order: 1, exercise: "Incline Smith Press", sets: 2, reps: "8-10", kg: 55, rest: 120, notes: "Set 1: 1–2 RIR, Set 2: Failure (DB swap 22 kg each)" },
  { template: "Push Short", order: 2, exercise: "Pec Deck", sets: 2, reps: "8-12", kg: 57.5, rest: 90, notes: "Both sets to failure" },
  { template: "Push Short", order: 3, exercise: "Cable Lateral Raise", sets: 2, reps: "12-15", kg: 6.25, rest: 90, notes: "Both sets to failure" },
  { template: "Push Short", order: 4, exercise: "Cable Triceps Extension", sets: 2, reps: "10-12", kg: 23.75, rest: 90, notes: "Both sets to failure" },
  { template: "Pull Short", order: 1, exercise: "Lat Pulldown", sets: 2, reps: "10-12", kg: 54, rest: 120, notes: "Set 1: 1–2 RIR, Set 2: Failure" },
  { template: "Pull Short", order: 2, exercise: "Seated Cable Row", sets: 2, reps: "8-10", kg: 50, rest: 120, notes: "Set 1: 1–2 RIR, Set 2: Failure" },
  { template: "Pull Short", order: 3, exercise: "Cable Face Pull", sets: 2, reps: "15", kg: 13.75, rest: 90, notes: "Both sets to failure" },
  { template: "Pull Short", order: 4, exercise: "Barbell Curl", sets: 2, reps: "6-8", kg: 30, rest: 90, notes: "Both sets to failure" },
  { template: "Legs Short", order: 1, exercise: "Barbell Squat", sets: 2, reps: "6-8", kg: 90, rest: 120, notes: "Set 1: 1–2 RIR, Set 2: Technical failure (safeties set)" },
  { template: "Legs Short", order: 2, exercise: "Leg Press", sets: 2, reps: "12", kg: 105, rest: 90, notes: "Set 1: 1–2 RIR, Set 2: Failure" },
  { template: "Legs Short", order: 3, exercise: "Seated Leg Curl", sets: 2, reps: "10-12", kg: 60, rest: 90, notes: "Both sets to failure" },
  { template: "Legs Short", order: 4, exercise: "Calf Raise (Leg Press)", sets: 2, reps: "12-15", kg: 60, rest: 60, notes: "Supersetted between Leg Curl sets (Est) · Both sets to failure" },
];

const TEMPLATE_IDS: Record<string, string> = {
  "Push Full": "tpl-push-full",
  "Pull Full": "tpl-pull-full",
  "Legs Full": "tpl-legs-full",
  "Push Short": "tpl-push-short",
  "Pull Short": "tpl-pull-short",
  "Legs Short": "tpl-legs-short",
};

export function canonicalExerciseName(name: string): string {
  return COACH_EXERCISE_ALIASES[name] ?? name;
}

export function withFailureNote(notes: string): string {
  const base = notes.trim();
  if (/last set to failure/i.test(base)) return base;
  return base ? `${base} Last set to failure.` : "Last set to failure.";
}

export function buildCoachTemplates(resolveId: (canonicalName: string) => string, now: number): Template[] {
  const groups = new Map<string, CoachRow[]>();
  for (const row of COACH_ROWS) {
    const list = groups.get(row.template) ?? [];
    list.push(row);
    groups.set(row.template, list);
  }
  return [...groups.entries()].map(([name, rows], index) => {
    const id = TEMPLATE_IDS[name] ?? slugId("tpl", name);
    const exercises: TemplateExercise[] = rows
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((row, exerciseIndex) => ({
        id: `${id}-e${exerciseIndex}`,
        exerciseId: resolveId(canonicalExerciseName(row.exercise)),
        sets: row.sets,
        reps: repsLowerBound(row.reps),
        repsTarget: row.reps,
        lastSetToFailure: false,
        weightKg: row.kg,
        restS: row.rest,
        notes: row.notes,
      }));
    const description = TEMPLATE_DESCRIPTIONS[name];
    return {
      id,
      name,
      exercises,
      createdAt: now,
      updatedAt: now,
      position: index,
      archived: false,
      ...(description ? { description } : {}),
    };
  });
}

export function ensureCoachExercises(exercises: Exercise[]): Exercise[] {
  const list = exercises.slice();
  const names = new Set(list.map((exercise) => exercise.name));
  for (const extra of COACH_NEW_EXERCISES) {
    if (names.has(extra.name)) continue;
    list.push({
      id: slugId("ex", extra.name),
      name: extra.name,
      bodyPart: extra.bodyPart,
      category: extra.category,
      custom: false,
    });
    names.add(extra.name);
  }
  return list;
}

/**
 * Version 3: adds the exercises behind Coach's swap list. Matches by name,
 * ignoring case, so nothing is duplicated and his own custom entries stay.
 * A custom entry still saved as category Other (his Iso-Lateral Incline Press)
 * is upgraded to the library's category and body part.
 */
export function ensureSwapExercises(exercises: Exercise[]): { exercises: Exercise[]; changed: boolean } {
  const list = exercises.slice();
  const byName = new Map(list.map((exercise, index) => [exercise.name.trim().toLowerCase(), index]));
  const ids = new Set(list.map((exercise) => exercise.id));
  let changed = false;
  for (const extra of SWAP_LIBRARY) {
    const key = extra.name.toLowerCase();
    const at = byName.get(key);
    if (at != null) {
      const current = list[at]!;
      if (current.category === "Other" && extra.category !== "Other") {
        list[at] = { ...current, category: extra.category, bodyPart: extra.bodyPart };
        changed = true;
      }
      continue;
    }
    let id = slugId("ex", extra.name);
    for (let n = 2; ids.has(id); n++) id = `${slugId("ex", extra.name)}-${n}`;
    ids.add(id);
    byName.set(key, list.length);
    list.push({ id, name: extra.name, bodyPart: extra.bodyPart, category: extra.category, custom: false });
    changed = true;
  }
  return { exercises: list, changed };
}

/** Coach's template ids whose Incline Smith Press default moved from 50 kg to a 40 kg feeler. */
export const INCLINE_SMITH_TEMPLATE_IDS = ["tpl-upper-full", "tpl-upper-short"] as const;

/**
 * Version 5: Incline Smith Press default 50 → 40 kg in Coach's Upper templates.
 * Only touches the value if it is still the old 50, so his own edits stay.
 */
export function lowerInclineSmithDefault(templates: Template[], exercises: Exercise[], now: number): { templates: Template[]; changed: boolean } {
  const smithIds = new Set(exercises.filter((e) => e.name.trim().toLowerCase() === "incline smith press").map((e) => e.id));
  let changed = false;
  const next = templates.map((template) => {
    if (!(INCLINE_SMITH_TEMPLATE_IDS as readonly string[]).includes(template.id)) return template;
    let touched = false;
    const rows = template.exercises.map((row) => {
      if (smithIds.has(row.exerciseId) && row.weightKg === 50) {
        touched = true;
        return { ...row, weightKg: 40 };
      }
      return row;
    });
    if (!touched) return template;
    changed = true;
    return { ...template, exercises: rows, updatedAt: now };
  });
  return { templates: next, changed };
}
