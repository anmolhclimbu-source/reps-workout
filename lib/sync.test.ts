import { describe, expect, it } from "vitest";
import { buildSeed } from "./seed";
import { runSync, type PullBody, type SheetIo } from "./sync";
import { defaultSettings } from "./logic";
import type { TemplateRow } from "./types";

function io(handlers: {
  get?: (params: Record<string, string>) => PullBody;
  post?: (body: Record<string, unknown>) => void;
}): { sheet: SheetIo; posts: Record<string, unknown>[] } {
  const posts: Record<string, unknown>[] = [];
  return {
    posts,
    sheet: {
      async get(params) {
        return handlers.get?.(params) ?? { ok: true, templates: [], exercises: [] };
      },
      async post(body) {
        posts.push(body);
        handlers.post?.(body);
        return {};
      },
    },
  };
}

const seed = buildSeed();

describe("runSync", () => {
  it("uploads phone templates when the sheet tab is empty", async () => {
    const fake = io({});
    const result = await runSync(
      {
        settings: { ...defaultSettings(), sheetUrl: "https://script.google.com/macros/s/abc/exec" },
        exercises: seed.exercises,
        templates: seed.templates,
        workouts: [],
        outbox: [],
      },
      fake.sheet,
      100,
    );
    expect(result.templates.filter((t) => !t.archived).map((t) => t.name)).toEqual([
      "Push Full",
      "Pull Full",
      "Legs Full",
      "Push Short",
      "Pull Short",
      "Legs Short",
    ]);
    const upload = fake.posts.find((p) => p.action === "pushTemplates") as { rows: TemplateRow[] };
    expect(upload.rows[0]!.template_name).toBe("Push Full");
    expect(result.message).toMatch(/uploaded/i);
  });

  it("adopts a template the assistant added and pushes the finished workout once", async () => {
    const fake = io({
      get: () => ({
        ok: true,
        templates: [
          {
            template_name: "Arms",
            order: 1,
            exercise: "Bicep Curl (Barbell)",
            sets: 3,
            reps: 8,
            weight_kg: 30,
            rest_s: 75,
            notes: "",
          },
        ],
        exercises: [],
      }),
    });
    const workout = seed.workouts.find((w) => w.id === "wo-2026-11-26")!;
    const result = await runSync(
      {
        settings: { ...defaultSettings(), sheetUrl: "https://script.google.com/macros/s/abc/exec", syncSecret: "s3cret" },
        exercises: seed.exercises,
        templates: seed.templates,
        workouts: [workout],
        outbox: [{ id: "workout:wo-2026-11-26", kind: "workout", workoutId: workout.id, createdAt: 1 }],
      },
      fake.sheet,
      200,
    );
    expect(result.templates.filter((t) => !t.archived).map((t) => t.name)).toEqual(["Arms"]);
    expect(result.templates.filter((t) => t.archived)).toHaveLength(3);
    expect(result.clearOutboxIds).toEqual(["workout:wo-2026-11-26"]);
    const pushed = fake.posts.find((p) => p.action === "pushWorkout") as { secret: string; rows: { exercise: string }[] };
    expect(pushed.secret).toBe("s3cret");
    expect(pushed.rows.some((r) => r.exercise === "Lat Pulldown (Cable)")).toBe(true);
    expect(result.settingsPatch.lastSyncError).toBeNull();
  });

  it("refuses a URL that is not the web app", async () => {
    const fake = io({});
    await expect(
      runSync(
        {
          settings: { ...defaultSettings(), sheetUrl: "https://example.com" },
          exercises: [],
          templates: [],
          workouts: [],
          outbox: [],
        },
        fake.sheet,
        1,
      ),
    ).rejects.toThrow(/exec/);
    expect(fake.posts).toHaveLength(0);
  });

  it("pushes the BodyWeights tab when an entry changed, and on the first sync", async () => {
    const { seedBodyWeightEntries } = await import("./body-weight");
    const fake = io({ get: () => ({ ok: true, templates: [], exercises: [] }) });
    const result = await runSync(
      {
        settings: { ...defaultSettings(), sheetUrl: "https://script.google.com/macros/s/abc/exec", lastSyncAt: 1 },
        exercises: seed.exercises,
        templates: [],
        workouts: [],
        outbox: [{ id: "bodyWeights", kind: "bodyWeights", createdAt: 1 }],
        bodyWeights: seedBodyWeightEntries(),
      },
      fake.sheet,
      2,
    );
    const push = fake.posts.find((post) => post.action === "pushBodyWeights");
    expect(push?.rows).toHaveLength(2);
    expect(result.clearOutboxIds).toContain("bodyWeights");

    const first = io({ get: () => ({ ok: true, templates: [], exercises: [] }) });
    await runSync(
      {
        settings: { ...defaultSettings(), sheetUrl: "https://script.google.com/macros/s/abc/exec" },
        exercises: seed.exercises,
        templates: [],
        workouts: [],
        outbox: [],
        bodyWeights: seedBodyWeightEntries(),
      },
      first.sheet,
      2,
    );
    expect(first.posts.some((post) => post.action === "pushBodyWeights")).toBe(true);
  });

  it("rewrites the Rides tab when a ride changed, and explains an old script", async () => {
    const { buildRideWorkout } = await import("./ride");
    const ride = buildRideWorkout({ date: "2026-12-07", direction: "out", distanceKm: 8.6, movingS: 2000, bodyKg: 80 }, "r1", Date.now());
    const fake = io({});
    const result = await runSync(
      {
        settings: { ...defaultSettings(), sheetUrl: "https://script.google.com/macros/s/abc/exec", lastSyncAt: 1 },
        exercises: seed.exercises,
        templates: [],
        workouts: [ride],
        outbox: [{ id: "rides", kind: "rides", createdAt: 1 }],
      },
      fake.sheet,
      2,
    );
    const push = fake.posts.find((post) => post.action === "pushRides");
    expect((push?.rows as { id: string }[]).map((r) => r.id)).toEqual(["r1"]);
    expect(result.clearOutboxIds).toContain("rides");

    const old = io({
      post: (body) => {
        if (body.action === "pushRides") throw new Error("Unknown action: pushRides");
      },
    });
    await expect(
      runSync(
        {
          settings: { ...defaultSettings(), sheetUrl: "https://script.google.com/macros/s/abc/exec", lastSyncAt: 1 },
          exercises: seed.exercises,
          templates: [],
          workouts: [ride],
          outbox: [{ id: "rides", kind: "rides", createdAt: 1 }],
        },
        old.sheet,
        2,
      ),
    ).rejects.toThrow(/new Code.gs/);
  });
});
