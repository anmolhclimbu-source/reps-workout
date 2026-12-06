/** Data safety: persistent storage and the 14-day export reminder. */

export const EXPORT_EVERY_DAYS = 14;
export const EXPORT_SNOOZE_DAYS = 3;
const DAY = 86_400_000;

/** Due when he has never exported, or the last export is 14+ days old, and it is not snoozed. */
export function exportReminderDue(
  settings: { lastExportAt: number | null; exportSnoozeUntil: number | null },
  now: number,
): boolean {
  if (settings.exportSnoozeUntil != null && now < settings.exportSnoozeUntil) return false;
  if (settings.lastExportAt == null) return true;
  return now - settings.lastExportAt >= EXPORT_EVERY_DAYS * DAY;
}

export function daysSince(ts: number | null, now: number): number | null {
  if (ts == null) return null;
  return Math.floor((now - ts) / DAY);
}

export type PersistState = "persisted" | "not-persisted" | "unsupported";

interface StorageLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
}

function storage(): StorageLike | null {
  if (typeof navigator === "undefined") return null;
  return (navigator as Navigator & { storage?: StorageLike }).storage ?? null;
}

/** Ask the browser to keep this site's data. Safe to call more than once. */
export async function requestPersistence(api: StorageLike | null = storage()): Promise<PersistState> {
  if (!api?.persist) return "unsupported";
  try {
    if (api.persisted && (await api.persisted())) return "persisted";
    return (await api.persist()) ? "persisted" : "not-persisted";
  } catch {
    return "not-persisted";
  }
}

export async function persistenceStatus(
  api: StorageLike | null = storage(),
): Promise<{ state: PersistState; usageMb: number | null; quotaMb: number | null }> {
  if (!api?.persisted) return { state: "unsupported", usageMb: null, quotaMb: null };
  let state: PersistState = "not-persisted";
  try {
    state = (await api.persisted()) ? "persisted" : "not-persisted";
  } catch {
    state = "not-persisted";
  }
  let usageMb: number | null = null;
  let quotaMb: number | null = null;
  try {
    const estimate = await api.estimate?.();
    if (estimate?.usage != null) usageMb = Math.round((estimate.usage / 1_048_576) * 10) / 10;
    if (estimate?.quota != null) quotaMb = Math.round(estimate.quota / 1_048_576);
  } catch {
    /* estimate is optional */
  }
  return { state, usageMb, quotaMb };
}

/** Saves the JSON backup through a download link. */
export function downloadBackup(json: string, now = new Date()): void {
  const blob = new Blob([json], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  link.href = href;
  link.download = `reps-backup-${stamp}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
