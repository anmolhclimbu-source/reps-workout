import { isAppsScriptUrl } from "./logic";
import { ridesToRows } from "./ride";
import { applyRemoteExercises, applyRemoteTemplates, bodyWeightsToRows, exercisesToRows, retainArchivedTemplates, templatesToRows, workoutToRows } from "./sheet";
import type { BodyWeightEntry, Exercise, ExerciseRow, OutboxItem, Settings, Template, TemplateRow, Workout } from "./types";

export interface PullBody {
  ok?: boolean;
  error?: string;
  templates?: TemplateRow[];
  exercises?: ExerciseRow[];
  exists?: boolean;
  version?: number;
}

export interface SheetIo {
  get(params: Record<string, string>): Promise<PullBody>;
  post(body: Record<string, unknown>): Promise<{ opaque?: boolean }>;
}

export interface SyncState {
  settings: Settings;
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  outbox: OutboxItem[];
  bodyWeights?: BodyWeightEntry[];
}

export interface SyncResult {
  exercises: Exercise[];
  templates: Template[];
  clearOutboxIds: string[];
  settingsPatch: Partial<Settings>;
  message: string;
}

function friendly(error: unknown): Error {
  if (error instanceof Error) {
    if (error.name === "AbortError") return new Error("The sheet took too long to answer. Try again on a stronger connection.");
    if (/failed to fetch|networkerror|load failed/i.test(error.message)) {
      return new Error("Could not reach the sheet. You may be offline. Workouts already on this phone are safe.");
    }
    return error;
  }
  return new Error("The sheet sync failed.");
}

async function readJson(response: Response): Promise<PullBody> {
  const text = await response.text();
  try {
    return JSON.parse(text) as PullBody;
  } catch {
    throw new Error(text.slice(0, 180) || `The sheet returned status ${response.status} with no JSON.`);
  }
}

export function createSheetIo(url: string): SheetIo {
  const endpoint = url.trim();
  return {
    async get(params) {
      const target = new URL(endpoint);
      for (const [key, value] of Object.entries(params)) {
        if (value) target.searchParams.set(key, value);
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20_000);
      try {
        const response = await fetch(target.toString(), {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await readJson(response);
        if (!response.ok || data.ok === false) throw new Error(data.error || `Sheet responded ${response.status}.`);
        return data;
      } catch (error) {
        throw friendly(error);
      } finally {
        clearTimeout(timer);
      }
    },
    async post(body) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20_000);
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        const data = await readJson(response);
        if (!response.ok || data.ok === false) throw new Error(data.error || `Sheet responded ${response.status}.`);
        return {};
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") throw friendly(error);
        if (error instanceof Error && error.message && !/failed to fetch|networkerror|load failed/i.test(error.message)) {
          throw error;
        }
        try {
          await fetch(endpoint, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(body),
          });
          return { opaque: true };
        } catch (fallback) {
          throw friendly(fallback);
        }
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export async function runSync(state: SyncState, io: SheetIo, now: number): Promise<SyncResult> {
  const { settings, exercises, templates, workouts, outbox } = state;
  if (!settings.sheetUrl.trim()) throw new Error("Add the Apps Script web app URL first.");
  if (!isAppsScriptUrl(settings.sheetUrl)) {
    throw new Error("That URL is not an Apps Script web app. It should look like https://script.google.com/macros/s/…/exec");
  }
  const secret = settings.syncSecret.trim();
  const nameOf = (id: string) => exercises.find((e) => e.id === id)?.name || "Unknown exercise";
  const cleared: string[] = [];

  for (const item of outbox.filter((entry) => entry.kind === "workout")) {
    const workout = workouts.find((w) => w.id === item.workoutId);
    if (!workout || workout.finishedAt == null) {
      cleared.push(item.id);
      continue;
    }
    const rows = workoutToRows(workout, nameOf);
    if (rows.length) {
      const result = await io.post({ action: "pushWorkout", secret, rows });
      if (result.opaque) {
        const check = await io.get({ action: "hasWorkout", id: workout.id, secret });
        if (!check.exists) {
          throw new Error("The sheet did not confirm the workout. Redeploy the web app with access set to Anyone, then sync again.");
        }
      }
    }
    cleared.push(item.id);
  }

  let pushedTemplates = false;
  if (outbox.some((entry) => entry.kind === "templates")) {
    await io.post({ action: "pushTemplates", secret, rows: templatesToRows(templates, nameOf) });
    cleared.push("templates");
    pushedTemplates = true;
  }
  if (outbox.some((entry) => entry.kind === "exercises")) {
    await io.post({ action: "pushExercises", secret, rows: exercisesToRows(exercises) });
    cleared.push("exercises");
  }
  // Body weights: the phone is the source of truth, so the tab is rewritten whole.
  // Also sent on the very first sync so a new sheet starts with his log.
  const bodyWeights = state.bodyWeights ?? [];
  if (outbox.some((entry) => entry.kind === "bodyWeights") || (settings.lastSyncAt == null && bodyWeights.length > 0)) {
    await io.post({ action: "pushBodyWeights", secret, rows: bodyWeightsToRows(bodyWeights) });
    if (outbox.some((entry) => entry.kind === "bodyWeights")) cleared.push("bodyWeights");
  }

  // Rides: rewritten whole from the phone, like body weights.
  const hasRides = workouts.some((w) => w.ride);
  if (outbox.some((entry) => entry.kind === "rides") || (settings.lastSyncAt == null && hasRides)) {
    try {
      await io.post({ action: "pushRides", secret, rows: ridesToRows(workouts) });
    } catch (error) {
      if (error instanceof Error && /unknown action/i.test(error.message)) {
        throw new Error("The sheet script is older than this app. Paste the new Code.gs, run setup, and deploy a new version.");
      }
      throw error;
    }
    if (outbox.some((entry) => entry.kind === "rides")) cleared.push("rides");
  }

  const pull = await io.get({ action: "pull", secret });
  let nextExercises = applyRemoteExercises(exercises, pull.exercises ?? []);
  const applied = applyRemoteTemplates(templates, pull.templates ?? [], nextExercises, now);
  applied.templates = retainArchivedTemplates(templates, applied.templates);
  nextExercises = applied.exercises;

  if (applied.uploadTemplates && !pushedTemplates) {
    const nameOfNext = (id: string) => nextExercises.find((e) => e.id === id)?.name || "Unknown exercise";
    await io.post({ action: "pushTemplates", secret, rows: templatesToRows(applied.templates, nameOfNext) });
  }

  const before = exercises.filter((e) => e.custom).map((e) => e.id).sort().join("|");
  const after = nextExercises.filter((e) => e.custom).map((e) => e.id).sort().join("|");
  if (before !== after) {
    await io.post({ action: "pushExercises", secret, rows: exercisesToRows(nextExercises) });
  }

  return {
    exercises: nextExercises,
    templates: applied.templates,
    clearOutboxIds: cleared,
    settingsPatch: { lastSyncAt: now, lastSyncError: null },
    message: applied.uploadTemplates
      ? "The sheet had no templates, so this phone’s templates were uploaded."
      : "Synced with the sheet.",
  };
}
