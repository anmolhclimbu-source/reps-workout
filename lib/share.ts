import { formatDurationMs, formatKg, formatTime } from "./format";
import { setBadge } from "./logic";
import { avgSpeedKmh, formatKm, formatMovingTime } from "./ride";
import type { RideInfo, SetType } from "./types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface ShareSet {
  kg: number;
  reps: number;
  completed: boolean;
  setType?: SetType;
  toFailure?: boolean;
  rpe?: number;
  rir?: number;
}

export interface ShareExercise {
  exerciseId: string;
  notes?: string;
  sets: ShareSet[];
}

export interface ShareWorkout {
  name: string;
  startedAt: number;
  finishedAt: number | null;
  exercises: ShareExercise[];
  ride?: RideInfo;
}

/** Plain text for a logged ride. */
export function formatRideShare(workout: ShareWorkout & { ride: RideInfo }): string {
  const ride = workout.ride;
  const lines = [
    workout.name.trim() || "Ride",
    formatShareDay(workout.startedAt),
    `${formatKm(ride.distanceKm)} km · ${formatMovingTime(ride.movingS)} moving · ${formatKm(avgSpeedKmh(ride.distanceKm, ride.movingS), 1)} km/h`,
    `About ${ride.kcal} kcal${ride.elevationM != null ? ` · ${ride.elevationM} m climbing` : ""}`,
  ];
  if (ride.stravaUrl) lines.push(`Strava: ${ride.stravaUrl}`);
  return lines.join("\n");
}

function formatShareDay(ts: number): string {
  const d = new Date(ts);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function formatShareLoad(set: ShareSet): string {
  if (!(set.reps > 0)) return "—";
  const effort = formatEffort(set);
  if (!(set.kg > 0)) return `${set.reps} reps${effort}`;
  return `${formatKg(set.kg)} kg × ${set.reps}${effort}`;
}

/** " @ RPE 8", " · 2 RIR", or both. Empty when neither was logged. */
export function formatEffort(set: { rpe?: number; rir?: number }): string {
  const parts: string[] = [];
  if (typeof set.rpe === "number") parts.push(`@ RPE ${set.rpe}`);
  if (typeof set.rir === "number") parts.push(`${set.rir} RIR`);
  if (!parts.length) return "";
  return parts[0]!.startsWith("@") ? ` ${parts.join(" · ")}` : ` · ${parts.join(" · ")}`;
}

/**
 * Plain text for a chat. Normal sets are numbered. Warm-up, failure, and drop
 * sets are marked W, F, and D. Warm-ups are left out of the numbers.
 */
export function formatWorkoutShare(workout: ShareWorkout, nameOf: (exerciseId: string) => string): string {
  if (workout.ride) return formatRideShare({ ...workout, ride: workout.ride });
  const ended = workout.finishedAt ?? workout.startedAt;
  const lines = [
    workout.name.trim() || "Workout",
    formatShareDay(workout.startedAt),
    `${formatTime(workout.startedAt)}–${formatTime(ended)} · ${formatDurationMs(ended - workout.startedAt)}`,
  ];
  for (const exercise of workout.exercises) {
    lines.push("", nameOf(exercise.exerciseId).trim() || "Exercise");
    const notes = exercise.notes?.trim();
    if (notes) lines.push(notes);
    exercise.sets.forEach((set, index) => {
      const done = set.completed ? "" : " · not done";
      lines.push(`${setBadge(exercise.sets, index)}. ${formatShareLoad(set)}${done}`);
    });
  }
  return lines.join("\n");
}

export type ShareResult = "shared" | "copied" | "dismissed";

function isAbort(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && (error as { name: string }).name === "AbortError";
}

/** Opens the system share sheet. Copies the text when share is missing or fails. */
export async function shareOrCopy(
  text: string,
  api: {
    share?: (data: { text: string }) => Promise<void>;
    copy: (text: string) => Promise<void>;
  },
): Promise<ShareResult> {
  if (api.share) {
    try {
      await api.share({ text });
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "dismissed";
    }
  }
  await api.copy(text);
  return "copied";
}

export async function copyText(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Some installed iOS apps reject the async clipboard. The selection fallback covers that.
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "0";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.focus();
  area.select();
  document.execCommand("copy");
  area.remove();
}
