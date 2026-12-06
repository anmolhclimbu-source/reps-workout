"use client";

import { Input } from "@/components/ui/input";
import { cn } from "cn";

/** Budget minutes and the optional work-night stop. Controlled; the parent owns the values. */
export function SessionTimeFields({
  budgetMin,
  onBudget,
  shiftOn,
  onShiftOn,
  shiftTime,
  onShiftTime,
}: {
  budgetMin: number;
  onBudget: (min: number) => void;
  shiftOn: boolean;
  onShiftOn: (on: boolean) => void;
  shiftTime: string;
  onShiftTime: (hhmm: string) => void;
}) {
  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="budget-min" className="text-[15px] font-medium">
          Time budget
        </label>
        <div className="flex items-center gap-2">
          <Input
            id="budget-min"
            inputMode="numeric"
            value={budgetMin ? String(budgetMin) : ""}
            onChange={(event) => {
              const raw = event.target.value.replace(/\D/g, "").slice(0, 3);
              onBudget(raw ? Number(raw) : 0);
            }}
            className="h-10 w-16 text-center"
            aria-label="Time budget in minutes"
          />
          <span className="text-sm text-faint">min</span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-medium">Shift night stop</span>
        <div className="flex items-center gap-2">
          {shiftOn ? (
            <Input
              type="time"
              value={shiftTime}
              onChange={(event) => onShiftTime(event.target.value)}
              className="h-10 w-28"
              aria-label="Stop time"
            />
          ) : null}
          <button
            type="button"
            role="switch"
            aria-checked={shiftOn}
            aria-label="Shift night stop"
            onClick={() => onShiftOn(!shiftOn)}
            className={cn("h-7 w-12 shrink-0 rounded-full p-0.5", shiftOn ? "bg-gym" : "bg-[#3a4656]")}
          >
            <span className={cn("block size-6 rounded-full bg-white transition-transform", shiftOn && "translate-x-5")} />
          </button>
        </div>
      </div>
      <p className="text-xs leading-5 text-faint">
        Warns at 80% of the budget and when you go over. The stop warns 15 and 5 minutes before, and once it has passed.
      </p>
    </div>
  );
}
