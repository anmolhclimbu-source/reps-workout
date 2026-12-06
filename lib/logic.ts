import { DEFAULT_TARGET_DATE, DEFAULT_TARGET_WEIGHT_KG } from "./body-weight";
import { previousFor, prefillKg, prefillReps } from "./history";
import type {
  BackupFile,
  BodyPart,
  BodyWeightEntry,
  Category,
  Exercise,
  RideInfo,
  SetType,
  Settings,
  Template,
  TemplateExercise,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "./types";
import { BODY_PARTS, CATEGORIES } from "./types";

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
}

export function slugId(prefix: string, name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${prefix}-${slug}`;
}

/** Epley estimated one-rep max. Returns 0 when the set has no external load. */
export function epley(kg: number, reps: number): number {
  if (!(kg > 0) || !(reps > 0)) return 0;
  if (reps === 1) return kg;
  return kg * (1 + reps / 30);
}

/**
 * Comparable score for "was this better?".
 * Loaded sets use Epley. Bodyweight sets (0 kg) score by reps.
 */
export function setScore(kg: number, reps: number): number {
  if (!(reps > 0)) return 0;
  if (!(kg > 0)) return reps;
  return epley(kg, reps);
}

export function defaultSettings(): Settings {
  return {
    sheetUrl: "",
    syncSecret: "",
    sound: true,
    wakeLock: true,
    notify: false,
    lastSyncAt: null,
    lastSyncError: null,
    dataVersion: 0,
    targetWeightKg: DEFAULT_TARGET_WEIGHT_KG,
    targetWeightDate: DEFAULT_TARGET_DATE,
    shiftEndTime: "21:30",
    shiftEndDefault: false,
    lastExportAt: null,
    exportSnoozeUntil: null,
    persistAsked: false,
    effortField: "off",
  };
}

/** First number in a target such as "8-10" or "10". */
export function repsLowerBound(target: string): number {
  const match = target.match(/\d+(\.\d+)?/);
  if (!match) return 0;
  const n = Math.round(Number(match[0]));
  return Number.isFinite(n) ? n : 0;
}

export function repsLabel(exercise: { reps: number; repsTarget?: string }): string {
  const text = exercise.repsTarget?.trim();
  return text || String(exercise.reps);
}

export function setTypeOf(set: { setType?: SetType; toFailure?: boolean }): SetType {
  if (set.setType) return set.setType;
  if (set.toFailure) return "failure";
  return "normal";
}

export function isWarmup(set: { setType?: SetType; toFailure?: boolean }): boolean {
  return setTypeOf(set) === "warmup";
}

/** 1-based count of non-warm-up sets through this row. Null for a warm-up. */
export function workingSetNumber(sets: { setType?: SetType; toFailure?: boolean }[], index: number): number | null {
  if (isWarmup(sets[index] ?? {})) return null;
  let n = 0;
  for (let i = 0; i <= index; i++) {
    if (!isWarmup(sets[i] ?? {})) n += 1;
  }
  return n;
}

export function setBadge(sets: { setType?: SetType; toFailure?: boolean }[], index: number): string {
  const type = setTypeOf(sets[index] ?? {});
  if (type === "warmup") return "W";
  if (type === "failure") return "F";
  if (type === "drop") return "D";
  return String(workingSetNumber(sets, index) ?? index + 1);
}

export function workoutVolume(workout: Workout): number {
  let total = 0;
  for (const ex of workout.exercises) {
    for (const set of ex.sets) {
      if (!set.completed || isWarmup(set) || !(set.kg > 0) || !(set.reps > 0)) continue;
      total += set.kg * set.reps;
    }
  }
  return total;
}

export function completedSetCount(workout: Workout): number {
  let n = 0;
  for (const ex of workout.exercises) {
    for (const set of ex.sets) if (set.completed) n += 1;
  }
  return n;
}

export function plannedSetCount(workout: Workout): number {
  return workout.exercises.reduce((n, ex) => n + ex.sets.length, 0);
}

export function bestSet(sets: WorkoutSet[]): WorkoutSet | null {
  let best: WorkoutSet | null = null;
  let bestScore = 0;
  for (const set of sets) {
    if (!set.completed || isWarmup(set)) continue;
    const score = setScore(set.kg, set.reps);
    if (score > bestScore) {
      best = set;
      bestScore = score;
    }
  }
  return best;
}

export function bestScoreOf(sets: WorkoutSet[]): number {
  const winner = bestSet(sets);
  return winner ? setScore(winner.kg, winner.reps) : 0;
}

export function finishedWorkouts(workouts: Workout[]): Workout[] {
  return workouts.filter((w) => w.finishedAt != null);
}

export function prExerciseIds(workout: Workout, history: Workout[]): string[] {
  const prior = new Map<string, number>();
  for (const w of history) {
    if (w.id === workout.id || w.finishedAt == null || w.startedAt >= workout.startedAt) continue;
    for (const ex of w.exercises) {
      prior.set(ex.exerciseId, Math.max(prior.get(ex.exerciseId) ?? 0, bestScoreOf(ex.sets)));
    }
  }
  const prs: string[] = [];
  for (const ex of workout.exercises) {
    const score = bestScoreOf(ex.sets);
    if (score > (prior.get(ex.exerciseId) ?? 0)) prs.push(ex.exerciseId);
  }
  return prs;
}

export function previousCompletedSets(
  exerciseId: string,
  before: number,
  workouts: Workout[],
  relatedIds?: readonly string[],
): { kg: number; reps: number }[] | null {
  const ids = new Set(relatedIds?.length ? relatedIds : [exerciseId]);
  const prior = workouts
    .filter((w) => w.finishedAt != null && w.startedAt < before)
    .filter((w) =>
      w.exercises.some(
        (ex) => ids.has(ex.exerciseId) && ex.sets.some((s) => s.completed && s.reps > 0),
      ),
    )
    .sort((a, b) => b.startedAt - a.startedAt);
  const last = prior[0];
  if (!last) return null;
  const ex =
    last.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.completed && s.reps > 0 && !isWarmup(s))) ??
    last.exercises.find((e) => ids.has(e.exerciseId) && e.sets.some((s) => s.completed && s.reps > 0 && !isWarmup(s)));
  if (!ex) return null;
  const sets = ex.sets
    .filter((s) => s.completed && s.reps > 0 && !isWarmup(s))
    .map((s) => ({ kg: s.kg, reps: s.reps }));
  return sets.length ? sets : null;
}

export function lastSessionBest(
  exerciseId: string,
  workouts: Workout[],
  relatedIds?: readonly string[],
): { kg: number; reps: number } | null {
  const sets = previousCompletedSets(exerciseId, Number.POSITIVE_INFINITY, workouts, relatedIds);
  if (!sets) return null;
  return sets.reduce((best, set) => (setScore(set.kg, set.reps) > setScore(best.kg, best.reps) ? set : best));
}

export function makeSets(
  count: number,
  targetKg: number,
  targetReps: number,
  previous: { kg: number; reps: number }[] | null,
  ids: string[] = [],
  options?: { lastSetToFailure?: boolean; repsTarget?: string },
): WorkoutSet[] {
  const n = Math.max(1, Math.round(count) || 1);
  const sets: WorkoutSet[] = [];
  const lastPrev = previous?.filter((set) => set.kg > 0).at(-1);
  for (let i = 0; i < n; i++) {
    const prev = previous?.[i];
    const set: WorkoutSet = {
      id: ids[i] ?? newId(),
      kg: prev && prev.kg > 0 ? prev.kg : lastPrev?.kg ?? targetKg,
      reps: prev && prev.reps > 0 ? prev.reps : targetReps,
      completed: false,
      setType: options?.lastSetToFailure && i === n - 1 ? "failure" : "normal",
    };
    if (options?.repsTarget) set.repsTarget = options.repsTarget;
    sets.push(set);
  }
  return sets;
}

/** Drops one set and leaves the list empty if it was the last one. */
export function removeSetAt<T>(sets: T[], index: number): T[] {
  if (index < 0 || index >= sets.length) return sets;
  return sets.filter((_, i) => i !== index);
}

export function insertSetAt<T>(sets: T[], index: number, item: T): T[] {
  const next = sets.slice();
  const at = Math.max(0, Math.min(index, next.length));
  next.splice(at, 0, item);
  return next;
}

export function addedSet(sets: WorkoutSet[], id: string): WorkoutSet {
  const last = sets[sets.length - 1];
  return { id, kg: last?.kg ?? 0, reps: last?.reps ?? 0, completed: false, setType: "normal" };
}

export function moveItem<T>(items: T[], index: number, dir: -1 | 1): T[] {
  const next = index + dir;
  if (index < 0 || index >= items.length || next < 0 || next >= items.length) return items;
  const copy = items.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(next, 0, item!);
  return copy;
}

export function duplicateName(name: string, taken: string[]): string {
  const lower = new Set(taken.map((t) => t.toLowerCase()));
  let candidate = `${name} copy`;
  let n = 2;
  while (lower.has(candidate.toLowerCase())) {
    candidate = `${name} copy ${n}`;
    n += 1;
  }
  return candidate;
}

export function duplicateTemplate(template: Template, now: number, takenNames: string[]): Template {
  return {
    ...template,
    id: newId(),
    name: duplicateName(template.name, takenNames),
    createdAt: now,
    updatedAt: now,
    position: template.position + 0.5,
    exercises: template.exercises.map((ex) => ({ ...ex, id: newId() })),
  };
}

export function normalizePositions(templates: Template[]): Template[] {
  return templates
    .slice()
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
    .map((t, i) => ({ ...t, position: i }));
}

export function restRemaining(endsAt: number, now: number): number {
  return Math.max(0, endsAt - now);
}

/** Shift a rest end time. Extending a finished timer starts from now. Never goes below now. */
export function shiftRestEnd(endsAt: number, now: number, deltaSeconds: number): number {
  const base = deltaSeconds > 0 ? Math.max(endsAt, now) : endsAt;
  return Math.max(now, base + deltaSeconds * 1000);
}

export function durationMinutes(startedAt: number, finishedAt: number): number {
  return Math.max(1, Math.round((finishedAt - startedAt) / 60000));
}

export function isAppsScriptUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return (
      u.protocol === "https:" &&
      u.hostname === "script.google.com" &&
      u.pathname.includes("/macros/s/") &&
      u.pathname.endsWith("/exec")
    );
  } catch {
    return false;
  }
}

export function categoryFromName(name: string): Category {
  const match = name.match(/\(([^)]+)\)\s*$/);
  const raw = match?.[1]?.toLowerCase() ?? "";
  const map: Record<string, Category> = {
    barbell: "Barbell",
    dumbbell: "Dumbbell",
    machine: "Machine",
    cable: "Cable",
    bodyweight: "Bodyweight",
    smith: "Smith",
    kettlebell: "Kettlebell",
    band: "Band",
    cardio: "Cardio",
  };
  return map[raw] ?? "Other";
}

export function isBodyPart(value: string): value is BodyPart {
  return (BODY_PARTS as readonly string[]).includes(value);
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

export function exerciseNameTaken(exercises: Exercise[], name: string, exceptId?: string): boolean {
  const n = name.trim().toLowerCase();
  return exercises.some((e) => e.id !== exceptId && e.name.trim().toLowerCase() === n);
}

export function templateStamp(template: Template, workouts: Workout[]): number {
  let latest = template.updatedAt;
  for (const w of workouts) {
    if (w.templateId === template.id && w.finishedAt != null && w.startedAt > latest) {
      latest = w.startedAt;
    }
  }
  return latest;
}

export interface StartOptions {
  budgetMin?: number;
  shiftEndAt?: number | null;
  /** Template exercise id → accepted kg, or "ignored". */
  overloads?: Record<string, number | "ignored">;
}

function acceptOverloadSets(sets: WorkoutSet[], kg: number): WorkoutSet[] {
  return sets.map((set) => (set.completed || isWarmup(set) || setTypeOf(set) === "drop" ? set : { ...set, kg }));
}

export function buildWorkoutFromTemplate(
  template: Template,
  history: Workout[],
  now: number,
  id: string,
  exercises: Exercise[] = [],
  options: StartOptions = {},
): Workout {
  return {
    id,
    name: template.name,
    templateId: template.id,
    startedAt: now,
    finishedAt: null,
    rest: null,
    ...(options.budgetMin && options.budgetMin > 0 ? { budgetMin: options.budgetMin } : {}),
    shiftEndAt: options.shiftEndAt ?? null,
    exercises: template.exercises.map((ex) => {
      const previous = previousFor(ex.exerciseId, now, history, exercises);
      const logged = previous?.origin === "log" ? previous.sets : null;
      const fallbackKg = prefillKg(previous, 0, ex.weightKg);
      const fallbackReps = prefillReps(previous, 0, ex.reps);
      const sets = makeSets(
        ex.sets,
        fallbackKg,
        fallbackReps,
        logged,
        [],
        {
          repsTarget: repsLabel(ex),
          lastSetToFailure: ex.lastSetToFailure === true,
        },
      );
      const choice = options.overloads?.[ex.id];
      const entry: WorkoutExercise = {
        id: newId(),
        exerciseId: ex.exerciseId,
        restS: ex.restS,
        notes: ex.notes,
        // Accepting only changes this session's prefill. The template is untouched.
        sets: typeof choice === "number" ? acceptOverloadSets(sets, choice) : sets,
      };
      if (typeof choice === "number") entry.overload = "accepted";
      else if (choice === "ignored") entry.overload = "ignored";
      return entry;
    }),
  };
}

export function buildEmptyWorkout(now: number, id: string, name = "Workout", options: StartOptions = {}): Workout {
  return {
    id,
    name,
    templateId: null,
    startedAt: now,
    finishedAt: null,
    exercises: [],
    rest: null,
    ...(options.budgetMin && options.budgetMin > 0 ? { budgetMin: options.budgetMin } : {}),
    shiftEndAt: options.shiftEndAt ?? null,
  };
}

export function workoutAsTemplate(workout: Workout, now: number, takenNames: string[]): Template {
  let name = workout.name.trim() || "Workout";
  const lower = new Set(takenNames.map((n) => n.toLowerCase()));
  if (lower.has(name.toLowerCase())) name = duplicateName(name, takenNames);
  return {
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    position: now,
    exercises: workout.exercises.map((ex) => {
      const top = bestSet(ex.sets);
      const last = [...ex.sets].reverse().find((s) => s.reps > 0) ?? ex.sets[ex.sets.length - 1];
      const plan: TemplateExercise = {
        id: newId(),
        exerciseId: ex.exerciseId,
        sets: Math.max(1, ex.sets.length),
        reps: top?.reps || last?.reps || 8,
        weightKg: top?.kg ?? last?.kg ?? 0,
        restS: ex.restS || 90,
        notes: ex.notes,
      };
      return plan;
    }),
  };
}

export function filterExercises(
  exercises: Exercise[],
  query: string,
  bodyPart: BodyPart | "Any",
  category: Category | "Any",
): Exercise[] {
  const q = query.trim().toLowerCase();
  return exercises.filter((e) => {
    if (bodyPart !== "Any" && e.bodyPart !== bodyPart) return false;
    if (category !== "Any" && e.category !== category) return false;
    if (q && !e.name.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function lastPerformedMap(workouts: Workout[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const w of workouts) {
    if (w.finishedAt == null) continue;
    for (const ex of w.exercises) {
      if (!ex.sets.some((s) => s.completed && s.reps > 0)) continue;
      map.set(ex.exerciseId, Math.max(map.get(ex.exerciseId) ?? 0, w.startedAt));
    }
  }
  return map;
}

export function sortExercises(
  list: Exercise[],
  mode: "name" | "recent",
  lastAt: Map<string, number>,
): Exercise[] {
  const copy = list.slice();
  if (mode === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy.sort(
    (a, b) => (lastAt.get(b.id) ?? 0) - (lastAt.get(a.id) ?? 0) || a.name.localeCompare(b.name),
  );
}

export interface MonthGroup {
  key: string;
  labelTs: number;
  workouts: Workout[];
}

export function groupWorkoutsByMonth(workouts: Workout[]): MonthGroup[] {
  const finished = finishedWorkouts(workouts).sort((a, b) => b.startedAt - a.startedAt);
  const groups: MonthGroup[] = [];
  for (const w of finished) {
    const d = new Date(w.startedAt);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const last = groups[groups.length - 1];
    if (!last || last.key !== key) groups.push({ key, labelTs: w.startedAt, workouts: [w] });
    else last.workouts.push(w);
  }
  return groups;
}

export interface RecentPr {
  workoutId: string;
  at: number;
  exerciseId: string;
  kg: number;
  reps: number;
}

export function recentPrs(workouts: Workout[], limit: number): RecentPr[] {
  const finished = finishedWorkouts(workouts).sort((a, b) => b.startedAt - a.startedAt);
  const out: RecentPr[] = [];
  for (const w of finished) {
    const ids = new Set(prExerciseIds(w, workouts));
    for (const ex of w.exercises) {
      if (!ids.has(ex.exerciseId)) continue;
      const top = bestSet(ex.sets);
      if (!top) continue;
      out.push({
        workoutId: w.id,
        at: w.startedAt,
        exerciseId: ex.exerciseId,
        kg: top.kg,
        reps: top.reps,
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export function periodStats(workouts: Workout[], now: number) {
  // Gym sessions only: logged rides have their own stats.
  const finished = finishedWorkouts(workouts).filter((w) => !w.ride);
  const windowStart = now - 30 * 86_400_000;
  const recent = finished.filter((w) => w.startedAt >= windowStart && w.startedAt <= now);
  const sum = (list: Workout[]) => list.reduce((total, w) => total + workoutVolume(w), 0);
  return {
    workouts: finished.length,
    recentWorkouts: recent.length,
    recentVolume: sum(recent),
    totalVolume: sum(finished),
  };
}

export function exerciseHistory(
  exerciseId: string,
  workouts: Workout[],
): (WorkoutExercise & { at: number; workoutId: string; workoutName: string })[] {
  return finishedWorkouts(workouts)
    .filter((w) => w.exercises.some((ex) => ex.exerciseId === exerciseId && ex.sets.some((s) => s.completed)))
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((w) => {
      const ex = w.exercises.find((e) => e.exerciseId === exerciseId)!;
      return { ...ex, at: w.startedAt, workoutId: w.id, workoutName: w.name };
    });
}

function cleanRide(raw: unknown): RideInfo | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<RideInfo>;
  if (typeof r.distanceKm !== "number" || typeof r.movingS !== "number") return undefined;
  const ride: RideInfo = {
    direction: r.direction === "out" ? "out" : "in",
    distanceKm: r.distanceKm,
    movingS: r.movingS,
    kcal: typeof r.kcal === "number" ? r.kcal : 0,
    bodyKg: typeof r.bodyKg === "number" ? r.bodyKg : null,
  };
  if (typeof r.stravaUrl === "string" && r.stravaUrl) ride.stravaUrl = r.stravaUrl;
  if (typeof r.stravaId === "string" && r.stravaId) ride.stravaId = r.stravaId;
  if (typeof r.elevationM === "number") ride.elevationM = r.elevationM;
  if (Array.isArray(r.track)) {
    const track = r.track.filter(
      (p): p is [number, number] => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number",
    );
    if (track.length >= 2) ride.track = track;
  }
  return ride;
}

function normalizeWorkout(w: Workout): Workout {
  const out: Workout = {
    id: w.id,
    name: w.name || "Workout",
    templateId: w.templateId ?? null,
    startedAt: w.startedAt,
    finishedAt: w.finishedAt ?? null,
    rest: w.rest ?? null,
    exercises: Array.isArray(w.exercises) ? w.exercises : [],
  };
  if (typeof w.durationMin === "number") out.durationMin = w.durationMin;
  if (typeof w.budgetMin === "number") out.budgetMin = w.budgetMin;
  if (typeof w.shiftEndAt === "number") out.shiftEndAt = w.shiftEndAt;
  const ride = cleanRide(w.ride);
  if (ride) out.ride = ride;
  return out;
}

function cleanBodyWeights(raw: unknown[]): BodyWeightEntry[] {
  const out: BodyWeightEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<BodyWeightEntry>;
    if (typeof entry.kg !== "number" || !(entry.kg > 0) || typeof entry.recordedAt !== "number") continue;
    out.push({
      id: typeof entry.id === "string" && entry.id ? entry.id : `bw-${entry.recordedAt}`,
      kg: Math.round(entry.kg * 10) / 10,
      recordedAt: entry.recordedAt,
      inClothes: entry.inClothes === true,
    });
  }
  return out;
}

export function parseBackup(raw: string): { ok: true; data: BackupFile } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  if (!parsed || typeof parsed !== "object") return { ok: false, error: "Backup must be a JSON object." };
  const obj = parsed as Partial<BackupFile>;
  if (obj.version !== 1) return { ok: false, error: "This app reads backup version 1 only." };
  if (!Array.isArray(obj.exercises) || !Array.isArray(obj.templates) || !Array.isArray(obj.workouts)) {
    return { ok: false, error: "Backup is missing exercises, templates, or workouts." };
  }
  for (const ex of obj.exercises) {
    if (!ex || typeof ex.id !== "string" || typeof ex.name !== "string") {
      return { ok: false, error: "An exercise in the backup is missing an id or name." };
    }
    if (!isBodyPart(ex.bodyPart) || !isCategory(ex.category)) {
      return { ok: false, error: `Exercise “${ex.name}” has a body part or category this app does not know.` };
    }
  }
  for (const t of obj.templates) {
    if (!t || typeof t.id !== "string" || typeof t.name !== "string" || !Array.isArray(t.exercises)) {
      return { ok: false, error: "A template in the backup is incomplete." };
    }
  }
  for (const w of obj.workouts) {
    if (!w || typeof w.id !== "string" || typeof w.startedAt !== "number" || !Array.isArray(w.exercises)) {
      return { ok: false, error: "A workout in the backup is incomplete." };
    }
  }
  return {
    ok: true,
    data: {
      version: 1,
      exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : new Date().toISOString(),
      exercises: obj.exercises,
      templates: obj.templates.map((t) => ({
        ...t,
        position: typeof t.position === "number" ? t.position : 0,
        exercises: t.exercises.map((ex) => ({ ...ex, notes: ex.notes ?? "" })),
      })),
      workouts: obj.workouts.map((w) => normalizeWorkout(w)),
      settings: { ...defaultSettings(), ...(obj.settings ?? {}) },
      // Older backups have no body weights: leave the phone's entries alone.
      bodyWeights: Array.isArray(obj.bodyWeights) ? cleanBodyWeights(obj.bodyWeights) : undefined,
    },
  };
}

export function activeWorkout(workouts: Workout[]): Workout | null {
  const open = workouts.filter((w) => w.finishedAt == null).sort((a, b) => b.startedAt - a.startedAt);
  return open[0] ?? null;
}
