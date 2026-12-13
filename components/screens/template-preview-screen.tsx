"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SessionTimeFields } from "@/components/session-time-fields";
import { Button } from "@/components/ui/button";
import { formatCompactSet } from "@/lib/format";
import { previousFor } from "@/lib/history";
import { formatKg } from "@/lib/format";
import { activeWorkout, repsLabel } from "@/lib/logic";
import { overloadFor } from "@/lib/overload";
import { budgetForTemplate, shiftEndFrom } from "@/lib/session-time";
import { useStore } from "@/lib/store";

export function TemplatePreviewScreen() {
  const params = useSearchParams();
  const id = params.get("id");
  const router = useRouter();
  const { templates, exercises, workouts, settings, startFromTemplate, discardWorkout, updateSettings } = useStore();
  const template = templates.find((item) => item.id === id) ?? null;
  const active = activeWorkout(workouts);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [budget, setBudget] = useState<number | null>(null);
  const [shiftOn, setShiftOn] = useState<boolean | null>(null);
  const [shiftTime, setShiftTime] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, number | "ignored">>({});
  const [now] = useState(() => Date.now());

  const budgetMin = budget ?? (template ? budgetForTemplate(template.name) : 60);
  const shiftEnabled = shiftOn ?? settings.shiftEndDefault;
  const shiftHhmm = shiftTime ?? settings.shiftEndTime;

  const suggestions = useMemo(() => {
    const map: Record<string, ReturnType<typeof overloadFor>> = {};
    for (const row of template?.exercises ?? []) {
      map[row.id] = overloadFor({
        exerciseId: row.exerciseId,
        repsTarget: repsLabel(row),
        exercises,
        workouts,
        before: now,
      });
    }
    return map;
  }, [exercises, now, template, workouts]);

  async function start() {
    if (!template) return;
    try {
      if (shiftEnabled !== settings.shiftEndDefault || shiftHhmm !== settings.shiftEndTime) {
        await updateSettings({ shiftEndDefault: shiftEnabled, shiftEndTime: shiftHhmm });
      }
      const startedAt = Date.now();
      const workoutId = await startFromTemplate(template.id, {
        budgetMin,
        shiftEndAt: shiftEnabled ? shiftEndFrom(startedAt, shiftHhmm) : null,
        overloads: choices,
      });
      router.push(`/workout?id=${workoutId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start that workout.");
    }
  }

  if (!template) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-semibold">Template not found.</p>
          <Link href="/" className="mt-3 inline-block text-gym">
            Back to start
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh px-4 screen-top pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-1 text-gym">
          <ChevronLeft className="size-5" /> Back
        </Link>
        <Link href={`/template?id=${template.id}`} className="font-semibold text-gym">
          Edit
        </Link>
      </div>
      <h1 className="mt-3 text-[32px] leading-none font-bold tracking-tight">{template.name}</h1>
      <p className="mt-2 text-sm text-faint">
        {template.exercises.length} exercise{template.exercises.length === 1 ? "" : "s"}. The kilograms on each card are this template&apos;s defaults. A workout still starts from the last time you logged that lift, or from Coach&apos;s baseline if you have not logged it.
      </p>
      {template.description?.trim() ? (
        <p className="mt-3 rounded-2xl border border-border bg-card px-3.5 py-3 text-sm leading-6 text-foreground">{template.description.trim()}</p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      <div className="mt-5">
        <SessionTimeFields
          budgetMin={budgetMin}
          onBudget={setBudget}
          shiftOn={shiftEnabled}
          onShiftOn={setShiftOn}
          shiftTime={shiftHhmm}
          onShiftTime={setShiftTime}
        />
      </div>
      <div className="mt-5 grid gap-3">
        {template.exercises.length === 0 ? (
          <p className="text-sm text-faint">This template has no exercises yet.</p>
        ) : (
          template.exercises.map((exercise) => {
            const name = exercises.find((item) => item.id === exercise.exerciseId)?.name ?? "Exercise";
            const last = previousFor(exercise.exerciseId, Number.POSITIVE_INFINITY, workouts, exercises);
            return (
              <section key={exercise.id} className="rounded-2xl border border-border bg-card p-4">
                <h2 className="text-[17px] font-semibold">{name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {exercise.sets} × {repsLabel(exercise)} · {formatKg(exercise.weightKg)} kg
                  {exercise.restS ? ` · ${exercise.restS}s rest` : ""}
                </p>
                {suggestions[exercise.id] ? (
                  <OverloadChip
                    suggestion={suggestions[exercise.id]!}
                    choice={choices[exercise.id]}
                    onAccept={(kg) => setChoices((current) => ({ ...current, [exercise.id]: kg }))}
                    onIgnore={() => setChoices((current) => ({ ...current, [exercise.id]: "ignored" }))}
                  />
                ) : null}
                <p className="mt-1 text-sm text-faint">
                  {last?.origin === "log"
                    ? `Last time: ${last.sets.map((set) => formatCompactSet(set.kg, set.reps)).join(", ")}`
                    : last?.origin === "baseline"
                      ? `Coach baseline: ${last.sets[0]?.kg} kg${last.per ? ` per ${last.per}` : ""}`
                      : "No history yet"}
                </p>
                {exercise.notes ? <p className="mt-2 text-sm text-muted-foreground">{exercise.notes}</p> : null}
              </section>
            );
          })
        )}
      </div>
      <div className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button className="h-14 w-full rounded-xl text-[17px] font-bold" onClick={() => (active ? setConfirm(true) : void start())}>
          Start workout
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        title="Workout in progress"
        body={active ? `${active.name} is still open. Discard it and start this one?` : ""}
        confirmLabel="Discard and start"
        danger
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          if (!active) return;
          void discardWorkout(active.id).then(() => start());
        }}
      />
    </div>
  );
}

export function OverloadChip({
  suggestion,
  choice,
  onAccept,
  onIgnore,
}: {
  suggestion: { fromKg: number; toKg: number; stepKg: number; reps: number };
  choice: number | "ignored" | "accepted" | undefined;
  onAccept: (kg: number) => void;
  onIgnore: () => void;
}) {
  if (choice === "ignored") return null;
  const accepted = typeof choice === "number" || choice === "accepted";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-gym-dim px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 font-medium text-gym">
        {accepted
          ? `Using ${formatKg(suggestion.toKg)} kg this session`
          : `Hit ${suggestion.reps} reps on every set at ${formatKg(suggestion.fromKg)} kg. Try ${formatKg(suggestion.toKg)} kg (+${formatKg(suggestion.stepKg)})`}
      </span>
      {accepted ? null : (
        <>
          <button type="button" className="h-8 rounded-full bg-gym px-3 font-semibold text-white" onClick={() => onAccept(suggestion.toKg)}>
            Accept
          </button>
          <button type="button" className="h-8 px-2 font-semibold text-faint" onClick={onIgnore}>
            Ignore
          </button>
        </>
      )}
    </div>
  );
}
