import { localDateIso } from "./body-weight";
import type { BodyWeightEntry, BodyWeightRow } from "./types";
import { formatSheetDate } from "./format";
import {
  categoryFromName,
  durationMinutes,
  isBodyPart,
  isCategory,
  newId,
  repsLabel,
  repsLowerBound,
  setTypeOf,
  slugId,
} from "./logic";
import { canonicalExerciseName } from "./coach";
import { equivalentNames, normaliseName } from "./history";
import type { BodyPart, Category, Exercise, ExerciseRow, Template, TemplateRow, Workout, WorkoutRow } from "./types";

function num(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
}

export function mergeHeaders(existing: string[], wanted: string[]): string[] {
  const current = existing.map((header) => header.trim()).filter(Boolean);
  if (current.length === 0) return wanted.slice();
  const missing = wanted.filter((header) => !current.includes(header));
  return [...current, ...missing];
}

/** Archived plans stay on the phone when a sheet pull replaces the active list. */
export function retainArchivedTemplates(local: Template[], pulled: Template[]): Template[] {
  const names = new Set(pulled.map((template) => template.name.trim().toLowerCase()));
  const archived = local.filter(
    (template) => template.archived && !names.has(template.name.trim().toLowerCase()),
  );
  return [...pulled, ...archived];
}

export function templatesToRows(templates: Template[], nameOf: (id: string) => string): TemplateRow[] {
  const sorted = templates
    .filter((template) => !template.archived)
    .slice()
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  const rows: TemplateRow[] = [];
  for (const template of sorted) {
    template.exercises.forEach((ex, index) => {
      rows.push({
        template_name: template.name.trim(),
        order: index + 1,
        exercise: nameOf(ex.exerciseId) || "Unknown exercise",
        sets: ex.sets,
        reps: repsLabel(ex),
        weight_kg: ex.weightKg,
        rest_s: ex.restS,
        notes: ex.notes ?? "",
      });
    });
  }
  return rows;
}

/** One row per completed set. Incomplete sets stay on the phone. */
export function workoutToRows(workout: Workout, nameOf: (id: string) => string): WorkoutRow[] {
  if (workout.finishedAt == null) return [];
  const finishedAt = workout.finishedAt;
  const duration = durationMinutes(workout.startedAt, finishedAt);
  const date = formatSheetDate(workout.startedAt);
  const rows: WorkoutRow[] = [];
  for (const ex of workout.exercises) {
    ex.sets.forEach((set, index) => {
      if (!set.completed) return;
      rows.push({
        workout_id: workout.id,
        date,
        template_name: workout.name,
        exercise: nameOf(ex.exerciseId) || "Unknown exercise",
        set_no: index + 1,
        kg: set.kg,
        reps: set.reps,
        completed: "TRUE",
        duration_min: workout.durationMin ?? duration,
        start_time: date,
        end_time: formatSheetDate(finishedAt),
        set_type: setTypeOf(set),
        rpe: typeof set.rpe === "number" ? set.rpe : "",
        rir: typeof set.rir === "number" ? set.rir : "",
      });
    });
  }
  return rows;
}

export function exercisesToRows(exercises: Exercise[]): ExerciseRow[] {
  return exercises
    .filter((e) => e.custom)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e) => ({
      name: e.name,
      body_part: e.bodyPart,
      category: e.category,
      is_custom: "TRUE" as const,
    }));
}

function sameTemplate(template: Template, rows: TemplateRow[], nameOf: (id: string) => string): boolean {
  if (template.name.trim() !== rows[0]?.template_name?.toString().trim()) return false;
  if (template.exercises.length !== rows.length) return false;
  const sorted = rows.slice().sort((a, b) => num(a.order, 0) - num(b.order, 0));
  return template.exercises.every((ex, index) => {
    const row = sorted[index]!;
    return (
      nameOf(ex.exerciseId).trim().toLowerCase() === String(row.exercise ?? "").trim().toLowerCase() &&
      ex.sets === Math.max(1, Math.round(num(row.sets, 3))) &&
      repsLabel(ex) === String(row.reps ?? "").trim() &&
      Math.abs(ex.weightKg - Math.max(0, num(row.weight_kg, 0))) < 0.001 &&
      ex.restS === Math.max(0, Math.round(num(row.rest_s, 90))) &&
      (ex.notes ?? "").trim() === String(row.notes ?? "").trim()
    );
  });
}

export interface AppliedTemplates {
  templates: Template[];
  exercises: Exercise[];
  /** Sheet had no template rows, so the phone's templates should be uploaded. */
  uploadTemplates: boolean;
}

/**
 * Sheet templates replace the phone when the tab has rows.
 * An empty tab does not wipe the phone — the caller uploads instead.
 * Matching template names keep their id. Unchanged content keeps updatedAt.
 * Unknown exercise names become custom exercises.
 */
