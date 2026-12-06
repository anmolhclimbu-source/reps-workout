import { formatKg } from "./format";
import type { BodyWeightEntry } from "./types";

export type { BodyWeightEntry } from "./types";

export const DEFAULT_TARGET_WEIGHT_KG = 72;
export const DEFAULT_TARGET_DATE = "2027-02-11";

export interface BodyWeightSeed {
  id: string;
  kg: number;
  date: string;
  inClothes: boolean;
}

/**
 * Starting log from Coach. Applied only when he has no entries yet.
 * Both readings were on a work scale, in clothes and shoes.
 */
export const DEFAULT_BODY_WEIGHT_SEED: readonly BodyWeightSeed[] = [
  { id: "bw-2026-11-27", kg: 80.2, date: "2026-11-27", inClothes: true },
  { id: "bw-2026-12-06", kg: 79.9, date: "2026-12-06", inClothes: true },
];

export function localDateIso(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Local noon on a YYYY-MM-DD date, so the calendar day is stable in London. */
export function localNoon(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return Number.NaN;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0).getTime();
}

export function entryDateIso(entry: BodyWeightEntry): string {
  return localDateIso(entry.recordedAt);
}

export function roundKg(kg: number): number {
  return Math.round(kg * 10) / 10;
}

export function seedBodyWeightEntries(): BodyWeightEntry[] {
  return DEFAULT_BODY_WEIGHT_SEED.map((row) => ({
    id: row.id,
    kg: row.kg,
    recordedAt: localNoon(row.date),
    inClothes: row.inClothes,
  }));
}

/** Idempotent: seed Coach's starting log only when the list is empty. */
export function withSeededBodyWeights(entries: BodyWeightEntry[] | undefined | null): {
  entries: BodyWeightEntry[];
  changed: boolean;
} {
  if (entries && entries.length > 0) return { entries, changed: false };
  return { entries: seedBodyWeightEntries(), changed: true };
}

const WEEK_MS = 7 * 86_400_000;

export interface BodyWeightSummary {
  currentKg: number | null;
  latest: BodyWeightEntry | null;
  useAverage: boolean;
  inClothes: boolean;
  mixedClothes: boolean;
  toGoKg: number | null;
  kgPerWeek: number | null;
  weeksLeft: number;
  targetKg: number;
  targetDate: string;
}

export function weeksUntil(iso: string, now = Date.now()): number {
  const at = localNoon(iso);
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, (at - now) / WEEK_MS);
}

export function bodyWeightSummary(
  entries: readonly BodyWeightEntry[],
  targetKg: number,
  targetDate: string,
  now = Date.now(),
): BodyWeightSummary {
  const sorted = entries.slice().sort((a, b) => a.recordedAt - b.recordedAt);
  const latest = sorted.at(-1) ?? null;
  const week = sorted.filter((entry) => entry.recordedAt >= now - WEEK_MS && entry.recordedAt <= now + 86_400_000);
  const useAverage = week.length >= 2;
  const currentKg = useAverage
    ? roundKg(week.reduce((sum, entry) => sum + entry.kg, 0) / week.length)
    : (latest?.kg ?? null);
  const inClothes = useAverage ? week.some((entry) => entry.inClothes) : Boolean(latest?.inClothes);
  const mixedClothes = useAverage && week.some((entry) => entry.inClothes) && week.some((entry) => !entry.inClothes);
  const toGoKg = currentKg != null ? roundKg(currentKg - targetKg) : null;
  const weeksLeft = weeksUntil(targetDate, now);
  const kgPerWeek = toGoKg != null && toGoKg > 0 && weeksLeft > 0 ? roundKg(toGoKg / weeksLeft) : null;
  return { currentKg, latest, useAverage, inClothes, mixedClothes, toGoKg, kgPerWeek, weeksLeft, targetKg, targetDate };
}

export function upsertBodyWeight(
  entries: readonly BodyWeightEntry[],
  input: { kg: number; inClothes: boolean; recordedAt: number; id?: string },
): BodyWeightEntry[] {
  const kg = roundKg(input.kg);
  const day = localDateIso(input.recordedAt);
  const existing = entries.find((entry) => entryDateIso(entry) === day);
  const next: BodyWeightEntry = {
    id: existing?.id ?? input.id ?? `bw-${day}`,
    kg,
    recordedAt: input.recordedAt,
    inClothes: input.inClothes,
  };
  return [...entries.filter((entry) => entry.id !== next.id && entryDateIso(entry) !== day), next].sort(
    (a, b) => a.recordedAt - b.recordedAt,
  );
}

export function formatTargetDate(iso: string): string {
  const at = localNoon(iso);
  if (!Number.isFinite(at)) return iso;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(at));
}

export function formatEntryDate(ts: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(ts));
}

export function formatCurrentWeight(summary: BodyWeightSummary): string {
  if (summary.currentKg == null) return "Tap to add";
  const kg = `${formatKg(summary.currentKg)} kg`;
  return summary.useAverage ? `7-day avg ${kg}` : kg;
}
