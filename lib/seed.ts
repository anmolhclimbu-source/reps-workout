import { buildCoachTemplates, ensureCoachExercises } from "./coach";
import { localTs } from "./format";
import { slugId } from "./logic";
import { SWAP_LIBRARY } from "./swap-library";
import type { BodyPart, Category, Exercise, Template, TemplateExercise, Workout, WorkoutExercise } from "./types";

type LibRow = [string, BodyPart, Category];

const LIBRARY: LibRow[] = [
  ["Ab Wheel", "Core", "Bodyweight"],
  ["Aerobics", "Cardio", "Cardio"],
  ["Arnold Press (Dumbbell)", "Shoulders", "Dumbbell"],
  ["Around the World", "Chest", "Dumbbell"],
  ["Back Extension", "Back", "Bodyweight"],
  ["Back Extension (Machine)", "Back", "Machine"],
  ["Ball Slams", "Full Body", "Other"],
  ["Battle Ropes", "Full Body", "Other"],
  ["Bench Dip", "Triceps", "Bodyweight"],
  ["Bench Press (Barbell)", "Chest", "Barbell"],
  ["Bench Press (Dumbbell)", "Chest", "Dumbbell"],
  ["Bench Press (Smith)", "Chest", "Smith"],
  ["Bent Over Row (Barbell)", "Back", "Barbell"],
  ["Bent Over Row (Dumbbell)", "Back", "Dumbbell"],
  ["Bicep Curl (Barbell)", "Biceps", "Barbell"],
  ["Bicep Curl (Cable)", "Biceps", "Cable"],
  ["Bicep Curl (Dumbbell)", "Biceps", "Dumbbell"],
  ["Bicycle Crunch", "Core", "Bodyweight"],
  ["Box Jump", "Legs", "Bodyweight"],
  ["Bulgarian Split Squat (Dumbbell)", "Legs", "Dumbbell"],
  ["Burpee", "Full Body", "Bodyweight"],
  ["Cable Crunch", "Core", "Cable"],
  ["Calf Press (Leg Press)", "Calves", "Machine"],
  ["Chest Fly (Dumbbell)", "Chest", "Dumbbell"],
  ["Chest Press (Machine)", "Chest", "Machine"],
  ["Chin Up", "Back", "Bodyweight"],
  ["Clean (Barbell)", "Full Body", "Barbell"],
  ["Close Grip Bench Press (Barbell)", "Triceps", "Barbell"],
  ["Concentration Curl (Dumbbell)", "Biceps", "Dumbbell"],
  ["Crunch", "Core", "Bodyweight"],
  ["Deadlift (Barbell)", "Back", "Barbell"],
  ["Decline Bench Press (Barbell)", "Chest", "Barbell"],
  ["Dip", "Chest", "Bodyweight"],
  ["Dumbbell Pullover", "Chest", "Dumbbell"],
  ["EZ Bar Curl", "Biceps", "Barbell"],
  ["Face Pull (Cable)", "Shoulders", "Cable"],
  ["Farmer Walk (Dumbbell)", "Full Body", "Dumbbell"],
  ["Front Raise (Dumbbell)", "Shoulders", "Dumbbell"],
  ["Front Squat (Barbell)", "Legs", "Barbell"],
  ["Glute Bridge", "Glutes", "Bodyweight"],
  ["Goblet Squat (Dumbbell)", "Legs", "Dumbbell"],
  ["Good Morning (Barbell)", "Back", "Barbell"],
  ["Hack Squat (Machine)", "Legs", "Machine"],
  ["Hammer Curl (Dumbbell)", "Biceps", "Dumbbell"],
  ["Hanging Leg Raise", "Core", "Bodyweight"],
  ["Hip Abductor (Machine)", "Glutes", "Machine"],
  ["Hip Adductor (Machine)", "Legs", "Machine"],
  ["Hip Thrust (Barbell)", "Glutes", "Barbell"],
  ["Incline Bench Press (Barbell)", "Chest", "Barbell"],
  ["Incline Smith Press", "Chest", "Smith"],
  ["Incline Bench Press (Dumbbell)", "Chest", "Dumbbell"],
  ["Incline Curl (Dumbbell)", "Biceps", "Dumbbell"],
  ["Inverted Row", "Back", "Bodyweight"],
  ["Jump Rope", "Cardio", "Cardio"],
  ["Jump Squat", "Legs", "Bodyweight"],
  ["Kettlebell Swing", "Full Body", "Kettlebell"],
  ["Knee Raise", "Core", "Bodyweight"],
  ["Lat Pulldown (Cable)", "Back", "Cable"],
  ["Lateral Raise (Cable)", "Shoulders", "Cable"],
  ["Lateral Raise (Dumbbell)", "Shoulders", "Dumbbell"],
  ["Leg Curl (Machine)", "Legs", "Machine"],
  ["Leg Extension (Machine)", "Legs", "Machine"],
  ["Leg Press (Machine)", "Legs", "Machine"],
  ["Lunge (Barbell)", "Legs", "Barbell"],
  ["Lunge (Dumbbell)", "Legs", "Dumbbell"],
  ["Military Press (Barbell)", "Shoulders", "Barbell"],
  ["Mountain Climber", "Core", "Bodyweight"],
  ["Nordic Curl", "Legs", "Bodyweight"],
  ["Overhead Press (Barbell)", "Shoulders", "Barbell"],
  ["Overhead Triceps Extension (Dumbbell)", "Triceps", "Dumbbell"],
  ["Pec Deck (Machine)", "Chest", "Machine"],
  ["Pendlay Row (Barbell)", "Back", "Barbell"],
  ["Plank", "Core", "Bodyweight"],
  ["Preacher Curl (Barbell)", "Biceps", "Barbell"],
  ["Pull Up", "Back", "Bodyweight"],
  ["Push Up", "Chest", "Bodyweight"],
  ["Reverse Curl (Barbell)", "Forearms", "Barbell"],
  ["Reverse Fly (Dumbbell)", "Shoulders", "Dumbbell"],
  ["Romanian Deadlift (Barbell)", "Legs", "Barbell"],
  ["Row (Machine)", "Back", "Machine"],
  ["Russian Twist", "Core", "Bodyweight"],
  ["Seated Calf Raise (Machine)", "Calves", "Machine"],
  ["Seated Leg Curl", "Legs", "Machine"],
  ["Seated Row (Cable)", "Back", "Cable"],
  ["Shoulder Press (Dumbbell)", "Shoulders", "Dumbbell"],
  ["Shoulder Press (Machine)", "Shoulders", "Machine"],
  ["Shrug (Barbell)", "Shoulders", "Barbell"],
  ["Shrug (Dumbbell)", "Shoulders", "Dumbbell"],
  ["Side Plank", "Core", "Bodyweight"],
  ["Single Arm Row (Dumbbell)", "Back", "Dumbbell"],
  ["Sit Up", "Core", "Bodyweight"],
  ["Skull Crusher (Barbell)", "Triceps", "Barbell"],
  ["Squat (Barbell)", "Legs", "Barbell"],
  ["Standing Calf Raise", "Calves", "Machine"],
  ["Step Up (Dumbbell)", "Legs", "Dumbbell"],
  ["Sumo Deadlift (Barbell)", "Legs", "Barbell"],
  ["Thruster (Barbell)", "Full Body", "Barbell"],
  ["Triceps Extension (Cable)", "Triceps", "Cable"],
  ["Triceps Pushdown (Cable)", "Triceps", "Cable"],
  ["Upright Row (Barbell)", "Shoulders", "Barbell"],
  ["Walking Lunge (Dumbbell)", "Legs", "Dumbbell"],
  ["Wrist Curl (Barbell)", "Forearms", "Barbell"],
  ["Y Raise", "Shoulders", "Dumbbell"],
  ["Zercher Squat (Barbell)", "Legs", "Barbell"],
];

