import { repsLowerBound, slugId } from "./logic";
import { SWAP_LIBRARY } from "./swap-library";
import type { BodyPart, Category, Exercise, Template, TemplateExercise } from "./types";

/** Coach names that are the same lift already in the library, so previous sets still show. */
export const COACH_EXERCISE_ALIASES: Record<string, string> = {
  "Lat Pulldown": "Lat Pulldown (Cable)",
  "Seated Cable Row": "Seated Row (Cable)",
  "Cable Lateral Raise": "Lateral Raise (Cable)",
  "Face Pull": "Face Pull (Cable)",
  "Leg Press": "Leg Press (Machine)",
  "Leg Extension": "Leg Extension (Machine)",
  "Hip Adductor": "Hip Adductor (Machine)",
};

export const COACH_NEW_EXERCISES: { name: string; bodyPart: BodyPart; category: Category }[] = [
  { name: "Incline Smith Press", bodyPart: "Chest", category: "Smith" },
  { name: "Seated Leg Curl", bodyPart: "Legs", category: "Machine" },
];

export const ARCHIVED_TEMPLATE_NAMES = ["Push Day", "Pull Day", "Legs And Abs"] as const;

export const DATA_VERSION = 5;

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
  { template: "Upper Full", order: 1, exercise: "Incline Smith Press", sets: 4, reps: "8-10", kg: 40, rest: 90, notes: "Bench ~30 deg" },
  { template: "Upper Full", order: 2, exercise: "Lat Pulldown", sets: 3, reps: "10-12", kg: 54, rest: 90, notes: "Straps if grip fails; machine jumps 54->61" },
  { template: "Upper Full", order: 3, exercise: "Chest Press (Machine)", sets: 3, reps: "7-8", kg: 50, rest: 90, notes: "Neutral grip for wrists" },
  { template: "Upper Full", order: 4, exercise: "Seated Cable Row", sets: 3, reps: "10", kg: 50, rest: 90, notes: "Straps ok; 1s squeeze" },
  { template: "Upper Full", order: 5, exercise: "Cable Lateral Raise", sets: 3, reps: "13-15", kg: 6.25, rest: 60, notes: "Next jump 8.75" },
  { template: "Upper Full", order: 6, exercise: "Face Pull", sets: 2, reps: "15", kg: 13.75, rest: 60, notes: "" },
  { template: "Upper Full", order: 7, exercise: "Bicep Curl (Barbell)", sets: 2, reps: "8-10", kg: 30, rest: 60, notes: "" },
  { template: "Upper Full", order: 8, exercise: "Triceps Extension (Cable)", sets: 2, reps: "10-12", kg: 31.25, rest: 60, notes: "" },
  { template: "Lower Full", order: 1, exercise: "Squat (Barbell)", sets: 3, reps: "6-8", kg: 87.5, rest: 120, notes: "Warmups 20x8 50x6 70x3" },
  { template: "Lower Full", order: 2, exercise: "Hip Thrust (Barbell)", sets: 3, reps: "10", kg: 55, rest: 90, notes: "" },
  { template: "Lower Full", order: 3, exercise: "Leg Press", sets: 3, reps: "12", kg: 105, rest: 90, notes: "" },
  { template: "Lower Full", order: 4, exercise: "Seated Leg Curl", sets: 3, reps: "10", kg: 60, rest: 60, notes: "" },
  { template: "Lower Full", order: 5, exercise: "Leg Extension", sets: 3, reps: "10-12", kg: 65, rest: 60, notes: "" },
  { template: "Lower Full", order: 6, exercise: "Hip Adductor", sets: 2, reps: "12-15", kg: 92.5, rest: 60, notes: "" },
  { template: "Lower Full", order: 7, exercise: "Cable Crunch", sets: 2, reps: "10-12", kg: 23.75, rest: 60, notes: "Ribs down, controlled" },
  { template: "Upper Short", order: 1, exercise: "Incline Smith Press", sets: 3, reps: "8-10", kg: 40, rest: 90, notes: "Hard stop 21:30" },
  { template: "Upper Short", order: 2, exercise: "Lat Pulldown", sets: 3, reps: "10-12", kg: 54, rest: 90, notes: "Straps" },
  { template: "Upper Short", order: 3, exercise: "Seated Cable Row", sets: 2, reps: "10", kg: 50, rest: 90, notes: "" },
  { template: "Upper Short", order: 4, exercise: "Cable Lateral Raise", sets: 2, reps: "13-15", kg: 6.25, rest: 60, notes: "" },
  { template: "Lower Short", order: 1, exercise: "Squat (Barbell)", sets: 3, reps: "6-8", kg: 87.5, rest: 120, notes: "Hard stop 21:30" },
  { template: "Lower Short", order: 2, exercise: "Leg Press", sets: 2, reps: "12", kg: 105, rest: 90, notes: "" },
  { template: "Lower Short", order: 3, exercise: "Seated Leg Curl", sets: 2, reps: "10", kg: 60, rest: 60, notes: "" },
  { template: "Lower Short", order: 4, exercise: "Cable Crunch", sets: 2, reps: "10-12", kg: 23.75, rest: 60, notes: "" },
];

const TEMPLATE_IDS: Record<string, string> = {
  "Upper Full": "tpl-upper-full",
  "Lower Full": "tpl-lower-full",
  "Upper Short": "tpl-upper-short",
  "Lower Short": "tpl-lower-short",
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
        lastSetToFailure: true,
        weightKg: row.kg,
        restS: row.rest,
        notes: withFailureNote(row.notes),
      }));
    return {
      id,
      name,
      exercises,
      createdAt: now,
      updatedAt: now,
      position: index,
      archived: false,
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
