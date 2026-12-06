"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatKg } from "@/lib/format";
import { setBadge } from "@/lib/logic";
import { BAR_KG, PLATES_KG, formatPlates, platesFor } from "@/lib/plates";
import type { WorkoutSet } from "@/lib/types";

/** Per-side plate breakdown for each set of a barbell exercise, plus a free entry. */
export function PlateDialog({
  open,
  onClose,
  name,
  sets,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  sets: WorkoutSet[];
}) {
  const [custom, setCustom] = useState("");
  const customKg = Number(custom.replace(",", "."));
  const seen = new Set<number>();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[85dvh] max-w-[min(100%-2rem,28rem)] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Plates · {name}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-faint">
          {BAR_KG} kg bar. Plates: {PLATES_KG.join(", ")} kg. Listed for one side; load the same on the other.
        </p>
        <ul className="grid gap-1.5">
          {sets.map((set, index) => {
            if (!(set.kg > 0)) return null;
            const repeat = seen.has(set.kg);
            seen.add(set.kg);
            const load = platesFor(set.kg);
            return (
              <li key={set.id} className="flex items-baseline gap-3 rounded-xl bg-deep px-3 py-2 text-sm">
                <span className="w-6 shrink-0 font-bold">{setBadge(sets, index)}</span>
                <span className="w-16 shrink-0 font-semibold">{formatKg(set.kg)} kg</span>
                <span className={repeat ? "text-faint" : "text-foreground"}>
                  {formatPlates(load)}
                  {load.shortKg > 0 ? <span className="block text-xs text-amber-400">Closest: {formatKg(load.loadedKg)} kg</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="grid gap-1">
          <label htmlFor="plate-custom" className="text-sm font-medium">
            Any weight
          </label>
          <Input
            id="plate-custom"
            inputMode="decimal"
            placeholder="e.g. 62.5"
            value={custom}
            onChange={(event) => {
              const raw = event.target.value.replace(",", ".");
              if (raw === "" || /^\d{0,3}(\.\d{0,2})?$/.test(raw)) setCustom(raw);
            }}
            className="h-11"
          />
          {customKg > 0 ? (
            <p className="text-sm">
              {formatPlates(platesFor(customKg))}
              {platesFor(customKg).shortKg > 0 ? ` (closest ${formatKg(platesFor(customKg).loadedKg)} kg)` : ""}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
