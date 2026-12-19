"use client";

import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  bodyWeightSummary,
  formatEntryDate,
  formatTargetDate,
  localDateIso,
  localNoon,
  roundKg,
} from "@/lib/body-weight";
import { formatKg } from "@/lib/format";
import { useStore } from "@/lib/store";

export function BodyWeightCard({ startOpen = false }: { startOpen?: boolean }) {
  const { bodyWeights, settings } = useStore();
  const startKg = bodyWeights.slice().sort((a, b) => a.recordedAt - b.recordedAt)[0]?.kg ?? null;
  const [open, setOpen] = useState(startOpen);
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
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 flex w-full items-center gap-3 rounded-[20px] bg-card px-[18px] py-4 text-left"
        aria-label="Body weight. Tap to log, edit entries, or change your target."
      >
        <div className="min-w-0 flex-1">
          <div className="meta-label">BODY WEIGHT</div>
          {empty ? (
            <>
              <div className="mt-1 text-[25px] font-bold leading-none">Tap to add</div>
              <p className="mt-1.5 text-[12px] leading-4 text-[#a6acb8]">
                Goal {formatKg(summary.targetKg)} kg · {formatTargetDate(summary.targetDate)}
              </p>
            </>
          ) : (
            <>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="tabular text-[25px] font-bold leading-none">{formatKg(summary.currentKg ?? 0)}</span>
                <span className="text-[14px] text-[#a6acb8]">kg</span>
              </div>
              {summary.useAverage ? <p className="mt-1 text-[11px] text-[#7c828e]">7-day average</p> : null}
              <p className="mt-1.5 text-[12px] leading-4 text-[#a6acb8]">
                Goal {formatKg(summary.targetKg)} kg · {formatTargetDate(summary.targetDate)}
              </p>
              <p className="mt-0.5 text-[12px] leading-4 text-[#a6acb8]">{toGo}</p>
            </>
          )}
        </div>
        <WeightRing
          progress={weightProgress(startKg, summary.currentKg, summary.targetKg)}
          label={summary.toGoKg == null ? "—" : summary.toGoKg <= 0 ? "0" : formatKg(summary.toGoKg)}
        />
      </button>
      <BodyWeightDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function weightProgress(startKg: number | null, currentKg: number | null, targetKg: number): number {
  if (startKg == null || currentKg == null) return 0;
  const span = startKg - targetKg;
  if (Math.abs(span) < 0.05) return currentKg === targetKg ? 1 : 0;
  return Math.max(0, Math.min(1, (startKg - currentKg) / span));
}

function WeightRing({ progress, label }: { progress: number; label: string }) {
  const size = 64;
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - progress);
  return (
    <div className="relative size-16 shrink-0" aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(58, 130, 214, 0.22)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#3a82d6"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[15px] font-semibold tabular text-white">{label}</span>
    </div>
  );
}

function BodyWeightDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { bodyWeights, settings, saveBodyWeight, deleteBodyWeight, updateTargetWeight } = useStore();
  const [dateText, setDateText] = useState(localDateIso());
  const [kgText, setKgText] = useState("");
  const [inClothes, setInClothes] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [targetText, setTargetText] = useState(() => formatKg(settings.targetWeightKg));
  const [targetDate, setTargetDate] = useState(settings.targetWeightDate);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [wasOpen, setWasOpen] = useState(false);

  const sorted = useMemo(() => bodyWeights.slice().sort((a, b) => b.recordedAt - a.recordedAt), [bodyWeights]);

  function startNew() {
    const today = localDateIso();
    const todays = bodyWeights.find((entry) => localDateIso(entry.recordedAt) === today);
    const latest = sorted[0];
    setDateText(today);
    setKgText(todays ? formatKg(todays.kg) : latest ? formatKg(latest.kg) : "");
    setInClothes(todays?.inClothes ?? latest?.inClothes ?? true);
    setEditingId(todays?.id ?? null);
    setConfirmDelete(null);
    setError("");
  }

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      startNew();
      setTargetText(formatKg(settings.targetWeightKg));
      setTargetDate(settings.targetWeightDate);
      setNote("");
    }
  }

  async function saveEntry() {
    setError("");
    const kg = Number(kgText.replace(",", "."));
    if (!(kg > 0) || !Number.isFinite(kg)) {
      setError("Enter the weight in kg.");
      return;
    }
    if (!dateText) {
      setError("Pick a date.");
      return;
    }
    try {
      await saveBodyWeight({ date: dateText, kg: roundKg(kg), inClothes, replacingId: editingId ?? undefined });
      setNote(`Saved ${formatKg(roundKg(kg))} kg for ${formatEntryDate(localNoon(dateText))}.`);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that entry.");
    }
  }

  async function saveTarget() {
    const target = Number(targetText.replace(",", "."));
    if (!(target > 0) || !Number.isFinite(target)) {
      setError("Enter a target weight in kg.");
      return;
    }
    await updateTargetWeight(roundKg(target), targetDate || settings.targetWeightDate);
    setNote("Target saved.");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[85dvh] max-w-[min(100%-2rem,28rem)] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>{editingId ? "Edit weight" : "Log weight"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="bw-date">Date</Label>
              <Input
                id="bw-date"
                type="date"
                value={dateText}
                max={localDateIso()}
                onChange={(event) => setDateText(event.target.value)}
                className="mt-1 h-11"
              />
            </div>
            <div>
              <Label htmlFor="bw-kg">Weight (kg)</Label>
              <Input
                id="bw-kg"
                inputMode="decimal"
                placeholder="79.9"
                value={kgText}
                onChange={(event) => {
                  const raw = event.target.value.replace(",", ".");
                  if (raw === "" || /^\d{0,3}(\.\d{0,1})?$/.test(raw)) setKgText(raw);
                }}
                className="mt-1 h-11"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Clothes">
            {[
              { value: true, label: "In clothes" },
              { value: false, label: "Stripped" },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                role="radio"
                aria-checked={inClothes === option.value}
                onClick={() => setInClothes(option.value)}
                className={
                  inClothes === option.value
                    ? "h-10 rounded-xl bg-gym text-sm font-semibold text-white"
                    : "h-10 rounded-xl bg-deep text-sm font-semibold text-muted-foreground"
                }
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button className="h-11 flex-1 font-bold" onClick={() => void saveEntry()}>
              {editingId ? "Save changes" : "Save entry"}
            </Button>
            {editingId ? (
              <Button variant="outline" className="h-11" onClick={() => startNew()}>
                New
              </Button>
            ) : null}
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {note ? <p className="text-sm text-gym">{note}</p> : null}

          <h3 className="mt-2 text-sm font-semibold tracking-wide text-faint">ENTRIES</h3>
          {sorted.length === 0 ? (
            <p className="text-sm text-faint">No entries yet.</p>
          ) : (
            <ul className="grid gap-1.5">
              {sorted.map((entry) => (
                <li key={entry.id} className="flex items-center gap-2 rounded-xl bg-deep px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{formatKg(entry.kg)} kg</span>
                    <span className="text-faint">
                      {" "}
                      · {formatEntryDate(entry.recordedAt)}
                      {entry.inClothes ? " · in clothes" : " · stripped"}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="px-1 font-semibold text-gym"
                    onClick={() => {
                      setEditingId(entry.id);
                      setDateText(localDateIso(entry.recordedAt));
                      setKgText(formatKg(entry.kg));
                      setInClothes(entry.inClothes);
                      setConfirmDelete(null);
                      setNote("");
                    }}
                  >
                    Edit
                  </button>
                  {confirmDelete === entry.id ? (
                    <button
                      type="button"
                      className="px-1 font-semibold text-destructive"
                      onClick={() => {
                        void deleteBodyWeight(entry.id);
                        if (editingId === entry.id) startNew();
                        setConfirmDelete(null);
                      }}
                    >
                      Confirm
                    </button>
                  ) : (
                    <button type="button" className="px-1 text-faint" onClick={() => setConfirmDelete(entry.id)}>
                      Delete
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <h3 className="mt-2 text-sm font-semibold tracking-wide text-faint">TARGET</h3>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="bw-target">Target (kg)</Label>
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
              <Label htmlFor="bw-target-date">By</Label>
              <Input
                id="bw-target-date"
                type="date"
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
                className="mt-1 h-11"
              />
            </div>
          </div>
          <Button variant="outline" className="h-11" onClick={() => void saveTarget()}>
            Save target
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
