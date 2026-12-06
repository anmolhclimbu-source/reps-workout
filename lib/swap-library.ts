import type { BodyPart, Category } from "./types";

export interface LibraryRow {
  name: string;
  bodyPart: BodyPart;
  category: Category;
}

/**
 * Exercises added in version 12 for Coach's swap list. Existing users get them
 * through the version 3 data migration, matched by name without duplicates.
 * Names Coach used that the library already had (Hack Squat (Machine), Leg Press
 * (Machine), Lateral Raise (Cable), Bicep Curl (Cable) and so on) are reused and
 * are not repeated here.
 */
export const SWAP_LIBRARY: readonly LibraryRow[] = [
  // Chest
  { name: "Iso-Lateral Incline Press", bodyPart: "Chest", category: "Machine" },
  { name: "Iso-Lateral Chest Press", bodyPart: "Chest", category: "Machine" },
  { name: "Neutral-grip DB bench press", bodyPart: "Chest", category: "Dumbbell" },
  { name: "Incline DB press (neutral)", bodyPart: "Chest", category: "Dumbbell" },
  { name: "Incline machine chest press", bodyPart: "Chest", category: "Machine" },
  { name: "Low-to-high cable fly", bodyPart: "Chest", category: "Cable" },
  // Back
  { name: "Neutral or close-grip pulldown", bodyPart: "Back", category: "Cable" },
  { name: "Iso-Lateral Pulldown", bodyPart: "Back", category: "Machine" },
  { name: "Single-arm cable pulldown", bodyPart: "Back", category: "Cable" },
  { name: "Assisted pull-up", bodyPart: "Back", category: "Machine" },
  { name: "Straight-arm pulldown", bodyPart: "Back", category: "Cable" },
  { name: "Iso-Lateral Low Row", bodyPart: "Back", category: "Machine" },
  { name: "Single-arm cable row", bodyPart: "Back", category: "Cable" },
  { name: "Chest-supported DB row", bodyPart: "Back", category: "Dumbbell" },
  { name: "Chest-supported T-bar row", bodyPart: "Back", category: "Machine" },
  // Shoulders
  { name: "Machine lateral raise", bodyPart: "Shoulders", category: "Machine" },
  { name: "Lean-away DB lateral raise", bodyPart: "Shoulders", category: "Dumbbell" },
  { name: "Seated DB lateral raise", bodyPart: "Shoulders", category: "Dumbbell" },
  { name: "Reverse pec deck", bodyPart: "Shoulders", category: "Machine" },
  { name: "Cable rear-delt fly", bodyPart: "Shoulders", category: "Cable" },
  { name: "Chest-supported rear-delt DB raise", bodyPart: "Shoulders", category: "Dumbbell" },
  { name: "Band pull-apart", bodyPart: "Shoulders", category: "Band" },
  // Arms
  { name: "Machine preacher curl", bodyPart: "Biceps", category: "Machine" },
  { name: "Rope pushdown", bodyPart: "Triceps", category: "Cable" },
  { name: "Overhead cable extension", bodyPart: "Triceps", category: "Cable" },
  { name: "Single-arm cable pushdown", bodyPart: "Triceps", category: "Cable" },
  { name: "Triceps extension machine", bodyPart: "Triceps", category: "Machine" },
  // Legs and glutes
  { name: "Smith squat", bodyPart: "Legs", category: "Smith" },
  { name: "Belt squat", bodyPart: "Legs", category: "Machine" },
  { name: "Single-leg leg press", bodyPart: "Legs", category: "Machine" },
  { name: "Hip thrust machine", bodyPart: "Glutes", category: "Machine" },
  { name: "Smith hip thrust", bodyPart: "Glutes", category: "Smith" },
  { name: "Barbell glute bridge", bodyPart: "Glutes", category: "Barbell" },
  { name: "Cable pull-through", bodyPart: "Glutes", category: "Cable" },
  { name: "Single-leg DB hip thrust", bodyPart: "Glutes", category: "Dumbbell" },
  { name: "Lying leg curl", bodyPart: "Legs", category: "Machine" },
  { name: "Single-leg seated curl", bodyPart: "Legs", category: "Machine" },
  { name: "DB Romanian deadlift", bodyPart: "Legs", category: "Dumbbell" },
  { name: "Standing cable leg curl", bodyPart: "Legs", category: "Cable" },
  { name: "Slider leg curl", bodyPart: "Legs", category: "Bodyweight" },
  { name: "Single-leg extension", bodyPart: "Legs", category: "Machine" },
  { name: "Cable leg extension", bodyPart: "Legs", category: "Cable" },
  { name: "Spanish squat", bodyPart: "Legs", category: "Band" },
  { name: "Cable hip adduction", bodyPart: "Legs", category: "Cable" },
  { name: "Copenhagen plank", bodyPart: "Core", category: "Bodyweight" },
  // Core and mobility
  { name: "Machine crunch", bodyPart: "Core", category: "Machine" },
  { name: "Weighted decline sit-up", bodyPart: "Core", category: "Other" },
  { name: "Hip Flexor Stretch", bodyPart: "Legs", category: "Bodyweight" },
  { name: "Couch stretch", bodyPart: "Legs", category: "Bodyweight" },
  { name: "Half-kneeling hip flexor stretch", bodyPart: "Legs", category: "Bodyweight" },
];
