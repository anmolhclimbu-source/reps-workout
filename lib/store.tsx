"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  deleteOutbox,
  deleteWorkout as deleteWorkoutRow,
  loadState,
  putOutbox,
  putSettings,
  putWorkout,
  replaceAll,
  replaceBodyWeights,
  replaceExercises,
  replaceTemplates,
} from "./db";
import {
  activeWorkout,
  buildEmptyWorkout,
  buildWorkoutFromTemplate,
  completedSetCount,
  defaultSettings,
  duplicateTemplate as copyTemplate,
  durationMinutes,
  exerciseNameTaken,
  isAppsScriptUrl,
  newId,
  normalizePositions,
  parseBackup,
  workoutAsTemplate,
  type StartOptions,
} from "./logic";
import { localNoon, upsertBodyWeight } from "./body-weight";
import { buildRideWorkout, latestBodyKg, validateRide, type RideInput } from "./ride";
import { requestPersistence } from "./safety";
import { buildSeed } from "./seed";
import { restoreCoachTemplates as restoreCoachPlan } from "./templates";
import { createSheetIo, runSync } from "./sync";
import type { BackupFile, BodyWeightEntry, Exercise, OutboxItem, Settings, Template, Workout } from "./types";

interface StoreSnapshot {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  settings: Settings;
  outbox: OutboxItem[];
  bodyWeights: BodyWeightEntry[];
}

