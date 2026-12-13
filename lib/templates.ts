import {
  RETIRED_TEMPLATE_IDS,
  RETIRED_TEMPLATE_NAMES,
  buildCoachTemplates,
  canonicalExerciseName,
  ensureCoachExercises,
} from "./coach";
import { slugId } from "./logic";
import type { Exercise, Template, TemplateExercise } from "./types";

/** Stable ids for the six Push / Pull / Legs plans Coach ships. Custom templates never use these. */
export const COACH_TEMPLATE_IDS = [
  "tpl-push-full",
  "tpl-pull-full",
  "tpl-legs-full",
  "tpl-push-short",
  "tpl-pull-short",
  "tpl-legs-short",
] as const;

const COACH_TEMPLATE_NAMES = new Set(["push full", "pull full", "legs full", "push short", "pull short", "legs short"]);

export function isRetiredUpperLower(template: Pick<Template, "id" | "name">): boolean {
  if ((RETIRED_TEMPLATE_IDS as readonly string[]).includes(template.id)) return true;
  return (RETIRED_TEMPLATE_NAMES as readonly string[]).some((name) => name.toLowerCase() === template.name.trim().toLowerCase());
}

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
    (current.description ?? "") === (fresh.description ?? "") &&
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

function freshCoachTemplates(exercises: Exercise[], now: number): { exercises: Exercise[]; templates: Template[] } {
  let library = ensureCoachExercises(exercises);
  const templates = buildCoachTemplates((name) => {
    const resolved = resolveId(library, name);
    library = resolved.exercises;
    return resolved.id;
  }, now);
  return { exercises: library, templates };
}

/**
 * On upgrade: hide the four Upper/Lower plans and add any missing Push/Pull/Legs
 * plans. Existing PPL edits and custom templates stay. Workouts are not touched.
 */
export function installPplTemplates(exercises: Exercise[], templates: Template[], now: number): RestoredTemplates {
  const built = freshCoachTemplates(exercises, now);
  const fresh = built.templates;
  let changed = built.exercises.length !== exercises.length;
  const next: Template[] = [];
  for (const template of templates) {
    if (isRetiredUpperLower(template) && !template.archived) {
      changed = true;
      next.push({ ...template, archived: true, updatedAt: now });
      continue;
    }
    next.push(template);
  }
  const haveIds = new Set(next.map((template) => template.id));
  const haveNames = new Set(next.map((template) => template.name.trim().toLowerCase()));
  let position = next.reduce((max, template) => Math.max(max, template.position), -1);
  for (const template of fresh) {
    if (haveIds.has(template.id) || haveNames.has(template.name.trim().toLowerCase())) continue;
    changed = true;
    position += 1;
    next.push({ ...template, position });
  }
  return { exercises: built.exercises, templates: next, changed };
}

/**
 * Put Push Full, Pull Full, Legs Full, Push Short, Pull Short, and Legs Short
 * back to Coach's sets, reps, weights, notes, and order. Upper/Lower plans are
 * archived if they are still on the start list. Templates you created stay.
 * Nothing here touches workouts.
 */
export function restoreCoachTemplates(exercises: Exercise[], templates: Template[], now: number): RestoredTemplates {
  const retired = templates.map((template) => {
    if (!isRetiredUpperLower(template) || template.archived) return template;
    return { ...template, archived: true, updatedAt: now };
  });
  const retiredChanged = retired.some((template, index) => template !== templates[index]);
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

  let changed = retiredChanged || library.length !== exercises.length;
  const next: Template[] = [];
  for (const template of retired) {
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
