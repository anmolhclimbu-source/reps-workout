import { localDateIso, localNoon } from "./body-weight";
import type { BodyWeightEntry, RideDirection, RideInfo, RideRow, Workout } from "./types";

/** Used for the kcal estimate when no body weight is logged yet. */
export const FALLBACK_BODY_KG = 75;

export const RIDE_NAMES: Record<RideDirection, string> = {
  in: "Ride · Commute in",
  out: "Ride · Commute out",
};

export function isRide(workout: Pick<Workout, "ride">): boolean {
  return workout.ride != null;
}

// ---------- Strava links ----------

export interface StravaLink {
  /** Canonical link to store. */
  url: string;
  /** Numeric activity id when it can be read from the link. */
  id: string | null;
}

/**
 * Accepts a pasted Strava share (text or URL):
 *   https://www.strava.com/activities/1234567890        → id
 *   strava.com/activities/1234567890/overview           → id
 *   https://strava.app.link/AbCdEf                      → short link, no id (needs Strava to resolve)
 *   1234567890                                          → id
 * Returns null for blank input, and an error string for anything else.
 */
export function parseStravaLink(raw: string): StravaLink | null | { error: string } {
  const text = raw.trim();
  if (!text) return null;
  if (/^\d{6,14}$/.test(text)) return { url: `https://www.strava.com/activities/${text}`, id: text };
  const found = /(https?:\/\/)?((?:www\.|m\.)?strava\.com\/activities\/\d+|strava\.app\.link\/[A-Za-z0-9_-]+)\S*/i.exec(text);
  if (!found) return { error: "That is not a Strava link. Paste the link from Strava’s Share button." };
  const body = found[2]!;
  const id = /activities\/(\d+)/i.exec(body)?.[1] ?? null;
  if (id) return { url: `https://www.strava.com/activities/${id}`, id };
  return { url: `https://${body}`, id: null };
}

export function stravaGpxUrl(id: string): string {
  return `https://www.strava.com/activities/${id}/export_gpx`;
}

// ---------- Moving time ----------

/**
 * Seconds from what he types or copies from Strava:
 *   "32" (minutes), "32:15" (mm:ss), "1:02:15" (h:mm:ss), "32m 15s", "1h 2m".
 */
export function parseMovingTime(raw: string): number | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) {
    const min = Number(text);
    return min > 0 ? Math.round(min * 60) : null;
  }
  const colon = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(text);
  if (colon) {
    const parts = colon.slice(1).filter((part) => part !== undefined).map(Number);
    const secs = parts.length === 3 ? parts[0]! * 3600 + parts[1]! * 60 + parts[2]! : parts[0]! * 60 + parts[1]!;
    return secs > 0 ? secs : null;
  }
  const units = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s)?$/.exec(text.replace(/\s+/g, " "));
  if (units && (units[1] || units[2] || units[3])) {
    const secs = Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
    return secs > 0 ? secs : null;
  }
  return null;
}

