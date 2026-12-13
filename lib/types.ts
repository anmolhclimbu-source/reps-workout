export const BODY_PARTS = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Forearms",
  "Legs",
  "Glutes",
  "Calves",
  "Core",
  "Full Body",
  "Cardio",
] as const;

export const CATEGORIES = [
  "Barbell",
  "Dumbbell",
  "Machine",
  "Cable",
  "Smith",
  "Kettlebell",
  "Band",
  "Bodyweight",
  "Cardio",
  "Other",
] as const;

export type BodyPart = (typeof BODY_PARTS)[number];
export type Category = (typeof CATEGORIES)[number];

export interface Exercise {
  id: string;
  name: string;
  bodyPart: BodyPart;
  category: Category;
  custom: boolean;
}

export interface TemplateExercise {
  id: string;
  exerciseId: string;
  sets: number;
  /** Lower bound when repsTarget is a range such as "8-10". */
  reps: number;
  /** What to aim for, including ranges. Falls back to `reps` when omitted. */
  repsTarget?: string;
  /** The last set of this exercise is taken to failure. */
  lastSetToFailure?: boolean;
  weightKg: number;
  restS: number;
  notes: string;
}

export interface Template {
  id: string;
  name: string;
  exercises: TemplateExercise[];
  createdAt: number;
  updatedAt: number;
  position: number;
  /** Shown above the exercises in the preview and in a workout started from this template. */
  description?: string;
  /** Hidden from the start list. History that used it is kept. */
  archived?: boolean;
}

export const SET_TYPES = ["normal", "warmup", "failure", "drop"] as const;
export type SetType = (typeof SET_TYPES)[number];

export interface WorkoutSet {
  id: string;
  kg: number;
  reps: number;
  completed: boolean;
  /** Target text from the template, such as "8-10". */
  repsTarget?: string;
  /** Normal, warm-up, failure, or drop. Missing means normal, unless toFailure is set. */
  setType?: SetType;
  /** @deprecated Migrated to setType "failure". */
  toFailure?: boolean;
  /** Optional effort, shown when Settings → Effort per set is on. RPE 1–10 (halves allowed). */
  rpe?: number;
  /** Reps in reserve, 0–10. */
  rir?: number;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  restS: number;
  notes: string;
  sets: WorkoutSet[];
  /** Progressive-overload chip: accepted or ignored for this session. */
  overload?: "accepted" | "ignored";
}

export interface RestState {
  exerciseEntryId: string;
  endsAt: number;
  durationS: number;
  /** True after the beep/flash for this end time has already played. */
  fired: boolean;
}

export interface Workout {
  id: string;
  name: string;
  templateId: string | null;
  startedAt: number;
  finishedAt: number | null;
  /** Recorded when the workout is saved, in whole minutes. */
  durationMin?: number;
  /** Planned session length in minutes. Missing means no budget. */
  budgetMin?: number;
  /** Hard stop for a work-night session, ms. Null or missing means off. */
  shiftEndAt?: number | null;
  exercises: WorkoutExercise[];
  rest: RestState | null;
  /** Present when this entry is a logged bike ride rather than a gym session. */
  ride?: RideInfo;
}

export type RideDirection = "in" | "out";

export interface RideInfo {
  direction: RideDirection;
  distanceKm: number;
  /** Moving time in seconds. */
  movingS: number;
  /** Estimated kcal (MET by speed band × body kg × hours). */
  kcal: number;
  /** Body weight used for the estimate. Null means the 75 kg fallback was used. */
  bodyKg: number | null;
  stravaUrl?: string;
  stravaId?: string;
  elevationM?: number;
  /** Simplified GPX track, [lat, lng] rounded to 5 decimals. */
  track?: [number, number][];
}

export interface Settings {
  sheetUrl: string;
  syncSecret: string;
  sound: boolean;
  wakeLock: boolean;
  notify: boolean;
  lastSyncAt: number | null;
  lastSyncError: string | null;
  /** Bumped by on-device migrations. Missing means 0 (the original seed). */
  dataVersion: number;
  /** Goal body weight in kilograms. */
  targetWeightKg: number;
  /** Goal date as YYYY-MM-DD. */
  targetWeightDate: string;
  /** Default "shift night" end time, HH:MM. */
  shiftEndTime: string;
  /** Whether new sessions start with the shift end warning on. */
  shiftEndDefault: boolean;
  /** Last JSON export, ms. Null when never exported. */
  lastExportAt: number | null;
  /** Hide the export reminder until this time, ms. */
  exportSnoozeUntil: number | null;
  /** navigator.storage.persist() has been asked on this phone. */
  persistAsked: boolean;
  /** Optional per-set effort field. Off by default. */
  effortField: "off" | "rpe" | "rir";
}

export interface BodyWeightEntry {
  id: string;
  kg: number;
  recordedAt: number;
  inClothes: boolean;
}

export interface OutboxItem {
  id: string;
  kind: "templates" | "exercises" | "workout" | "bodyWeights" | "rides";
  workoutId?: string;
  createdAt: number;
}

export interface BackupFile {
  version: 1;
  exportedAt: string;
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  settings: Settings;
  bodyWeights?: BodyWeightEntry[];
}

export interface TemplateRow {
  template_name: string;
  order: number;
  exercise: string;
  sets: number;
  reps: number | string;
  weight_kg: number;
  rest_s: number;
  notes: string;
}

export interface WorkoutRow {
  workout_id: string;
  date: string;
  template_name: string;
  exercise: string;
  set_no: number;
  kg: number;
  reps: number;
  completed: "TRUE" | "FALSE";
  duration_min: number;
  start_time: string;
  end_time: string;
  set_type: SetType;
  rpe: number | "";
  rir: number | "";
}

export interface ExerciseRow {
  name: string;
  body_part: string;
  category: string;
  is_custom: "TRUE" | "FALSE";
}

export interface BodyWeightRow {
  id: string;
  date: string;
  kg: number;
  in_clothes: "TRUE" | "FALSE";
}

export interface RideRow {
  id: string;
  date: string;
  direction: string;
  distance_km: number;
  moving_time: string;
  moving_min: number;
  avg_kmh: number;
  kcal: number;
  elevation_m: number | string;
  strava_id: string;
  strava_url: string;
  body_kg: number | string;
  has_map: "TRUE" | "FALSE";
}
