import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { DATA_VERSION } from "./coach";
import { defaultSettings } from "./logic";
import { migrateAppState } from "./migrate";
import { buildSeed } from "./seed";
import { seedBodyWeightEntries } from "./body-weight";
import type { BackupFile, BodyWeightEntry, Exercise, OutboxItem, Settings, Template, Workout } from "./types";

interface SettingsRecord extends Settings {
  id: "app";
}

interface RepsSchema extends DBSchema {
  exercises: { key: string; value: Exercise };
  templates: { key: string; value: Template };
  workouts: { key: string; value: Workout };
  settings: { key: string; value: SettingsRecord };
  outbox: { key: string; value: OutboxItem };
  bodyWeights: { key: string; value: BodyWeightEntry };
}

const DB_NAME = "reps";
const DB_VERSION = 3;

let dbPromise: Promise<IDBPDatabase<RepsSchema>> | null = null;
let nameOverride: string | null = null;

/** Tests use a fresh database name so they never share or delete the app database. */
export function useTestDatabase(name: string): void {
  nameOverride = name;
  dbPromise = null;
}

function database(): Promise<IDBPDatabase<RepsSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<RepsSchema>(nameOverride ?? DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore("exercises", { keyPath: "id" });
          db.createObjectStore("templates", { keyPath: "id" });
          db.createObjectStore("workouts", { keyPath: "id" });
          db.createObjectStore("settings", { keyPath: "id" });
          db.createObjectStore("outbox", { keyPath: "id" });
        }
        if (oldVersion < 2 && !db.objectStoreNames.contains("bodyWeights")) {
          db.createObjectStore("bodyWeights", { keyPath: "id" });
        }
        // v3 does not rebuild any store. Exercise order is the array on each
        // workout and template, so an upgrade must not rewrite those records.
        if (oldVersion < 3) {
          if (!db.objectStoreNames.contains("exercises")) db.createObjectStore("exercises", { keyPath: "id" });
          if (!db.objectStoreNames.contains("templates")) db.createObjectStore("templates", { keyPath: "id" });
          if (!db.objectStoreNames.contains("workouts")) db.createObjectStore("workouts", { keyPath: "id" });
          if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "id" });
          if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
          if (!db.objectStoreNames.contains("bodyWeights")) db.createObjectStore("bodyWeights", { keyPath: "id" });
        }
      },
    });
  }
  return dbPromise;
}

