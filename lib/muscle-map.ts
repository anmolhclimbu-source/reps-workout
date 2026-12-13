import { canonicalExerciseName } from "./coach";
import type { MuscleId } from "./muscles";
import type { BodyPart } from "./types";

export interface MuscleTarget {
  primary: MuscleId | null;
  secondary: MuscleId[];
}

interface Rule {
  test: RegExp;
  primary: MuscleId | null;
  secondary: MuscleId[];
}

/**
 * First match wins. More specific names (leg curl, wrist curl, incline curl)
 * come before the generic word they contain.
 */
const RULES: readonly Rule[] = [
  { test: /\b(aerobics|jump rope)\b/, primary: null, secondary: [] },
  { test: /stretch/, primary: null, secondary: [] },
  { test: /wrist|reverse curl|farmer|forearm/, primary: "forearms", secondary: ["biceps"] },
  { test: /hammer curl/, primary: "biceps", secondary: ["forearms"] },
  { test: /leg curl|nordic|romanian|\brdl\b|hamstring/, primary: "hamstrings", secondary: ["glutes", "lowerBack"] },
  { test: /curl/, primary: "biceps", secondary: ["forearms"] },
  { test: /pushdown|skull|tricep|overhead .*extension|cable extension/, primary: "triceps", secondary: [] },
  { test: /close grip bench|bench dip/, primary: "triceps", secondary: ["chest"] },
  { test: /lateral raise/, primary: "sideDelts", secondary: [] },
  { test: /front raise/, primary: "frontDelts", secondary: [] },
  { test: /face pull|rear delt|\brear\b|reverse fly|reverse pec|y raise|band pull/, primary: "rearDelts", secondary: ["traps"] },
  { test: /shrug/, primary: "traps", secondary: [] },
  { test: /upright row/, primary: "sideDelts", secondary: ["traps", "biceps"] },
  { test: /arnold|shoulder press|overhead press|military|landmine/, primary: "frontDelts", secondary: ["triceps", "sideDelts"] },
  { test: /pullover/, primary: "chest", secondary: ["lats"] },
  { test: /pec deck|chest fly|around the world|\bfly\b/, primary: "chest", secondary: [] },
  { test: /incline|bench press|chest press|push up|iso lateral/, primary: "chest", secondary: ["frontDelts", "triceps"] },
  { test: /\bdip\b/, primary: "chest", secondary: ["triceps"] },
  { test: /pulldown|pull up|chin up/, primary: "lats", secondary: ["biceps"] },
  { test: /\brow\b/, primary: "lats", secondary: ["traps", "biceps"] },
  { test: /good morning|deadlift/, primary: "lowerBack", secondary: ["hamstrings", "glutes", "traps"] },
  { test: /hip thrust|glute|pull through|abductor|\bbridge\b/, primary: "glutes", secondary: ["hamstrings"] },
  { test: /calf/, primary: "calves", secondary: [] },
  { test: /leg extension/, primary: "quads", secondary: [] },
  { test: /adduct/, primary: "quads", secondary: [] },
  { test: /squat|lunge|leg press|\bhack\b|step up|box jump|jump squat|split squat|thruster/, primary: "quads", secondary: ["glutes"] },
  { test: /crunch|leg raise|sit up|knee raise|ab wheel|plank|russian|mountain climber|bicycle|captain|copenhagen/, primary: "abs", secondary: [] },
  { test: /back extension/, primary: "lowerBack", secondary: ["glutes"] },
  { test: /\bclean\b/, primary: "quads", secondary: ["traps", "glutes", "hamstrings"] },
  { test: /swing/, primary: "glutes", secondary: ["hamstrings"] },
  { test: /ball slam/, primary: "abs", secondary: ["quads"] },
  { test: /battle rope/, primary: "sideDelts", secondary: ["abs"] },
  { test: /burpee/, primary: "quads", secondary: ["chest", "abs"] },
];

const FALLBACK: Record<BodyPart, MuscleTarget> = {
  Chest: { primary: "chest", secondary: ["frontDelts", "triceps"] },
  Back: { primary: "lats", secondary: ["traps", "biceps"] },
  Shoulders: { primary: "sideDelts", secondary: ["frontDelts"] },
  Biceps: { primary: "biceps", secondary: [] },
  Triceps: { primary: "triceps", secondary: [] },
  Forearms: { primary: "forearms", secondary: [] },
  Legs: { primary: "quads", secondary: ["glutes"] },
  Glutes: { primary: "glutes", secondary: ["hamstrings"] },
  Calves: { primary: "calves", secondary: [] },
  Core: { primary: "abs", secondary: [] },
  "Full Body": { primary: "quads", secondary: ["chest", "lats"] },
  Cardio: { primary: null, secondary: [] },
};

export function normaliseExerciseName(name: string): string {
  return canonicalExerciseName(name)
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function clean(primary: MuscleId | null, secondary: readonly MuscleId[]): MuscleTarget {
  const seen = new Set<MuscleId>();
  if (primary) seen.add(primary);
  const next: MuscleId[] = [];
  for (const id of secondary) {
    if (seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return { primary, secondary: next };
}

/**
 * Primary muscle, plus secondary muscles that also get activity credit.
 * Coach aliases ("Lat Pulldown", "Barbell Curl") resolve to the library name first.
 * Unknown names fall back to the exercise's body-part category.
 * Cardio and stretches map to nothing so they don't paint the body.
 */
export function resolveMuscles(name: string, bodyPart: BodyPart): MuscleTarget {
  const key = normaliseExerciseName(name);
  for (const rule of RULES) {
    if (rule.test.test(key)) return clean(rule.primary, rule.secondary);
  }
  const fallback = FALLBACK[bodyPart] ?? FALLBACK["Full Body"];
  return clean(fallback.primary, fallback.secondary);
}

export function hitsMuscle(target: MuscleTarget, muscle: MuscleId): "primary" | "secondary" | null {
  if (target.primary === muscle) return "primary";
  if (target.secondary.includes(muscle)) return "secondary";
  return null;
}
