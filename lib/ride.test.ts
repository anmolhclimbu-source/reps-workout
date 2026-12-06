import { describe, expect, it } from "vitest";
import { localDateIso, localNoon } from "./body-weight";
import { parseBackup } from "./logic";
import {
  buildRideWorkout,
  compactTrack,
  cyclingMet,
  estimateRideKcal,
  formatMovingTime,
  lastRide,
  parseMovingTime,
  parseStravaLink,
  ridesToRows,
  rideStartFor,
  stravaGpxUrl,
  summariseGpx,
  validateRide,
} from "./ride";
import { formatWorkoutShare } from "./share";

const NOW = new Date(2026, 11, 8, 8, 0, 0).getTime();

function gpx(points: { lat: number; lng: number; ele?: number; t?: number }[]): string {
  const body = points
    .map(
      (p) =>
        `<trkpt lat="${p.lat}" lon="${p.lng}">${p.ele != null ? `<ele>${p.ele}</ele>` : ""}${
          p.t != null ? `<time>${new Date(p.t).toISOString()}</time>` : ""
        }</trkpt>`,
    )
    .join("\n");
  return `<?xml version="1.0"?><gpx version="1.1" creator="StravaGPX"><trk><name>Morning Ride</name><trkseg>${body}</trkseg></trk></gpx>`;
}

describe("Strava links", () => {
  it("reads the activity id from full links and pasted share text", () => {
    expect(parseStravaLink("https://www.strava.com/activities/12345678901")).toEqual({
      url: "https://www.strava.com/activities/12345678901",
      id: "12345678901",
    });
    expect(parseStravaLink("Check out my ride on Strava: strava.com/activities/987654321/overview?share=1")).toMatchObject({ id: "987654321" });
    expect(parseStravaLink("12345678")).toMatchObject({ id: "12345678" });
    expect(stravaGpxUrl("42")).toBe("https://www.strava.com/activities/42/export_gpx");
  });
  it("keeps a strava.app.link short link without an id", () => {
    expect(parseStravaLink("Morning Ride https://strava.app.link/AbC123xyz")).toEqual({ url: "https://strava.app.link/AbC123xyz", id: null });
  });
  it("ignores blank and rejects other links", () => {
    expect(parseStravaLink("  ")).toBeNull();
    expect(parseStravaLink("https://example.com/activities/1")).toHaveProperty("error");
  });
});

describe("moving time", () => {
  it("understands minutes, mm:ss, h:mm:ss, and Strava style", () => {
    expect(parseMovingTime("32")).toBe(1920);
    expect(parseMovingTime("32:15")).toBe(1935);
    expect(parseMovingTime("1:02:15")).toBe(3735);
    expect(parseMovingTime("32m 15s")).toBe(1935);
    expect(parseMovingTime("1h 2m")).toBe(3720);
    expect(parseMovingTime("abc")).toBeNull();
    expect(parseMovingTime("0")).toBeNull();
    expect(formatMovingTime(1935)).toBe("32:15");
    expect(formatMovingTime(3735)).toBe("1:02:15");
  });
});

describe("kcal estimate", () => {
  it("uses the MET band for the average speed", () => {
    expect(cyclingMet(14)).toBe(4);
    expect(cyclingMet(17)).toBe(6.8);
    expect(cyclingMet(20)).toBe(8);
    expect(cyclingMet(24)).toBe(10);
    expect(cyclingMet(28)).toBe(12);
    expect(cyclingMet(35)).toBe(15.8);
  });
  it("is MET × kg × hours, with a 75 kg fallback", () => {
    // 9 km in 30 min = 18 km/h → MET 6.8. 6.8 × 79.9 × 0.5 = 271.66
    expect(estimateRideKcal(9, 1800, 79.9)).toBe(272);
    expect(estimateRideKcal(9, 1800, null)).toBe(255);
    expect(estimateRideKcal(9, 0, 80)).toBe(0);
  });
});

