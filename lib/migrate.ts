import {
  ARCHIVED_TEMPLATE_NAMES,
  DATA_VERSION,
  buildCoachTemplates,
  canonicalExerciseName,
  ensureCoachExercises,
  ensureSwapExercises,
  lowerInclineSmithDefault,
} from "./coach";
import { withSeededBodyWeights, DEFAULT_TARGET_DATE, DEFAULT_TARGET_WEIGHT_KG } from "./body-weight";
import { durationMinutes, setTypeOf } from "./logic";
import { installPplTemplates } from "./templates";
import type { BodyWeightEntry, Exercise, OutboxItem, Settings, Template, Workout } from "./types";

export interface MigratableState {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  settings: Settings;
  outbox: OutboxItem[];
  bodyWeights?: BodyWeightEntry[];
}

export interface MigrationResult<T extends MigratableState> {
  state: T;
  changed: boolean;
}

function tagSetTypes(workouts: Workout[]): Workout[] {
  return workouts.map((workout) => ({
    ...workout,
    exercises: workout.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => ({
        ...set,
        setType: set.setType ?? setTypeOf(set),
      })),
    })),
  }));
}

/**
 * On-device migrations. Version 0 is the original seed.
 * Version 1 archives Push, Pull, and Legs and adds the coach templates.
 * Version 2 records a set type on every set. Old toFailure flags become failure.
 * Version 3 adds the exercises Coach's swap list needs.
 * Version 4 seeds the body-weight log (if empty) and the 72 kg target.
 * Version 5 moves the Incline Smith Press default from 50 to a 40 kg feeler.
 * Version 6 records that exercise order is the array on each workout and template.
 * It does not rewrite workouts, rides, body weight, or template edits.
 * Version 7 retires Upper/Lower and adds the six Push/Pull/Legs plans.
 * Logged workouts, rides, body weight, and custom templates stay.
 */
export function migrateAppState<T extends MigratableState>(state: T, now: number): MigrationResult<T> {
  let current = state;
  let changed = false;
  if ((current.settings.dataVersion ?? 0) < 1) {
    current = migrateV1(current, now);
    changed = true;
  }
  if ((current.settings.dataVersion ?? 0) < 2) {
    current = {
      ...current,
      workouts: tagSetTypes(current.workouts),
      settings: { ...current.settings, dataVersion: 2 },
    };
    changed = true;
  }
  if ((current.settings.dataVersion ?? 0) < 3) {
    const swaps = ensureSwapExercises(current.exercises);
    current = {
      ...current,
      exercises: swaps.exercises,
      settings: { ...current.settings, dataVersion: 3 },
    };
    changed = true;
  }
  if ((current.settings.dataVersion ?? 0) < 4) {
    const seeded = withSeededBodyWeights(current.bodyWeights);
    const settings = {
      ...current.settings,
      targetWeightKg: current.settings.targetWeightKg || DEFAULT_TARGET_WEIGHT_KG,
      targetWeightDate: current.settings.targetWeightDate || DEFAULT_TARGET_DATE,
      dataVersion: 4,
    };
    current = { ...current, bodyWeights: seeded.entries, settings };
    changed = true;
  }
  if ((current.settings.dataVersion ?? 0) < 5) {
    const smith = lowerInclineSmithDefault(current.templates, current.exercises, now);
    const outbox =
      smith.changed && !current.outbox.some((item) => item.id === "templates")
        ? [...current.outbox, { id: "templates", kind: "templates" as const, createdAt: now }]
        : current.outbox;
    current = {
      ...current,
      templates: smith.templates,
      outbox,
      settings: { ...current.settings, dataVersion: 5 },
    };
    changed = true;
  }
  if ((current.settings.dataVersion ?? 0) < 6) {
    current = {
      ...current,
      workouts: current.workouts.map((workout) => ({
        ...workout,
        exercises: workout.exercises.map((exercise) => ({ ...exercise, sets: exercise.sets.slice() })),
      })),
      templates: current.templates.map((template) => ({
        ...template,
        exercises: template.exercises.slice(),
      })),
      bodyWeights: current.bodyWeights?.map((entry) => ({ ...entry })),
      settings: { ...current.settings, dataVersion: 6 },
    };
    changed = true;
  }
  if ((current.settings.dataVersion ?? 0) < 7) {
    const installed = installPplTemplates(current.exercises, current.templates, now);
    const outbox =
      installed.changed && !current.outbox.some((item) => item.id === "templates")
        ? [...current.outbox, { id: "templates", kind: "templates" as const, createdAt: now }]
        : current.outbox;
    current = {
      ...current,
      exercises: installed.exercises,
      templates: installed.templates,
      outbox,
      settings: { ...current.settings, dataVersion: DATA_VERSION },
    };
    changed = true;
  }
  return { state: current, changed };
}

function migrateV1<T extends MigratableState>(state: T, now: number): T {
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
    ...state,
    exercises,
    templates: [...coach, ...templates],
    workouts,
    outbox,
    settings: { ...state.settings, dataVersion: 1 },
  };
}