export async function resetDbForTests(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export interface AppState {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  settings: Settings;
  outbox: OutboxItem[];
  bodyWeights: BodyWeightEntry[];
}

function settingsFrom(row: SettingsRecord | undefined): Settings {
  return { ...defaultSettings(), ...(row ?? {}) };
}

export async function loadState(): Promise<AppState> {
  const db = await database();
  const exercises = await db.getAll("exercises");
  if (exercises.length === 0) {
    const seed = buildSeed();
    const tx = db.transaction(["exercises", "templates", "workouts", "settings", "bodyWeights"], "readwrite");
    for (const exercise of seed.exercises) await tx.objectStore("exercises").put(exercise);
    for (const template of seed.templates) await tx.objectStore("templates").put(template);
    for (const workout of seed.workouts) await tx.objectStore("workouts").put(workout);
    const settings = { ...defaultSettings(), dataVersion: DATA_VERSION, id: "app" as const };
    const bodyWeights = seedBodyWeightEntries();
    await tx.objectStore("settings").put(settings);
    for (const entry of bodyWeights) await tx.objectStore("bodyWeights").put(entry);
    await tx.done;
    return { ...seed, settings, outbox: [], bodyWeights };
  }
  const [templates, workouts, settingsRow, outbox, bodyWeights] = await Promise.all([
    db.getAll("templates"),
    db.getAll("workouts"),
    db.get("settings", "app"),
    db.getAll("outbox"),
    db.objectStoreNames.contains("bodyWeights") ? db.getAll("bodyWeights") : Promise.resolve([] as BodyWeightEntry[]),
  ]);
  const loaded: AppState = {
    exercises,
    templates,
    workouts,
    settings: settingsFrom(settingsRow),
    outbox,
    bodyWeights,
  };
  const migrated = migrateAppState(loaded, Date.now());
  if (!migrated.changed) return loaded;
  const tx = db.transaction(["exercises", "templates", "workouts", "settings", "outbox", "bodyWeights"], "readwrite");
  await tx.objectStore("exercises").clear();
  await tx.objectStore("templates").clear();
  for (const exercise of migrated.state.exercises) await tx.objectStore("exercises").put(exercise);
  for (const template of migrated.state.templates) await tx.objectStore("templates").put(template);
  for (const workout of migrated.state.workouts) await tx.objectStore("workouts").put(workout);
  await tx.objectStore("settings").put({ ...migrated.state.settings, id: "app" });
  for (const item of migrated.state.outbox) await tx.objectStore("outbox").put(item);
  if (migrated.state.bodyWeights) {
    await tx.objectStore("bodyWeights").clear();
    for (const entry of migrated.state.bodyWeights) await tx.objectStore("bodyWeights").put(entry);
  }
  await tx.done;
  return { ...migrated.state, bodyWeights: migrated.state.bodyWeights ?? bodyWeights };
}

export async function putWorkout(workout: Workout): Promise<void> {
  const db = await database();
  await db.put("workouts", workout);
}

export async function deleteWorkout(id: string): Promise<void> {
  const db = await database();
  await db.delete("workouts", id);
}

export async function replaceTemplates(templates: Template[]): Promise<void> {
  const db = await database();
  const tx = db.transaction("templates", "readwrite");
  await tx.store.clear();
  for (const template of templates) await tx.store.put(template);
  await tx.done;
}

export async function replaceExercises(exercises: Exercise[]): Promise<void> {
  const db = await database();
  const tx = db.transaction("exercises", "readwrite");
  await tx.store.clear();
  for (const exercise of exercises) await tx.store.put(exercise);
  await tx.done;
}

export async function putSettings(settings: Settings): Promise<void> {
  const db = await database();
  await db.put("settings", { ...settings, id: "app" });
}

export async function putOutbox(item: OutboxItem): Promise<void> {
  const db = await database();
  await db.put("outbox", item);
}

export async function deleteOutbox(id: string): Promise<void> {
  const db = await database();
  await db.delete("outbox", id);
}

export async function replaceBodyWeights(entries: BodyWeightEntry[]): Promise<void> {
  const db = await database();
  const tx = db.transaction("bodyWeights", "readwrite");
  await tx.store.clear();
  for (const entry of entries) await tx.store.put(entry);
  await tx.done;
}

export async function replaceAll(data: BackupFile): Promise<void> {
  const db = await database();
  const tx = db.transaction(
    data.bodyWeights
      ? (["exercises", "templates", "workouts", "settings", "outbox", "bodyWeights"] as const)
      : (["exercises", "templates", "workouts", "settings", "outbox"] as const),
    "readwrite",
  );
  await tx.objectStore("exercises").clear();
  await tx.objectStore("templates").clear();
  await tx.objectStore("workouts").clear();
  await tx.objectStore("settings").clear();
  await tx.objectStore("outbox").clear();
  for (const exercise of data.exercises) await tx.objectStore("exercises").put(exercise);
  for (const template of data.templates) await tx.objectStore("templates").put(template);
  for (const workout of data.workouts) await tx.objectStore("workouts").put(workout);
  await tx.objectStore("settings").put({ ...defaultSettings(), ...data.settings, id: "app" });
  if (data.bodyWeights) {
    await tx.objectStore("bodyWeights").clear();
    for (const entry of data.bodyWeights) await tx.objectStore("bodyWeights").put(entry);
  }
  await tx.done;
}