describe("ride workouts", () => {
  const input = { date: "2026-12-08", direction: "in" as const, distanceKm: 8.4, movingS: 1935, bodyKg: 79.9 };

  it("builds a Ride entry that ends now when it is today", () => {
    const w = buildRideWorkout({ ...input, strava: parseStravaLink("strava.com/activities/555555") as never }, "r1", NOW);
    expect(w.name).toBe("Ride · Commute in");
    expect(w.finishedAt).toBe(NOW);
    expect(w.startedAt).toBe(NOW - 1935_000);
    expect(w.exercises).toEqual([]);
    expect(w.ride).toMatchObject({ distanceKm: 8.4, movingS: 1935, stravaId: "555555", kcal: estimateRideKcal(8.4, 1935, 79.9) });
  });

  it("uses local noon for another day, and keeps the start when editing the same day", () => {
    expect(rideStartFor("2026-12-07", 1800, NOW)).toBe(localNoon("2026-12-07"));
    expect(rideStartFor("2026-12-07", 1800, NOW, localNoon("2026-12-07") - 3_600_000)).toBe(localNoon("2026-12-07") - 3_600_000);
  });

  it("validates the form", () => {
    expect(validateRide(input)).toBeNull();
    expect(validateRide({ ...input, distanceKm: 0 })).toMatch(/distance/);
    expect(validateRide({ ...input, movingS: 0 })).toMatch(/moving time/);
    expect(validateRide({ ...input, date: "" })).toMatch(/date/);
  });

  it("finds the last ride per direction for Repeat last ride", () => {
    const day = (ts: number) => localDateIso(ts);
    const a = buildRideWorkout({ ...input, date: day(NOW - 2 * 86_400_000) }, "a", NOW);
    const b = buildRideWorkout({ ...input, date: day(NOW - 86_400_000), direction: "out", distanceKm: 8.6 }, "b", NOW);
    const c = buildRideWorkout(input, "c", NOW);
    expect(lastRide([a, b, c])?.id).toBe("c");
    expect(lastRide([a, b, c], "out")?.id).toBe("b");
    expect(lastRide([], "in")).toBeNull();
  });

  it("shares, backs up, and writes a Rides sheet row", () => {
    const w = buildRideWorkout(
      { ...input, strava: { url: "https://www.strava.com/activities/1", id: "1" }, elevationM: 41, track: [[51.5, -0.3], [51.55, -0.28]] },
      "r",
      NOW,
    );
    const text = formatWorkoutShare(w, () => "");
    expect(text).toContain("Ride · Commute in");
    expect(text).toContain("8.4 km · 32:15 moving · 15.6 km/h");
    expect(text).toContain("Strava: https://www.strava.com/activities/1");

    const backup = parseBackup(JSON.stringify({ version: 1, exportedAt: "x", exercises: [], templates: [], workouts: [w], settings: {} }));
    expect(backup.ok && backup.data.workouts[0]!.ride).toEqual(w.ride);
    expect(backup.ok && backup.data.workouts[0]!.durationMin).toBe(32);

    const [row] = ridesToRows([w, { ...w, id: "gym", ride: undefined }]);
    expect(row).toMatchObject({
      id: "r",
      direction: "Commute in",
      distance_km: 8.4,
      moving_time: "32:15",
      avg_kmh: 15.6,
      elevation_m: 41,
      strava_id: "1",
      has_map: "TRUE",
    });
    expect(ridesToRows([w])).toHaveLength(1);
  });
});

describe("GPX import", () => {
  it("fills distance, moving time (stops excluded) and climbing, and stores a compact track", () => {
    const start = Date.UTC(2026, 11, 8, 7, 0, 0);
    const pts: { lat: number; lng: number; ele: number; t: number }[] = [];
    // ~1.11 km due north in 100 steps of ~11 m every 2 s (≈ 20 km/h), climbing 10 m.
    for (let i = 0; i <= 100; i += 1) pts.push({ lat: 51.5 + i * 0.0001, lng: -0.3, ele: 30 + i * 0.1, t: start + i * 2000 });
    // A 60 s stop at lights (same place).
    pts.push({ lat: 51.51, lng: -0.3, ele: 40, t: start + 260_000 });
    const summary = summariseGpx(gpx(pts));
    if ("error" in summary) throw new Error(summary.error);
    expect(summary.points).toBe(102);
    expect(summary.distanceKm).toBeCloseTo(1.11, 2);
    expect(summary.movingS).toBe(200);
    expect(summary.elevationM).toBe(10);
    // A straight line simplifies to its two ends.
    expect(summary.track).toEqual([
      [51.5, -0.3],
      [51.51, -0.3],
    ]);
  });

  it("keeps corners and caps the stored track", () => {
    // A 3000-point staircase with 10 corners and tiny GPS jitter.
    const stairs: { lat: number; lng: number }[] = [];
    let lat = 51.5;
    let lng = -0.3;
    for (let i = 0; i < 3000; i += 1) {
      if (Math.floor(i / 300) % 2 === 0) lat += 0.00003;
      else lng += 0.00005;
      stairs.push({ lat: lat + ((i * 7919) % 3) * 0.000005, lng });
    }
    const track = compactTrack(stairs);
    expect(track.length).toBeLessThanOrEqual(400);
    expect(track.length).toBeGreaterThanOrEqual(11);
    expect(track.length).toBeLessThan(100);
    expect(compactTrack([{ lat: 51, lng: 0 }, { lat: 51.001, lng: 0.001 }, { lat: 51.002, lng: 0 }])).toHaveLength(3);
  });

  it("handles files without times or elevation, and junk", () => {
    const summary = summariseGpx(gpx([{ lat: 51.5, lng: -0.3 }, { lat: 51.6, lng: -0.3 }]));
    expect(summary).toMatchObject({ movingS: null, elevationM: null });
    expect(summariseGpx("<gpx></gpx>")).toHaveProperty("error");
  });
});
