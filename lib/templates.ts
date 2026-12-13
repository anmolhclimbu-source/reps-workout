import { buildCoachTemplates, canonicalExerciseName, ensureCoachExercises } from "./coach";
import { slugId } from "./logic";
import type { Exercise, Template, TemplateExercise } from "./types";

/** Stable ids for the four plans Coach ships. Custom templates never use these. */
export const COACH_TEMPLATE_IDS = ["tpl-upper-full", "tpl-lower-full", "tpl-upper-short", "tpl-lower-short"] as const;

const COACH_TEMPLATE_NAMES = new Set(["upper full", "lower full", "upper short", "lower short"]);

export function isCoachTemplate(template: Pick<Template, "id" | "name">): boolean {
  if ((COACH_TEMPLATE_IDS as readonly string[]).includes(template.id)) return true;
  return COACH_TEMPLATE_NAMES.has(template.name.trim().toLowerCase());
}

function planShape(exercises: TemplateExercise[]) {
  return exercises.map((exercise) => ({
    exerciseId: exercise.exerciseId,
    sets: exercise.sets,
    reps: exercise.reps,
    repsTarget: exercise.repsTarget ?? "",
    lastSetToFailure: exercise.lastSetToFailure === true,
    weightKg: exercise.weightKg,
    restS: exercise.restS,
    notes: exercise.notes ?? "",
  }));
}

function samePlan(current: Template, fresh: Template): boolean {
  return (
    current.name === fresh.name &&
    current.archived !== true &&
    JSON.stringify(planShape(current.exercises)) === JSON.stringify(planShape(fresh.exercises))
  );
}

function resolveId(exercises: Exercise[], name: string): { exercises: Exercise[]; id: string } {
  const canonical = canonicalExerciseName(name);
  const found = exercises.find((exercise) => exercise.name === canonical || exercise.name === name);
  if (found) return { exercises, id: found.id };
  const id = slugId("ex", canonical);
  const existing = exercises.find((exercise) => exercise.id === id);
  if (existing) return { exercises, id: existing.id };
  return {
    id,
    exercises: [...exercises, { id, name: canonical, bodyPart: "Full Body", category: "Other", custom: true }],
  };
}

export interface RestoredTemplates {
  exercises: Exercise[];
  templates: Template[];
  /** False when the four coach plans were already the defaults. */
  changed: boolean;
}

/**
 * Put Upper Full, Lower Full, Upper Short, and Lower Short back to Coach's sets,
 * reps, weights, and exercise order. Templates you created stay, in their current
 * order. Missing coach plans are added at the end. Nothing here touches workouts.
 */
export function restoreCoachTemplates(exercises: Exercise[], templates: Template[], now: number): RestoredTemplates {
  let library = ensureCoachExercises(exercises);
  const fresh = buildCoachTemplates((name) => {
    const resolved = resolveId(library, name);
    library = resolved.exercises;
    return resolved.id;
  }, now);

  const used = new Set<string>();
  const claim = (template: Template): Template | undefined => {
    const byId = fresh.find((item) => item.id === template.id && !used.has(item.id));
    const byName = fresh.find(
      (item) => item.name.trim().toLowerCase() === template.name.trim().toLowerCase() && !used.has(item.id),
    );
    const source = byId ?? byName;
    if (!source) return undefined;
    used.add(source.id);
    return source;
  };

  let changed = library.length !== exercises.length;
  const next: Template[] = [];
  for (const template of templates) {
    if (!isCoachTemplate(template)) {
      next.push(template);
      continue;
    }
    const source = claim(template);
    if (!source) {
      next.push(template);
      continue;
    }
    if (samePlan(template, source)) {
      next.push(template);
      continue;
    }
    changed = true;
    next.push({
      ...source,
      id: template.id,
      createdAt: template.createdAt,
      position: template.position,
      updatedAt: now,
      archived: false,
    });
  }

  const maxPosition = next.reduce((max, template) => Math.max(max, template.position), -1);
  fresh.forEach((template, index) => {
    if (used.has(template.id)) return;
    changed = true;
    used.add(template.id);
    next.push({ ...template, position: maxPosition + 1 + index, archived: false });
  });

  return { exercises: library, templates: next, changed };
}
