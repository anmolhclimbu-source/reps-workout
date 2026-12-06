import { describe, expect, it } from "vitest";
import { exportReminderDue, persistenceStatus, requestPersistence } from "./safety";

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

describe("export reminder", () => {
  it("is due with no export, quiet within 14 days, due again after", () => {
    expect(exportReminderDue({ lastExportAt: null, exportSnoozeUntil: null }, NOW)).toBe(true);
    expect(exportReminderDue({ lastExportAt: NOW - 13 * DAY, exportSnoozeUntil: null }, NOW)).toBe(false);
    expect(exportReminderDue({ lastExportAt: NOW - 14 * DAY, exportSnoozeUntil: null }, NOW)).toBe(true);
  });
  it("respects a snooze until it runs out", () => {
    expect(exportReminderDue({ lastExportAt: null, exportSnoozeUntil: NOW + DAY }, NOW)).toBe(false);
    expect(exportReminderDue({ lastExportAt: null, exportSnoozeUntil: NOW - 1 }, NOW)).toBe(true);
  });
});

describe("persistent storage", () => {
  it("asks once and reports the result", async () => {
    let asked = 0;
    const api = {
      persisted: async () => false,
      persist: async () => {
        asked += 1;
        return true;
      },
      estimate: async () => ({ usage: 2 * 1_048_576, quota: 500 * 1_048_576 }),
    };
    expect(await requestPersistence(api)).toBe("persisted");
    expect(asked).toBe(1);
    expect(await requestPersistence({ persisted: async () => true, persist: async () => false })).toBe("persisted");
    expect(await requestPersistence(null)).toBe("unsupported");
    expect(await persistenceStatus(api)).toEqual({ state: "not-persisted", usageMb: 2, quotaMb: 500 });
  });
});