interface StoreValue extends StoreSnapshot {
  ready: boolean;
  dbError: string | null;
  syncing: boolean;
  syncMessage: string | null;
  exerciseById: (id: string) => Exercise | undefined;
  saveWorkout: (workout: Workout) => Promise<void>;
  patchWorkout: (id: string, recipe: (workout: Workout) => Workout) => Promise<void>;
  startEmpty: (options?: StartOptions) => Promise<string>;
  startFromTemplate: (templateId: string, options?: StartOptions) => Promise<string>;
  finishWorkout: (id: string) => Promise<void>;
  discardWorkout: (id: string) => Promise<void>;
  deleteWorkout: (id: string) => Promise<void>;
  deleteAllWorkouts: () => Promise<void>;
  saveTemplate: (template: Template) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  /** Put Coach's four plans back. Custom templates, workouts, rides, and body weight stay. */
  restoreCoachTemplates: () => Promise<void>;
  duplicateTemplate: (id: string) => Promise<string>;
  saveTemplateFromWorkout: (workoutId: string) => Promise<string>;
  saveExercise: (exercise: Exercise) => Promise<void>;
  deleteExercise: (id: string) => Promise<string | null>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  exportBackup: () => string;
  importBackup: (raw: string) => Promise<void>;
  resetAll: () => Promise<void>;
  syncNow: () => Promise<void>;
  testConnection: (url: string, secret: string) => Promise<string>;
  bodyWeights: BodyWeightEntry[];
  logBodyWeight: (kg: number, inClothes: boolean, recordedAt?: number) => Promise<void>;
  saveBodyWeight: (input: { date: string; kg: number; inClothes: boolean; replacingId?: string }) => Promise<void>;
  deleteBodyWeight: (id: string) => Promise<void>;
  markExported: () => Promise<void>;
  snoozeExport: (days: number) => Promise<void>;
  updateTargetWeight: (kg: number, date?: string) => Promise<void>;
  /** Save a new ride, or replace the ride with `id`. Returns the workout id. */
  saveRide: (input: Omit<RideInput, "bodyKg">, id?: string) => Promise<string>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [bodyWeights, setBodyWeights] = useState<BodyWeightEntry[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const dataRef = useRef<StoreSnapshot>({ exercises, templates, workouts, settings, outbox, bodyWeights });
  useEffect(() => {
    dataRef.current = { exercises, templates, workouts, settings, outbox, bodyWeights };
  }, [exercises, templates, workouts, settings, outbox, bodyWeights]);
  const rev = useRef(0);
  const syncingRef = useRef(false);
  const writeChain = useRef(Promise.resolve());

  const apply = useCallback((next: StoreSnapshot) => {
    dataRef.current = next;
    setExercises(next.exercises);
    setTemplates(next.templates);
    setWorkouts(next.workouts);
    setSettings(next.settings);
    setOutbox(next.outbox);
    setBodyWeights(next.bodyWeights ?? []);
  }, []);

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return;
    if (!dataRef.current.settings.sheetUrl.trim()) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      for (let guard = 0; guard < 3; guard += 1) {
        const startRev = rev.current;
        const snapshot = dataRef.current;
        const result = await runSync(snapshot, createSheetIo(snapshot.settings.sheetUrl), Date.now());
        for (const id of result.clearOutboxIds) await deleteOutbox(id);
        const outboxNext = dataRef.current.outbox.filter((item) => !result.clearOutboxIds.includes(item.id));
        if (rev.current !== startRev) {
          const partial = { ...dataRef.current, outbox: outboxNext };
          dataRef.current = partial;
          setOutbox(outboxNext);
          continue;
        }
        const settingsNext = { ...dataRef.current.settings, ...result.settingsPatch };
        await replaceTemplates(result.templates);
        await replaceExercises(result.exercises);
        await putSettings(settingsNext);
        apply({
          ...dataRef.current,
          templates: result.templates,
          exercises: result.exercises,
          settings: settingsNext,
          outbox: outboxNext,
        });
        setSyncMessage(result.message);
        return;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sync failed.";
      const settingsNext = { ...dataRef.current.settings, lastSyncError: message };
      dataRef.current = { ...dataRef.current, settings: settingsNext };
      setSettings(settingsNext);
      await putSettings(settingsNext).catch(() => undefined);
      setSyncMessage(message);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [apply]);

  useEffect(() => {
    let cancel = false;
    loadState()
      .then((state) => {
        if (cancel) return;
        apply(state);
        setReady(true);
        if (!state.settings.persistAsked) {
          // First launch: ask the browser not to evict the log. Recorded so it is asked once.
          void requestPersistence().finally(() => {
            const next = { ...dataRef.current.settings, persistAsked: true };
            dataRef.current = { ...dataRef.current, settings: next };
            setSettings(next);
            void putSettings(next).catch(() => undefined);
          });
        }
        if (state.settings.sheetUrl && isAppsScriptUrl(state.settings.sheetUrl)) {
          void syncNow();
        }
      })
      .catch((error: unknown) => {
        if (cancel) return;
        setDbError(error instanceof Error ? error.message : "Could not open on-phone storage.");
        setReady(true);
      });
    return () => {
      cancel = true;
    };
  }, [apply, syncNow]);

  const enqueue = useCallback(async (item: OutboxItem) => {
    const next = [...dataRef.current.outbox.filter((entry) => entry.id !== item.id), item];
    dataRef.current = { ...dataRef.current, outbox: next };
    setOutbox(next);
    await putOutbox(item);
  }, []);

  const writeWorkout = useCallback((workout: Workout) => {
    const prev = dataRef.current.workouts;
    const next = prev.some((w) => w.id === workout.id)
      ? prev.map((w) => (w.id === workout.id ? workout : w))
      : [workout, ...prev];
    dataRef.current = { ...dataRef.current, workouts: next };
    setWorkouts(next);
    writeChain.current = writeChain.current.then(() => putWorkout(workout));
    return writeChain.current;
  }, []);

  const saveWorkout = useCallback(async (workout: Workout) => {
    await writeWorkout(workout);
  }, [writeWorkout]);

  const patchWorkout = useCallback(async (id: string, recipe: (workout: Workout) => Workout) => {
    const current = dataRef.current.workouts.find((w) => w.id === id);
    if (!current) return;
    await writeWorkout(recipe(current));
  }, [writeWorkout]);

  const writeBodyWeights = useCallback(
    async (next: BodyWeightEntry[]) => {
      dataRef.current = { ...dataRef.current, bodyWeights: next };
      setBodyWeights(next);
      await replaceBodyWeights(next);
      if (dataRef.current.settings.sheetUrl) {
        await enqueue({ id: "bodyWeights", kind: "bodyWeights", createdAt: Date.now() });
        await syncNow();
      }
    },
    [enqueue, syncNow],
  );

  const queueRides = useCallback(async () => {
    if (!dataRef.current.settings.sheetUrl) return;
    await enqueue({ id: "rides", kind: "rides", createdAt: Date.now() });
    await syncNow();
  }, [enqueue, syncNow]);

  const value = useMemo<StoreValue>(() => {
    return {
      ready,
      dbError,
      exercises,
      templates,
      workouts,
      settings,
      outbox,
      bodyWeights,
      syncing,
      syncMessage,
      exerciseById: (id) => exercises.find((e) => e.id === id),
      saveWorkout,
      patchWorkout,
      async startEmpty(options?: StartOptions) {
        if (activeWorkout(dataRef.current.workouts)) {
          throw new Error("Finish or discard the workout in progress first.");
        }
        const workout = buildEmptyWorkout(Date.now(), newId(), "Workout", options);
        await saveWorkout(workout);
        return workout.id;
      },
      async startFromTemplate(templateId: string, options?: StartOptions) {
        if (activeWorkout(dataRef.current.workouts)) {
          throw new Error("Finish or discard the workout in progress first.");
        }
        const template = dataRef.current.templates.find((t) => t.id === templateId);
        if (!template) throw new Error("That template is gone.");
        const workout = buildWorkoutFromTemplate(template, dataRef.current.workouts, Date.now(), newId(), dataRef.current.exercises, options);
        await saveWorkout(workout);
        return workout.id;
      },
      async finishWorkout(id: string) {
        const workout = dataRef.current.workouts.find((w) => w.id === id);
        if (!workout) throw new Error("Workout not found.");
        const finishedAt = Date.now();
        const finished: Workout = {
          ...workout,
          finishedAt,
          rest: null,
          durationMin: durationMinutes(workout.startedAt, finishedAt),
        };
        await saveWorkout(finished);
        if (dataRef.current.settings.sheetUrl && completedSetCount(finished) > 0) {
          await enqueue({ id: `workout:${id}`, kind: "workout", workoutId: id, createdAt: Date.now() });
          await syncNow();
        }
      },
      async discardWorkout(id: string) {
        const next = dataRef.current.workouts.filter((w) => w.id !== id);
        dataRef.current = { ...dataRef.current, workouts: next };
        setWorkouts(next);
        await deleteWorkoutRow(id);
      },
      async deleteWorkout(id: string) {
        const wasRide = dataRef.current.workouts.some((w) => w.id === id && w.ride);
        const next = dataRef.current.workouts.filter((w) => w.id !== id);
        const outboxNext = dataRef.current.outbox.filter((item) => item.workoutId !== id);
        dataRef.current = { ...dataRef.current, workouts: next, outbox: outboxNext };
        setWorkouts(next);
        setOutbox(outboxNext);
        await deleteWorkoutRow(id);
        await deleteOutbox(`workout:${id}`);
        if (wasRide) await queueRides();
      },
      async deleteAllWorkouts() {
        const keep = dataRef.current.workouts.filter((w) => w.finishedAt == null);
        const hadRides = dataRef.current.workouts.some((w) => w.ride);
        for (const workout of dataRef.current.workouts) {
          if (workout.finishedAt != null) {
            await deleteWorkoutRow(workout.id);
            await deleteOutbox(`workout:${workout.id}`);
          }
        }
        const outboxNext = dataRef.current.outbox.filter((item) => item.kind !== "workout");
        dataRef.current = { ...dataRef.current, workouts: keep, outbox: outboxNext };
        setWorkouts(keep);
        setOutbox(outboxNext);
        if (hadRides) await queueRides();
      },
      async saveTemplate(template: Template) {
        rev.current += 1;
        const exists = dataRef.current.templates.some((t) => t.id === template.id);
        const next = normalizePositions(
          exists
            ? dataRef.current.templates.map((t) => (t.id === template.id ? template : t))
            : [...dataRef.current.templates, template],
        );
        dataRef.current = { ...dataRef.current, templates: next };
        setTemplates(next);
        await replaceTemplates(next);
        await enqueue({ id: "templates", kind: "templates", createdAt: Date.now() });
        await syncNow();
      },
      async deleteTemplate(id: string) {
        rev.current += 1;
        const next = normalizePositions(dataRef.current.templates.filter((t) => t.id !== id));
        dataRef.current = { ...dataRef.current, templates: next };
        setTemplates(next);
        await replaceTemplates(next);
        await enqueue({ id: "templates", kind: "templates", createdAt: Date.now() });
        await syncNow();
      },
      async restoreCoachTemplates() {
        const now = Date.now();
        const current = dataRef.current;
        const restored = restoreCoachPlan(current.exercises, current.templates, now);
        if (!restored.changed) return;
        rev.current += 1;
        const exercisesChanged =
          restored.exercises.length !== current.exercises.length ||
          restored.exercises.some((exercise, index) => exercise.id !== current.exercises[index]?.id);
        dataRef.current = { ...current, exercises: restored.exercises, templates: restored.templates };
        setExercises(restored.exercises);
        setTemplates(restored.templates);
        if (exercisesChanged) await replaceExercises(restored.exercises);
        await replaceTemplates(restored.templates);
        await enqueue({ id: "templates", kind: "templates", createdAt: now });
        await syncNow();
      },
      async duplicateTemplate(id: string) {
        const template = dataRef.current.templates.find((t) => t.id === id);
        if (!template) throw new Error("That template is gone.");
        const copy = copyTemplate(
          template,
          Date.now(),
          dataRef.current.templates.map((t) => t.name),
        );
        rev.current += 1;
        const next = normalizePositions([...dataRef.current.templates, copy]);
        dataRef.current = { ...dataRef.current, templates: next };
        setTemplates(next);
        await replaceTemplates(next);
        await enqueue({ id: "templates", kind: "templates", createdAt: Date.now() });
        await syncNow();
        return copy.id;
      },
      async saveTemplateFromWorkout(workoutId: string) {
        const workout = dataRef.current.workouts.find((w) => w.id === workoutId);
        if (!workout) throw new Error("Workout not found.");
        const template = workoutAsTemplate(
          workout,
          Date.now(),
          dataRef.current.templates.map((t) => t.name),
        );
        rev.current += 1;
        const next = normalizePositions([...dataRef.current.templates, template]);
        dataRef.current = { ...dataRef.current, templates: next };
        setTemplates(next);
        await replaceTemplates(next);
        await enqueue({ id: "templates", kind: "templates", createdAt: Date.now() });
        await syncNow();
        return template.id;
      },
      async saveExercise(exercise: Exercise) {
        const name = exercise.name.trim();
        if (!name) throw new Error("Name the exercise.");
        if (exerciseNameTaken(dataRef.current.exercises, name, exercise.id)) {
          throw new Error("An exercise with that name is already in the library.");
        }
        const stored = { ...exercise, name };
        const exists = dataRef.current.exercises.some((e) => e.id === stored.id);
        const next = exists
          ? dataRef.current.exercises.map((e) => (e.id === stored.id ? stored : e))
          : [...dataRef.current.exercises, stored];
        dataRef.current = { ...dataRef.current, exercises: next };
        setExercises(next);
        await replaceExercises(next);
        if (stored.custom) {
          rev.current += 1;
          await enqueue({ id: "exercises", kind: "exercises", createdAt: Date.now() });
          await syncNow();
        }
      },
      async deleteExercise(id: string) {
        const exercise = dataRef.current.exercises.find((e) => e.id === id);
        if (!exercise) return "Exercise not found.";
        if (!exercise.custom) return "Built-in exercises stay in the library.";
        const used =
          dataRef.current.templates.some((t) => t.exercises.some((ex) => ex.exerciseId === id)) ||
          dataRef.current.workouts.some((w) => w.exercises.some((ex) => ex.exerciseId === id));
        if (used) return "That exercise is in a template or a workout, so it stays.";
        rev.current += 1;
        const next = dataRef.current.exercises.filter((e) => e.id !== id);
        dataRef.current = { ...dataRef.current, exercises: next };
        setExercises(next);
        await replaceExercises(next);
        await enqueue({ id: "exercises", kind: "exercises", createdAt: Date.now() });
        await syncNow();
        return null;
      },
      async updateSettings(patch: Partial<Settings>) {
        const next = { ...dataRef.current.settings, ...patch };
        dataRef.current = { ...dataRef.current, settings: next };
        setSettings(next);
        await putSettings(next);
      },
      async logBodyWeight(kg: number, inClothes: boolean, recordedAt = Date.now()) {
        const next = upsertBodyWeight(dataRef.current.bodyWeights, { kg, inClothes, recordedAt });
        await writeBodyWeights(next);
      },
      async saveBodyWeight(input) {
        const recordedAt = localNoon(input.date);
        if (!Number.isFinite(recordedAt)) throw new Error("Pick a date.");
        if (!(input.kg > 0) || input.kg > 400) throw new Error("Enter a weight in kg.");
        const base = input.replacingId
          ? dataRef.current.bodyWeights.filter((entry) => entry.id !== input.replacingId)
          : dataRef.current.bodyWeights;
        await writeBodyWeights(upsertBodyWeight(base, { kg: input.kg, inClothes: input.inClothes, recordedAt }));
      },
      async deleteBodyWeight(id: string) {
        await writeBodyWeights(dataRef.current.bodyWeights.filter((entry) => entry.id !== id));
      },
      async markExported() {
        const next = { ...dataRef.current.settings, lastExportAt: Date.now(), exportSnoozeUntil: null };
        dataRef.current = { ...dataRef.current, settings: next };
        setSettings(next);
        await putSettings(next);
      },
      async snoozeExport(days: number) {
        const next = { ...dataRef.current.settings, exportSnoozeUntil: Date.now() + days * 86_400_000 };
        dataRef.current = { ...dataRef.current, settings: next };
        setSettings(next);
        await putSettings(next);
      },
      async updateTargetWeight(kg: number, date?: string) {
        const next = {
          ...dataRef.current.settings,
          targetWeightKg: kg,
          ...(date ? { targetWeightDate: date } : {}),
        };
        dataRef.current = { ...dataRef.current, settings: next };
        setSettings(next);
        await putSettings(next);
      },
      async saveRide(input, id) {
        const error = validateRide(input);
        if (error) throw new Error(error);
        const previous = id ? dataRef.current.workouts.find((w) => w.id === id && w.ride) : undefined;
        // Keep the weight used originally when editing, so old kcal do not drift.
        const bodyKg = previous?.ride?.bodyKg ?? latestBodyKg(dataRef.current.bodyWeights);
        const workout = buildRideWorkout({ ...input, bodyKg }, previous?.id ?? newId(), Date.now(), previous);
        await writeWorkout(workout);
        await queueRides();
        return workout.id;
      },
      exportBackup() {
        const snap = dataRef.current;
        const file: BackupFile = {
          version: 1,
          exportedAt: new Date().toISOString(),
          exercises: snap.exercises,
          templates: snap.templates,
          workouts: snap.workouts,
          settings: snap.settings,
          bodyWeights: snap.bodyWeights,
        };
        return JSON.stringify(file, null, 2);
      },
      async importBackup(raw: string) {
        const parsed = parseBackup(raw);
        if (!parsed.ok) throw new Error(parsed.error);
        await replaceAll(parsed.data);
        const state = await loadState();
        apply(state);
        setSyncMessage("Backup imported on this phone.");
      },
      async resetAll() {
        const seed = buildSeed();
        const kept = dataRef.current.settings;
        await replaceAll({
          version: 1,
          exportedAt: new Date().toISOString(),
          exercises: seed.exercises,
          templates: seed.templates,
          workouts: seed.workouts,
          settings: kept,
        });
        const state = await loadState();
        apply(state);
      },
      syncNow,
      async testConnection(url: string, secret: string) {
        if (!isAppsScriptUrl(url)) {
          throw new Error("Paste the web app URL that ends in /exec.");
        }
        const result = await createSheetIo(url).get({ action: "ping", secret: secret.trim() });
        return `Connected. Script version ${result.version ?? 1}.`;
      },
    };
  }, [apply, bodyWeights, writeBodyWeights, writeWorkout, queueRides, dbError, enqueue, exercises, outbox, patchWorkout, ready, saveWorkout, settings, syncMessage, syncNow, syncing, templates, workouts]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}
