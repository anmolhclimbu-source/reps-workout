"use client";

import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  bodyWeightSummary,
  formatCurrentWeight,
  formatEntryDate,
  formatTargetDate,
  localDateIso,
  roundKg,
} from "@/lib/body-weight";
import { formatKg } from "@/lib/format";
import { useStore } from "@/lib/store";

export function BodyWeightCard() {
  const { bodyWeights, settings } = useStore();
  const [open, setOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const summary = useMemo(
    () => bodyWeightSummary(bodyWeights, settings.targetWeightKg, settings.targetWeightDate, now),
    [bodyWeights, settings.targetWeightDate, settings.targetWeightKg, now],
  );

  const empty = summary.currentKg == null;
  const toGo =
    summary.toGoKg == null
      ? null
      : summary.toGoKg <= 0
        ? "On target"
        : `${formatKg(summary.toGoKg)} kg to go`;
  const rate =
    summary.kgPerWeek != null && summary.toGoKg != null && summary.toGoKg > 0
      ? `about ${formatKg(summary.kgPerWeek)} kg/week`
      : null;
  const clothes = summary.inClothes ? (summary.mixedClothes ? "incl. in clothes" : "in clothes") : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-5 w-full rounded-2xl border border-border bg-card p-4 text-left"
        aria-label="Body weight. Tap to log or edit your target."
      >
        {empty ? (
          <>
            <div className="text-xs font-semibold tracking-wide text-faint">BODY WEIGHT</div>
            <div className="mt-1 text-lg font-bold">Tap to add</div>
            <p className="mt-1 text-sm text-faint">
              Target {formatKg(summary.targetKg)} kg by {formatTargetDate(summary.targetDate)}
            </p>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-semibold tracking-wide text-faint">CURRENT</div>
              <div className="mt-1 text-lg font-bold leading-tight">{formatCurrentWeight(summary)}</div>
              <p className="mt-1 text-sm text-faint">
                {summary.latest ? formatEntryDate(summary.latest.recordedAt) : ""}
                {clothes ? ` · ${clothes}` : ""}
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold tracking-wide text-faint">TARGET</div>
              <div className="mt-1 text-lg font-bold leading-tight">{formatKg(summary.targetKg)} kg</div>
              <p className="mt-1 text-sm text-faint">{formatTargetDate(summary.targetDate)}</p>
            </div>
            <p className="col-span-2 text-sm text-muted-foreground">
              {[toGo, rate].filter(Boolean).join(" · ")}
            </p>
          </div>
        )}
      </button>
      <BodyWeightDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function BodyWeightDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { bodyWeights, settings, logBodyWeight, updateTargetWeight } = useStore();
  const today = localDateIso();
  const todays = bodyWeights.find((entry) => localDateIso(entry.recordedAt) === today);
  const latest = bodyWeights.slice().sort((a, b) => b.recordedAt - a.recordedAt)[0];
  const [kgText, setKgText] = useState(() => formatKg(todays?.kg ?? latest?.kg ?? 0));
  const [inClothes, setInClothes] = useState(todays?.inClothes ?? true);
  const [targetText, setTargetText] = useState(() => formatKg(settings.targetWeightKg));
  const [targetDate, setTargetDate] = useState(settings.targetWeightDate);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the dialog opens
  }, [open]);

  function reset() {
    setKgText(formatKg(todays?.kg ?? latest?.kg ?? 0));
    setInClothes(todays?.inClothes ?? true);
    setTargetText(formatKg(settings.targetWeightKg));
    setTargetDate(settings.targetWeightDate);
    setError("");
  }

  async function save() {
    const kg = Number(kgText.replace(",", "."));
    const target = Number(targetText.replace(",", "."));
    if (!(kg > 0) || !Number.isFinite(kg)) {
      setError("Enter today's weight in kg.");
      return;
    }
    if (!(target > 0) || !Number.isFinite(target)) {
      setError("Enter a target weight in kg.");
      return;
    }
    await logBodyWeight(roundKg(kg), inClothes);
    await updateTargetWeight(roundKg(target), targetDate || settings.targetWeightDate);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        else onClose();
      }}
    >
      <DialogContent className="max-w-[min(100%-2rem,28rem)] rounded-2xl">
        <DialogHeader>
          <DialogTitle>Body weight</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label htmlFor="bw-today">Today&apos;s weight (kg)</Label>
            <Input
              id="bw-today"
              inputMode="decimal"
              value={kgText}
              onChange={(event) => {
                const raw = event.target.value.replace(",", ".");
                if (raw === "" || /^\d{0,3}(\.\d{0,1})?$/.test(raw)) setKgText(raw);
              }}
              className="mt-1 h-11"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={inClothes}
              onChange={(event) => setInClothes(event.target.checked)}
              className="size-4 accent-gym"
            />
            In clothes (work scale, clothes and shoes)
          </label>
          <div>
            <Label htmlFor="bw-target">Target weight (kg)</Label>
            <Input
              id="bw-target"
              inputMode="decimal"
              value={targetText}
              onChange={(event) => {
                const raw = event.target.value.replace(",", ".");
                if (raw === "" || /^\d{0,3}(\.\d{0,1})?$/.test(raw)) setTargetText(raw);
              }}
              className="mt-1 h-11"
            />
          </div>
          <div>
            <Label htmlFor="bw-date">Target date</Label>
            <Input id="bw-date" type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} className="mt-1 h-11" />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button className="h-12 font-bold" onClick={() => void save()}>
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
