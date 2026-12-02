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
  reps: number;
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
}

export interface WorkoutSet {
  id: string;
  kg: number;
  reps: number;
  completed: boolean;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  restS: number;
  notes: string;
  sets: WorkoutSet[];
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
  exercises: WorkoutExercise[];
  rest: RestState | null;
}

export interface Settings {
  sheetUrl: string;
  syncSecret: string;
  sound: boolean;
  wakeLock: boolean;
  notify: boolean;
  lastSyncAt: number | null;
  lastSyncError: string | null;
}

export interface OutboxItem {
  id: string;
  kind: "templates" | "exercises" | "workout";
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
}

export interface TemplateRow {
  template_name: string;
  order: number;
  exercise: string;
  sets: number;
  reps: number;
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
}

export interface ExerciseRow {
  name: string;
  body_part: string;
  category: string;
  is_custom: "TRUE" | "FALSE";
}
