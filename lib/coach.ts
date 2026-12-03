import { repsLowerBound, slugId } from "./logic";
import type { BodyPart, Category, Exercise, Template, TemplateExercise } from "./types";

/** Coach names that are the same lift already in the library, so previous sets still show. */
export const COACH_EXERCISE_ALIASES: Record<string, string> = {
  "Barbell Bench Press": "Bench Press (Barbell)",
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
  { name: "Iso-Lateral Incline Press", bodyPart: "Chest", category: "Machine" },
  { name: "Seated Leg Curl", bodyPart: "Legs", category: "Machine" },
];

export const ARCHIVED_TEMPLATE_NAMES = ["Push Day", "Pull Day", "Legs And Abs"] as const;

export const DATA_VERSION = 2;

type CoachRow = {
  template: string;
  order: number;
  exercise: string;
  sets: number;
  reps: string;
  kg: number;
  rest: number;
  notes: string;
  /** When true, use `notes` as written and do not append the failure sentence. */
  keepNotes?: boolean;
};

/** The coach's plan, one row per exercise. Reps stay as written, including ranges. */
export const COACH_ROWS: CoachRow[] = [
  { template: "Upper Full", order: 1, exercise: "Barbell Bench Press", sets: 3, reps: "6-8", kg: 65, rest: 90, notes: "Last set to failure only, with a spotter.", keepNotes: true },
  { template: "Upper Full", order: 2, exercise: "Iso-Lateral Incline Press", sets: 3, reps: "8-10", kg: 10, rest: 90, notes: "Neutral grip, wrist-friendly. Replaces incline Smith/DB. Start 10 kg plate per side.", keepNotes: true },
  { template: "Upper Full", order: 3, exercise: "Lat Pulldown", sets: 3, reps: "10-12", kg: 54, rest: 90, notes: "Straps if grip fails; machine jumps 54->61" },
  { template: "Upper Full", order: 4, exercise: "Seated Cable Row", sets: 3, reps: "10", kg: 52.5, rest: 90, notes: "Straps ok; 1s squeeze" },
  { template: "Upper Full", order: 5, exercise: "Cable Lateral Raise", sets: 3, reps: "15", kg: 5, rest: 60, notes: "" },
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
  { template: "Upper Short", order: 1, exercise: "Iso-Lateral Incline Press", sets: 3, reps: "8-10", kg: 10, rest: 90, notes: "Neutral grip, wrist-friendly. Replaces incline Smith/DB. Start 10 kg plate per side. Hard stop 21:30.", keepNotes: true },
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
        notes: row.keepNotes ? row.notes : withFailureNote(row.notes),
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