type Plan = {
  name: string;
  sets: number;
  reps: number;
  kg: number;
  rest: number;
  notes?: string;
};

type Performed = { name: string; rest: number; sets: [number, number][]; notes?: string };

function exerciseId(name: string): string {
  return slugId("ex", name);
}

function plans(rows: Plan[]): TemplateExercise[] {
  return rows.map((row, index) => ({
    id: `te-${index}-${exerciseId(row.name)}`,
    exerciseId: exerciseId(row.name),
    sets: row.sets,
    reps: row.reps,
    weightKg: row.kg,
    restS: row.rest,
    notes: row.notes ?? "",
  }));
}

function performed(workoutId: string, rows: Performed[]): WorkoutExercise[] {
  return rows.map((row, index) => ({
    id: `${workoutId}-e${index}`,
    exerciseId: exerciseId(row.name),
    restS: row.rest,
    notes: row.notes ?? "",
    sets: row.sets.map(([kg, reps], setIndex) => ({
      id: `${workoutId}-e${index}-s${setIndex}`,
      kg,
      reps,
      completed: true,
    })),
  }));
}

function session(opts: {
  id: string;
  name: string;
  templateId?: string;
  start: number;
  minutes: number;
  blocks: Performed[];
}): Workout {
  return {
    id: opts.id,
    name: opts.name,
    templateId: opts.templateId ?? null,
    startedAt: opts.start,
    finishedAt: opts.start + opts.minutes * 60_000,
    rest: null,
    exercises: performed(opts.id, opts.blocks),
  };
}

