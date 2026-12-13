/** Session time budget and the work-night hard stop. Pure, so it is easy to test. */

export const SHORT_BUDGET_MIN = 30;
export const FULL_BUDGET_MIN = 75;
export const DEFAULT_BUDGET_MIN = 60;
export const SOFT_WARNING_SHARE = 0.8;
export const SHIFT_WARNINGS_MIN = [15, 5] as const;

const NAMED_BUDGETS: Record<string, number> = {
  "push full": 75,
  "pull full": 67,
  "legs full": 75,
  "push short": 40,
  "pull short": 40,
  "legs short": 40,
};

/** Named PPL plans use Coach's minutes. Other Short templates are 30, Full 75, and the rest 60. */
export function budgetForTemplate(name: string): number {
  const named = NAMED_BUDGETS[name.trim().toLowerCase()];
  if (named) return named;
  if (/\bshort\b/i.test(name)) return SHORT_BUDGET_MIN;
  if (/\bfull\b/i.test(name)) return FULL_BUDGET_MIN;
  return DEFAULT_BUDGET_MIN;
}

/** "21:30" on the day the session started, or the next day if that time has already gone. */
export function shiftEndFrom(startedAt: number, hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  const d = new Date(startedAt);
  d.setHours(h, m, 0, 0);
  let at = d.getTime();
  if (at <= startedAt) at += 86_400_000;
  return at;
}

export function hhmmOf(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export type BudgetLevel = "none" | "ok" | "soft" | "over";
export type ShiftLevel = "none" | "ok" | "soon" | "imminent" | "passed";

export interface TimeStatus {
  budget: BudgetLevel;
  /** Negative when over budget. Null without a budget. */
  remainingMs: number | null;
  shift: ShiftLevel;
  /** Negative once passed. Null when the shift end is off. */
  shiftRemainingMs: number | null;
  /** The banner to show, or null. */
  message: string | null;
  /** "warn" is amber, "alert" is red. */
  tone: "warn" | "alert" | null;
}

function minutesText(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60_000));
  return `${min} min`;
}

export function timeStatus(input: {
  now: number;
  startedAt: number;
  budgetMin?: number | null;
  shiftEndAt?: number | null;
}): TimeStatus {
  const { now, startedAt } = input;
  const budgetMs = input.budgetMin && input.budgetMin > 0 ? input.budgetMin * 60_000 : null;
  const elapsed = Math.max(0, now - startedAt);
  let budget: BudgetLevel = "none";
  let remainingMs: number | null = null;
  if (budgetMs != null) {
    remainingMs = budgetMs - elapsed;
    budget = elapsed >= budgetMs ? "over" : elapsed >= budgetMs * SOFT_WARNING_SHARE ? "soft" : "ok";
  }

  let shift: ShiftLevel = "none";
  let shiftRemainingMs: number | null = null;
  if (input.shiftEndAt != null) {
    shiftRemainingMs = input.shiftEndAt - now;
    const [soon, imminent] = SHIFT_WARNINGS_MIN;
    shift =
      shiftRemainingMs <= 0
        ? "passed"
        : shiftRemainingMs <= imminent * 60_000
          ? "imminent"
          : shiftRemainingMs <= soon * 60_000
            ? "soon"
            : "ok";
  }

  const stop = input.shiftEndAt != null ? hhmmOf(input.shiftEndAt) : "";
  // The hard stop matters more than the budget, so it wins the banner.
  if (shift === "passed") {
    return { budget, remainingMs, shift, shiftRemainingMs, tone: "alert", message: `Past your ${stop} stop. Finish now.` };
  }
  if (shift === "imminent") {
    return { budget, remainingMs, shift, shiftRemainingMs, tone: "alert", message: `${minutesText(shiftRemainingMs!)} to your ${stop} stop. Last set, then finish.` };
  }
  if (budget === "over") {
    return { budget, remainingMs, shift, shiftRemainingMs, tone: "alert", message: `Over your ${input.budgetMin} min plan by ${minutesText(-remainingMs!)}. Wrap up.` };
  }
  if (shift === "soon") {
    return { budget, remainingMs, shift, shiftRemainingMs, tone: "warn", message: `${minutesText(shiftRemainingMs!)} to your ${stop} stop.` };
  }
  if (budget === "soft") {
    return { budget, remainingMs, shift, shiftRemainingMs, tone: "warn", message: `${minutesText(remainingMs!)} left of your ${input.budgetMin} min plan.` };
  }
  return { budget, remainingMs, shift, shiftRemainingMs, tone: null, message: null };
}

/** Header text, e.g. "32 min left" or "6 min over". */
export function remainingLabel(status: TimeStatus): string | null {
  if (status.remainingMs == null) return null;
  if (status.remainingMs >= 0) return `${minutesText(status.remainingMs)} left`;
  return `${minutesText(-status.remainingMs)} over`;
}
