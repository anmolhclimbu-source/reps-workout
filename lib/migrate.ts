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

/** Built-in plans that should be overwritten when the coach's programme changes. */
export const REFRESHABLE_TEMPLATE_NAMES = ["Upper Full", "Upper Short"] as const;

/**
 * On-device migrations. Version 0 is the original seed (Push Day, Pull Day, Legs And Abs).
 * Version 1 archives those three and adds the coach's four templates. Workouts are kept.
 * Version 2 refreshes Upper Full and Upper Short (bench + iso-lateral incline) and
 * adds Iso-Lateral Incline Press to the library. Workout history is not changed.
 */
export function migrateAppState<T extends MigratableState>(state: T, now: number): MigrationResult<T> {
  const version = state.settings.dataVersion ?? 0;
  if (version >= DATA_VERSION) return { state, changed: false };

  let exercises = ensureCoachExercises(state.exercises);
  const byName = new Map(exercises.map((exercise) => [exercise.name, exercise.id]));

  const archived = state.templates.map((template) =>
    (ARCHIVED_TEMPLATE_NAMES as readonly string[]).includes(template.name)
      ? { ...template, archived: true }
      : template,
  );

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
  }, now);

  const refresh = new Set<string>(REFRESHABLE_TEMPLATE_NAMES);
  const present = new Set(archived.map((template) => template.name));
  const templates: Template[] = archived.map((template) => {
    if (!refresh.has(template.name)) return template;
    const next = coach.find((row) => row.name === template.name);
    if (!next) return template;
    return {
      ...next,
      id: template.id,
      createdAt: template.createdAt,
      position: template.position,
      archived: template.archived,
      updatedAt: now,
    };
  });
  const missing = coach.filter((template) => !present.has(template.name));

  const workouts = state.workouts.map((workout) => {
    if (workout.finishedAt == null || typeof workout.durationMin === "number") return workout;
    return { ...workout, durationMin: durationMinutes(workout.startedAt, workout.finishedAt) };
  });

  let outbox = state.outbox;
  outbox = withOutbox(outbox, { id: "templates", kind: "templates", createdAt: now });
  outbox = withOutbox(outbox, { id: "exercises", kind: "exercises", createdAt: now });

  return {
    changed: true,
    state: {
      ...state,
      exercises,
      templates: [...missing, ...templates],
      workouts,
      outbox,
      settings: { ...state.settings, dataVersion: DATA_VERSION },
    },
  };
}

function withOutbox(outbox: OutboxItem[], item: OutboxItem): OutboxItem[] {
  return outbox.some((entry) => entry.id === item.id) ? outbox : [...outbox, item];
}