export function libraryExercises(): Exercise[] {
  const rows: LibRow[] = [
    ...LIBRARY,
    ...SWAP_LIBRARY.map((row): LibRow => [row.name, row.bodyPart, row.category]),
  ];
  return rows.map(([name, bodyPart, category]) => ({
    id: exerciseId(name),
    name,
    bodyPart,
    category,
    custom: false,
  }));
}

export function buildSeed(): { exercises: Exercise[]; templates: Template[]; workouts: Workout[] } {
  const exercises = ensureCoachExercises(libraryExercises());

  const templates: Template[] = [
    {
      id: "tpl-push",
      name: "Push Day",
      createdAt: localTs(2026, 11, 1, 9, 0),
      updatedAt: localTs(2026, 11, 12, 10, 0),
      position: 10,
      archived: true,
      exercises: plans([
        { name: "Pec Deck (Machine)", sets: 3, reps: 12, kg: 40, rest: 90 },
        { name: "Bench Press (Barbell)", sets: 4, reps: 6, kg: 70, rest: 180, notes: "Set up tight. Pause on the chest." },
        { name: "Bench Press (Dumbbell)", sets: 3, reps: 8, kg: 24, rest: 120 },
        { name: "Shoulder Press (Dumbbell)", sets: 3, reps: 8, kg: 18, rest: 120 },
        { name: "Lateral Raise (Dumbbell)", sets: 3, reps: 12, kg: 8, rest: 60 },
        { name: "Triceps Pushdown (Cable)", sets: 3, reps: 12, kg: 25, rest: 60 },
        { name: "Overhead Triceps Extension (Dumbbell)", sets: 3, reps: 12, kg: 10, rest: 60 },
      ]),
    },
    {
      id: "tpl-pull",
      name: "Pull Day",
      createdAt: localTs(2026, 11, 1, 9, 0),
      updatedAt: localTs(2026, 11, 13, 10, 0),
      position: 11,
      archived: true,
      exercises: plans([
        { name: "Bent Over Row (Barbell)", sets: 4, reps: 8, kg: 60, rest: 150 },
        { name: "Lat Pulldown (Cable)", sets: 3, reps: 10, kg: 54, rest: 90 },
        { name: "Seated Row (Cable)", sets: 3, reps: 10, kg: 50, rest: 90 },
        { name: "Single Arm Row (Dumbbell)", sets: 3, reps: 10, kg: 22, rest: 90 },
        { name: "Face Pull (Cable)", sets: 3, reps: 15, kg: 14, rest: 60 },
        { name: "Bicep Curl (Barbell)", sets: 3, reps: 8, kg: 30, rest: 75 },
        { name: "Hammer Curl (Dumbbell)", sets: 3, reps: 10, kg: 12, rest: 60 },
      ]),
    },
    {
      id: "tpl-legs",
      name: "Legs And Abs",
      createdAt: localTs(2026, 11, 1, 9, 0),
      updatedAt: localTs(2026, 11, 15, 10, 0),
      position: 12,
      archived: true,
      exercises: plans([
        { name: "Squat (Barbell)", sets: 4, reps: 5, kg: 100, rest: 180, notes: "Brace. Full depth." },
        { name: "Hanging Leg Raise", sets: 3, reps: 12, kg: 0, rest: 60 },
        { name: "Hip Adductor (Machine)", sets: 3, reps: 12, kg: 45, rest: 60 },
        { name: "Standing Calf Raise", sets: 4, reps: 12, kg: 60, rest: 60 },
        { name: "Romanian Deadlift (Barbell)", sets: 3, reps: 8, kg: 80, rest: 150 },
        { name: "Leg Curl (Machine)", sets: 3, reps: 12, kg: 35, rest: 75 },
        { name: "Leg Extension (Machine)", sets: 3, reps: 12, kg: 40, rest: 75 },
        { name: "Cable Crunch", sets: 3, reps: 12, kg: 30, rest: 60 },
      ]),
    },
  ];

  // Template ids on the plan rows collide across templates because plans() restarts the index.
  // Make them unique per template.
  for (const template of templates) {
    template.exercises = template.exercises.map((ex, index) => ({
      ...ex,
      id: `${template.id}-e${index}`,
    }));
  }

  const byName = new Map(exercises.map((exercise) => [exercise.name, exercise.id]));
  templates.push(
    ...buildCoachTemplates((name) => {
      const id = byName.get(name);
      if (!id) throw new Error(`Seed is missing ${name}`);
      return id;
    }, localTs(2026, 12, 2, 17, 0)),
  );

  const workouts: Workout[] = [
    session({
      id: "wo-push-1112",
      name: "Push Day",
      templateId: "tpl-push",
      start: localTs(2026, 11, 12, 10, 0),
      minutes: 62,
      blocks: [
        { name: "Pec Deck (Machine)", rest: 90, sets: [[30, 12], [35, 12], [40, 12]] },
        { name: "Bench Press (Barbell)", rest: 180, sets: [[50, 6], [60, 6], [70, 5], [70, 5]] },
        { name: "Bench Press (Dumbbell)", rest: 120, sets: [[16, 8], [20, 8], [22, 8]] },
        { name: "Shoulder Press (Dumbbell)", rest: 120, sets: [[14, 8], [16, 8], [18, 8]] },
        { name: "Lateral Raise (Dumbbell)", rest: 60, sets: [[6, 12], [8, 12], [8, 12]] },
        { name: "Triceps Pushdown (Cable)", rest: 60, sets: [[18, 12], [22, 12], [25, 12]] },
        { name: "Overhead Triceps Extension (Dumbbell)", rest: 60, sets: [[8, 12], [10, 12], [10, 12]] },
      ],
    }),
    session({
      id: "wo-pull-1113",
      name: "Pull Day",
      templateId: "tpl-pull",
      start: localTs(2026, 11, 13, 10, 0),
      minutes: 58,
      blocks: [
        { name: "Bent Over Row (Barbell)", rest: 150, sets: [[40, 8], [50, 8], [60, 8], [60, 6]] },
        { name: "Lat Pulldown (Cable)", rest: 90, sets: [[36, 10], [42, 10], [48, 10]] },
        { name: "Seated Row (Cable)", rest: 90, sets: [[35, 10], [40, 10], [45, 10]] },
        { name: "Single Arm Row (Dumbbell)", rest: 90, sets: [[16, 10], [20, 10], [22, 10]] },
        { name: "Face Pull (Cable)", rest: 60, sets: [[10, 15], [12, 15], [12, 15]] },
        { name: "Bicep Curl (Barbell)", rest: 75, sets: [[20, 8], [22.5, 8], [25, 8]] },
        { name: "Hammer Curl (Dumbbell)", rest: 60, sets: [[10, 10], [12, 10], [12, 10]] },
      ],
    }),
    session({
      id: "wo-legs-1115",
      name: "Legs And Abs",
      templateId: "tpl-legs",
      start: localTs(2026, 11, 15, 10, 0),
      minutes: 70,
      blocks: [
        { name: "Squat (Barbell)", rest: 180, sets: [[60, 5], [80, 5], [100, 5], [100, 5]] },
        { name: "Hanging Leg Raise", rest: 60, sets: [[0, 8], [0, 10], [0, 12]] },
        { name: "Hip Adductor (Machine)", rest: 60, sets: [[30, 12], [40, 12], [45, 12]] },
        { name: "Standing Calf Raise", rest: 60, sets: [[40, 12], [50, 12], [60, 12], [60, 10]] },
        { name: "Romanian Deadlift (Barbell)", rest: 150, sets: [[60, 8], [70, 8], [80, 8]] },
        { name: "Leg Curl (Machine)", rest: 75, sets: [[25, 12], [30, 12], [35, 12]] },
        { name: "Leg Extension (Machine)", rest: 75, sets: [[30, 12], [35, 12], [40, 12]] },
        { name: "Cable Crunch", rest: 60, sets: [[20, 12], [25, 12], [30, 12]] },
      ],
    }),
    session({
      id: "wo-2026-11-16",
      name: "Morning Workout",
      start: localTs(2026, 11, 16, 7, 10),
      minutes: 75,
      blocks: [
        { name: "Incline Bench Press (Barbell)", rest: 150, sets: [[40, 8], [50, 8], [55, 8]] },
        { name: "Lat Pulldown (Cable)", rest: 90, sets: [[40, 10], [46, 10], [52, 10]] },
        { name: "Chest Press (Machine)", rest: 90, sets: [[40, 6], [45, 6], [50, 6]] },
        { name: "Seated Row (Cable)", rest: 90, sets: [[40, 10], [46, 10], [52, 10]] },
        { name: "Lateral Raise (Cable)", rest: 60, sets: [[5, 12], [6.25, 12]] },
        { name: "Face Pull (Cable)", rest: 60, sets: [[11.25, 15], [13.75, 15]] },
        { name: "Bicep Curl (Barbell)", rest: 75, sets: [[20, 8], [25, 8], [27.5, 8]] },
        { name: "Triceps Extension (Cable)", rest: 60, sets: [[22.5, 12], [30, 12]] },
        { name: "Bench Press (Dumbbell)", rest: 120, sets: [[16, 8], [20, 8], [24, 8]] },
      ],
    }),
    session({
      id: "wo-2026-11-20",
      name: "Morning Workout",
      start: localTs(2026, 11, 20, 7, 0),
      minutes: 80,
      blocks: [
        { name: "Incline Bench Press (Barbell)", rest: 150, sets: [[40, 8], [50, 8], [55, 8]] },
        { name: "Lat Pulldown (Cable)", rest: 90, sets: [[42, 10], [48, 10], [52, 10]] },
        { name: "Chest Press (Machine)", rest: 90, sets: [[40, 6], [45, 6], [50, 6]] },
        { name: "Seated Row (Cable)", rest: 90, sets: [[42, 10], [48, 10], [52, 10]] },
        { name: "Lateral Raise (Cable)", rest: 60, sets: [[5, 12], [6.25, 12]] },
        { name: "Face Pull (Cable)", rest: 60, sets: [[12.5, 15], [13.75, 15]] },
        { name: "Bicep Curl (Barbell)", rest: 75, sets: [[22.5, 8], [25, 8], [27.5, 8]] },
        { name: "Triceps Extension (Cable)", rest: 60, sets: [[25, 12], [30, 12]] },
        { name: "Bench Press (Dumbbell)", rest: 120, sets: [[18, 8], [22, 8], [24, 8]] },
      ],
    }),
    session({
      id: "wo-2026-11-26",
      name: "Morning Workout",
      start: localTs(2026, 11, 26, 6, 45),
      minutes: 99,
      blocks: [
        { name: "Bench Press (Dumbbell)", rest: 120, sets: [[16, 8], [20, 8], [22, 8], [24, 8]] },
        { name: "Lat Pulldown (Cable)", rest: 90, sets: [[45, 8], [54, 8], [61, 8]] },
        { name: "Chest Press (Machine)", rest: 90, sets: [[40, 8], [45, 6], [50, 6]] },
        { name: "Seated Row (Cable)", rest: 90, sets: [[40, 10], [45, 10], [50, 10]] },
      ],
    }),
    session({
      id: "wo-2026-11-30",
      name: "Morning Workout",
      start: localTs(2026, 11, 30, 6, 30),
      minutes: 121,
      blocks: [
        { name: "Incline Bench Press (Barbell)", rest: 150, sets: [[40, 8], [50, 8], [55, 8], [60, 8]] },
        { name: "Lat Pulldown (Cable)", rest: 90, sets: [[45, 10], [50, 10], [54, 10]] },
        { name: "Chest Press (Machine)", rest: 90, sets: [[40, 8], [45, 8], [50, 6]] },
        { name: "Seated Row (Cable)", rest: 90, sets: [[40, 8], [45, 8], [50, 8]] },
        { name: "Lateral Raise (Cable)", rest: 60, sets: [[5, 12], [5, 12], [6.25, 12]] },
        { name: "Face Pull (Cable)", rest: 60, sets: [[11.25, 15], [13.75, 15]] },
        { name: "Bicep Curl (Barbell)", rest: 75, sets: [[22.5, 8], [27.5, 8], [30, 8]] },
        { name: "Triceps Extension (Cable)", rest: 60, sets: [[22.5, 12], [28.75, 12]] },
      ],
    }),
  ];

  return { exercises, templates, workouts };
}
