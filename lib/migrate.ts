import {
  ARCHIVED_TEMPLATE_NAMES,
  DATA_VERSION,
  buildCoachTemplates,
  canonicalExerciseName,
  ensureCoachExercises,
} from "./coach";
import { durationMinutes } from "./logic";
import type { Exercise, OutboxItem, Settings, Template, Workout } from "./types";

export interface MigratableState {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  settings: Settings;
  outbox: OutboxItem[];
}

export interface MigrationResult<T extends MigratableState> {
  state: T;
  changed: boolean;
}

/**
 * On-device migrations. Version 0 is the original seed (Push Day, Pull Day, Legs And Abs).
 * Version 1 archives those three and adds the coach's four templates. Workouts are kept.
 */
export function migrateAppState<T extends MigratableState>(state: T, now: number): MigrationResult<T> {
  const version = state.settings.dataVersion ?? 0;
  if (version >= DATA_VERSION) return { state, changed: false };

  let exercises = ensureCoachExercises(state.exercises);
  const byName = new Map(exercises.map((exercise) => [exercise.name, exercise.id]));
  const templates = state.templates.map((template) =>
    (ARCHIVED_TEMPLATE_NAMES as readonly string[]).includes(template.name)
      ? { ...template, archived: true }
      : template,
  );

  const have = new Set(templates.map((template) => template.name));
  const coach = buildCoachTemplates((name) => {
    const existing = byName.get(name) ?? byName.get(canonicalExerciseName(name));
    if (existing) return existing;
    const id = `ex-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    if (!exercises.some((exercise) => exercise.id === id)) {
      exercises = [
        ...exercises,
        { id, name, bodyPart: "Full Body", category: "Other", custom: true },
      ];
      byName.set(name, id);
    }
    return id;
  }, now).filter((template) => !have.has(template.name));

  const workouts = state.workouts.map((workout) => {
    if (workout.finishedAt == null || typeof workout.durationMin === "number") return workout;
    return { ...workout, durationMin: durationMinutes(workout.startedAt, workout.finishedAt) };
  });

  const outbox = state.outbox.some((item) => item.id === "templates")
    ? state.outbox
    : [...state.outbox, { id: "templates", kind: "templates" as const, createdAt: now }];

  return {
    changed: true,
    state: {
      ...state,
      exercises,
      templates: [...coach, ...templates],
      workouts,
      outbox,
      settings: { ...state.settings, dataVersion: DATA_VERSION },
    },
  };
}