export function formatMovingTime(secs: number): string {
  const total = Math.max(0, Math.round(secs));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatMovingShort(secs: number): string {
  const min = Math.round(secs / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h ${min % 60}m`;
}

// ---------- Calories ----------

export function avgSpeedKmh(distanceKm: number, movingS: number): number {
  if (!(distanceKm > 0) || !(movingS > 0)) return 0;
  return distanceKm / (movingS / 3600);
}

/**
 * Cycling MET by average moving speed, from the Compendium of Physical
 * Activities (Ainsworth et al., 2011):
 *   < 16 km/h        4.0   (leisure, to work, <10 mph)
 *   16 – 19.2 km/h   6.8   (10–11.9 mph; also "to/from work, self-selected pace")
 *   19.3 – 22.4      8.0   (12–13.9 mph, moderate)
 *   22.5 – 25.6     10.0   (14–15.9 mph, vigorous)
 *   25.7 – 30.5     12.0   (16–19 mph)
 *   ≥ 30.6          15.8   (>20 mph, racing)
 */
export function cyclingMet(kmh: number): number {
  if (kmh < 16) return 4.0;
  if (kmh < 19.3) return 6.8;
  if (kmh < 22.5) return 8.0;
  if (kmh < 25.7) return 10.0;
  if (kmh < 30.6) return 12.0;
  return 15.8;
}

/** kcal = MET × body kg × moving hours, rounded. Gross kcal (includes resting burn). */
export function estimateRideKcal(distanceKm: number, movingS: number, bodyKg: number | null): number {
  if (!(movingS > 0)) return 0;
  const kg = bodyKg && bodyKg > 0 ? bodyKg : FALLBACK_BODY_KG;
  return Math.round(cyclingMet(avgSpeedKmh(distanceKm, movingS)) * kg * (movingS / 3600));
}

export function latestBodyKg(entries: readonly BodyWeightEntry[]): number | null {
  const latest = entries.slice().sort((a, b) => b.recordedAt - a.recordedAt)[0];
  return latest ? latest.kg : null;
}

// ---------- Building the workout ----------

export interface RideInput {
  date: string;
  direction: RideDirection;
  distanceKm: number;
  movingS: number;
  bodyKg: number | null;
  strava?: StravaLink | null;
  elevationM?: number | null;
  track?: [number, number][] | null;
}

/**
 * When the ride happened. Today: it ends now. Another day: local noon, so the
 * calendar day is right. Editing keeps the old start when the day is unchanged.
 */
export function rideStartFor(date: string, movingS: number, now: number, previousStart?: number): number {
  if (previousStart != null && localDateIso(previousStart) === date) return previousStart;
  if (date === localDateIso(now)) return now - movingS * 1000;
  return localNoon(date);
}

export function validateRide(input: Pick<RideInput, "date" | "distanceKm" | "movingS">): string | null {
  if (!Number.isFinite(localNoon(input.date))) return "Pick a date.";
  if (!(input.distanceKm > 0) || input.distanceKm > 500) return "Enter the distance in km.";
  if (!(input.movingS > 0) || input.movingS > 24 * 3600) return "Enter the moving time, for example 32:15.";
  return null;
}

export function buildRideWorkout(input: RideInput, id: string, now: number, previous?: Workout): Workout {
  const startedAt = rideStartFor(input.date, input.movingS, now, previous?.startedAt);
  const ride: RideInfo = {
    direction: input.direction,
    distanceKm: Math.round(input.distanceKm * 100) / 100,
    movingS: Math.round(input.movingS),
    kcal: estimateRideKcal(input.distanceKm, input.movingS, input.bodyKg),
    bodyKg: input.bodyKg ?? null,
  };
  if (input.strava) {
    ride.stravaUrl = input.strava.url;
    if (input.strava.id) ride.stravaId = input.strava.id;
  }
  if (input.elevationM != null && Number.isFinite(input.elevationM)) ride.elevationM = Math.round(input.elevationM);
  if (input.track && input.track.length >= 2) ride.track = input.track;
  return {
    id,
    name: RIDE_NAMES[input.direction],
    templateId: null,
    startedAt,
    finishedAt: startedAt + ride.movingS * 1000,
    durationMin: Math.round(ride.movingS / 60),
    exercises: [],
    rest: null,
    ride,
  };
}

/** Most recent ride, optionally for one direction. Used by "Repeat last ride". */
export function lastRide(workouts: readonly Workout[], direction?: RideDirection): Workout | null {
  return (
    workouts
      .filter((w) => w.ride && (!direction || w.ride.direction === direction))
      .sort((a, b) => b.startedAt - a.startedAt)[0] ?? null
  );
}

export function rideSummary(ride: RideInfo): string {
  const parts = [`${formatKm(ride.distanceKm)} km`, formatMovingShort(ride.movingS), `${formatKm(avgSpeedKmh(ride.distanceKm, ride.movingS), 1)} km/h`, `${ride.kcal} kcal`];
  if (ride.elevationM != null) parts.push(`${ride.elevationM} m up`);
  return parts.join(" · ");
}

export function formatKm(n: number, digits = 2): string {
  const f = 10 ** digits;
  return String(Math.round(n * f) / f);
}

// ---------- Sheet ----------

export function ridesToRows(workouts: readonly Workout[]): RideRow[] {
  return workouts
    .filter((w) => w.ride)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((w) => {
      const ride = w.ride!;
      const d = new Date(w.startedAt);
      const date = `${localDateIso(w.startedAt)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      return {
        id: w.id,
        date,
        direction: ride.direction === "in" ? "Commute in" : "Commute out",
        distance_km: Math.round(ride.distanceKm * 100) / 100,
        moving_time: formatMovingTime(ride.movingS),
        moving_min: Math.round((ride.movingS / 60) * 10) / 10,
        avg_kmh: Math.round(avgSpeedKmh(ride.distanceKm, ride.movingS) * 10) / 10,
        kcal: ride.kcal,
        elevation_m: ride.elevationM ?? "",
        strava_id: ride.stravaId ?? "",
        strava_url: ride.stravaUrl ?? "",
        body_kg: ride.bodyKg ?? "",
        has_map: ride.track && ride.track.length >= 2 ? "TRUE" : "FALSE",
      };
    });
}

// ---------- GPX ----------

export interface GpxPoint {
  lat: number;
  lng: number;
  ele: number | null;
  time: number | null;
}

export interface GpxSummary {
  points: number;
  distanceKm: number;
  /** Null when the file has no timestamps. */
  movingS: number | null;
  elevationM: number | null;
  track: [number, number][];
}

/** Stopped below this speed (m/s), for moving time. About 2.9 km/h. */
const MOVING_MIN_SPEED = 0.8;
/** Ignore climbs smaller than this (GPS noise), metres. */
const ELEVATION_STEP = 2;
const MAX_TRACK_POINTS = 400;

function attr(attrs: string, name: string): number {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i").exec(attrs);
  return m ? Number(m[1]) : Number.NaN;
}

/** Regex reader so it runs anywhere (no DOMParser needed). Reads trkpt, then rtept. */
export function parseGpxPoints(xml: string): GpxPoint[] {
  const out: GpxPoint[] = [];
  const re = /<(trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi;
  for (const m of xml.matchAll(re)) {
    const lat = attr(m[2] ?? "", "lat");
    const lng = attr(m[2] ?? "", "lon");
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const inner = m[3] ?? "";
    const eleText = /<ele>\s*([^<]+?)\s*<\/ele>/i.exec(inner)?.[1];
    const timeText = /<time>\s*([^<]+?)\s*<\/time>/i.exec(inner)?.[1];
    const ele = eleText != null && Number.isFinite(Number(eleText)) ? Number(eleText) : null;
    const time = timeText ? Date.parse(timeText) : Number.NaN;
    out.push({ lat, lng, ele, time: Number.isFinite(time) ? time : null });
  }
  return out;
}

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Douglas–Peucker on a local flat projection, iterative. Tolerance in metres. */
export function simplifyTrack(points: readonly { lat: number; lng: number }[], toleranceM: number): { lat: number; lng: number }[] {
  if (points.length <= 2) return points.slice();
  const lat0 = (points[0]!.lat * Math.PI) / 180;
  const xy = points.map((p) => [p.lng * 111_320 * Math.cos(lat0), p.lat * 110_574] as const);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    const [ax, ay] = xy[first]!;
    const [bx, by] = xy[last]!;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let worst = -1;
    let at = -1;
    for (let i = first + 1; i < last; i += 1) {
      const [px, py] = xy[i]!;
      let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = ax + t * dx - px;
      const ey = ay + t * dy - py;
      const d = ex * ex + ey * ey;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at > 0 && worst > toleranceM * toleranceM) {
      keep[at] = 1;
      stack.push([first, at], [at, last]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

/** Simplified to at most 400 points, rounded to 5 decimals (about 1 m). */
export function compactTrack(points: readonly { lat: number; lng: number }[]): [number, number][] {
  let tolerance = 8;
  let simple = simplifyTrack(points, tolerance);
  while (simple.length > MAX_TRACK_POINTS && tolerance < 2000) {
    tolerance *= 1.5;
    simple = simplifyTrack(points, tolerance);
  }
  const r = (n: number) => Math.round(n * 1e5) / 1e5;
  return simple.map((p) => [r(p.lat), r(p.lng)]);
}

export function summariseGpx(xml: string): GpxSummary | { error: string } {
  const points = parseGpxPoints(xml);
  if (points.length < 2) return { error: "No track found in that file. Use the GPX from Strava’s Export GPX." };
  let distance = 0;
  let moving = 0;
  let timed = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const d = haversineM(a, b);
    distance += d;
    if (a.time != null && b.time != null) {
      const dt = (b.time - a.time) / 1000;
      if (dt > 0) {
        timed += 1;
        if (d / dt >= MOVING_MIN_SPEED) moving += dt;
      }
    }
  }
  let gain: number | null = null;
  const eles = points.map((p) => p.ele).filter((e): e is number => e != null);
  if (eles.length >= 2) {
    gain = 0;
    let ref = eles[0]!;
    for (const e of eles) {
      if (e < ref) ref = e;
      else if (e - ref >= ELEVATION_STEP) {
        gain += e - ref;
        ref = e;
      }
    }
    gain = Math.round(gain);
  }
  return {
    points: points.length,
    distanceKm: Math.round((distance / 1000) * 100) / 100,
    movingS: timed > 0 ? Math.round(moving) : null,
    elevationM: gain,
    track: compactTrack(points),
  };
}