export function applyRemoteTemplates(
  local: Template[],
  rows: TemplateRow[],
  exercises: Exercise[],
  now: number,
): AppliedTemplates {
  const groups = new Map<string, TemplateRow[]>();
  const order: string[] = [];
  for (const row of rows) {
    const name = String(row.template_name ?? "").trim();
    const exercise = String(row.exercise ?? "").trim();
    if (!name || !exercise) continue;
    if (!groups.has(name)) {
      groups.set(name, []);
      order.push(name);
    }
    groups.get(name)!.push(row);
  }
  if (groups.size === 0) {
    return { templates: local, exercises, uploadTemplates: local.length > 0 };
  }

  const exerciseList = exercises.slice();
  const byName = new Map(exerciseList.map((e) => [e.name.trim().toLowerCase(), e]));

  function resolve(name: string): string {
    const canonical = canonicalExerciseName(name);
    const keys = new Set<string>([normaliseName(name), normaliseName(canonical), ...equivalentNames(name), ...equivalentNames(canonical)]);
    const aliased = exerciseList.find((exercise) => keys.has(normaliseName(exercise.name)));
    if (aliased) return aliased.id;
    const key = canonical.trim().toLowerCase();
    const found = byName.get(key) ?? byName.get(name.trim().toLowerCase());
    if (found) return found.id;
    let id = slugId("ex", name);
    if (exerciseList.some((e) => e.id === id)) id = `${id}-${newId().slice(0, 8)}`;
    const created: Exercise = {
      id,
      name: canonical.trim(),
      bodyPart: "Full Body",
      category: categoryFromName(name),
      custom: true,
    };
    exerciseList.push(created);
    byName.set(key, created);
    return created.id;
  }

  const localByName = new Map(local.map((t) => [t.name.trim().toLowerCase(), t]));
  const nameOfLocal = (id: string) => exercises.find((e) => e.id === id)?.name ?? "";
  const templates: Template[] = order.map((name, index) => {
    const group = groups.get(name)!.slice().sort((a, b) => num(a.order, 0) - num(b.order, 0));
    const existing = localByName.get(name.toLowerCase());
    if (existing && sameTemplate({ ...existing, name }, group, nameOfLocal)) {
      return { ...existing, name, position: index };
    }
    return {
      id: existing?.id ?? newId(),
      name,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      position: index,
      ...(existing?.description ? { description: existing.description } : {}),
      exercises: group.map((row) => ({
        id: newId(),
        exerciseId: resolve(String(row.exercise)),
        sets: Math.max(1, Math.round(num(row.sets, 3))),
        reps: Math.max(0, repsLowerBound(String(row.reps ?? ""))),
        repsTarget: String(row.reps ?? "").trim(),
        lastSetToFailure: /last set to failure/i.test(String(row.notes ?? "")),
        weightKg: Math.max(0, num(row.weight_kg, 0)),
        restS: Math.max(0, Math.round(num(row.rest_s, 90))),
        notes: String(row.notes ?? ""),
      })),
    };
  });

  return { templates, exercises: exerciseList, uploadTemplates: false };
}

/** Custom rows are created or updated. Built-in library rows are left alone. */
export function applyRemoteExercises(local: Exercise[], rows: ExerciseRow[]): Exercise[] {
  const list = local.slice();
  const index = new Map(list.map((e, i) => [e.name.trim().toLowerCase(), i]));
  for (const row of rows) {
    const name = String(row.name ?? "").trim();
    if (!name) continue;
    const rawPart = String(row.body_part ?? "");
    const rawCategory = String(row.category ?? "");
    const bodyPart: BodyPart = isBodyPart(rawPart) ? rawPart : "Full Body";
    const category: Category = isCategory(rawCategory) ? rawCategory : categoryFromName(name);
    const at = index.get(name.toLowerCase());
    if (at == null) {
      let id = slugId("ex", name);
      if (list.some((e) => e.id === id)) id = `${id}-custom`;
      list.push({ id, name, bodyPart, category, custom: true });
      index.set(name.toLowerCase(), list.length - 1);
      continue;
    }
    const existing = list[at]!;
    if (!existing.custom) continue;
    list[at] = { ...existing, name, bodyPart, category };
  }
  return list;
}

/** One row per body-weight entry, by local date. */
export function bodyWeightsToRows(entries: readonly BodyWeightEntry[]): BodyWeightRow[] {
  return entries
    .slice()
    .sort((a, b) => a.recordedAt - b.recordedAt)
    .map((entry) => ({
      id: entry.id,
      date: localDateIso(entry.recordedAt),
      kg: Math.round(entry.kg * 10) / 10,
      in_clothes: entry.inClothes ? "TRUE" : "FALSE",
    }));
}
