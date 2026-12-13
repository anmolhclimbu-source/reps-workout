"use client";

import { useEffect, useState } from "react";
import { RankUpCard } from "@/components/rank-up-card";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, Plus } from "lucide-react";
import { DragHandle, ReorderList } from "@/components/reorder-list";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExerciseBrowser } from "@/components/exercise-browser";
import { NumField } from "@/components/num-field";
import { Input } from "@/components/ui/input";
import { ReplaceExerciseSheet } from "@/components/replace-exercise";
import { ShareWorkoutButton } from "@/components/share-workout";
import { SwipeSetRow } from "@/components/swipe-set-row";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { previousColumnText, previousFor, prefillKg } from "@/lib/history";
import { formatDurationMs, formatElapsed, formatSet, formatVolume } from "@/lib/format";
import { replaceWorkoutExercise } from "@/lib/replace";
import { applyOverload, overloadFor } from "@/lib/overload";
import { PlateDialog } from "@/components/plate-dialog";
import { usesPlates } from "@/lib/plates";
import { firstWorkingKg, withWarmupLadder } from "@/lib/warmup";
import { hhmmOf, remainingLabel, shiftEndFrom, timeStatus } from "@/lib/session-time";
import { OverloadChip } from "@/components/screens/template-preview-screen";
import { SessionTimeFields } from "@/components/session-time-fields";
import {
  addedSet,
  bestSet,
  completedSetCount,
  insertSetAt,
  isWarmup,
  makeSets,
  moveItem,
  newId,
  removeSetAt,
  plannedSetCount,
  prExerciseIds,
  setBadge,
  setTypeOf,
  workingSetNumber,
  workoutVolume,
} from "@/lib/logic";
import { celebrateCompletedSet, type SessionCelebration } from "@/lib/ranks";
import type { SetType } from "@/lib/types";
import { useStore } from "@/lib/store";
import { unlockAudio } from "@/lib/audio";
import type { Workout, WorkoutExercise, WorkoutSet } from "@/lib/types";
import { cn } from "cn";

const REST_PRESETS = [30, 45, 60, 90, 120, 180];

export function WorkoutScreen() {
  const params = useSearchParams();
  const id = params.get("id");
  const router = useRouter();
  const { workouts, exercises, templates, settings, bodyWeights, patchWorkout, finishWorkout, discardWorkout } = useStore();
  const workout = workouts.find((w) => w.id === id) ?? null;
  const [now, setNow] = useState(() => Date.now());
  const [picker, setPicker] = useState(false);
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  const [plateIndex, setPlateIndex] = useState<number | null>(null);
  const effortField = settings.effortField ?? "off";
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [typePicker, setTypePicker] = useState<{ exerciseIndex: number; setIndex: number } | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ exerciseIndex: number; index: number; set: WorkoutSet } | null>(null);
  const [party, setParty] = useState<SessionCelebration | null>(null);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 4000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (workout?.finishedAt) router.replace(`/history/detail?id=${workout.id}`);
  }, [router, workout]);

  if (!id || !workout || workout.finishedAt) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="text-lg font-semibold">That workout is not open.</p>
          <Link href="/" className="mt-3 inline-block font-semibold text-gym">
            Back to start
          </Link>
        </div>
      </div>
    );
  }

  function patch(recipe: (current: Workout) => Workout) {
    if (!id) return;
    void patchWorkout(id, recipe);
  }

  function updateExercise(index: number, recipe: (exercise: WorkoutExercise) => WorkoutExercise) {
    patch((current) => ({
      ...current,
      exercises: current.exercises.map((exercise, i) => (i === index ? recipe(exercise) : exercise)),
    }));
  }

  function deleteSet(exerciseIndex: number, setIndex: number) {
    const exercise = workout?.exercises[exerciseIndex];
    const set = exercise?.sets[setIndex];
    if (!set) return;
    setUndo({ exerciseIndex, index: setIndex, set });
    setOpenRow(null);
    setTypePicker(null);
    updateExercise(exerciseIndex, (entry) => ({ ...entry, sets: removeSetAt(entry.sets, setIndex) }));
  }

  function undoDelete() {
    if (!undo) return;
    const pending = undo;
    setUndo(null);
    updateExercise(pending.exerciseIndex, (entry) => ({
      ...entry,
      sets: insertSetAt(entry.sets, pending.index, pending.set),
    }));
  }

  function toggleSet(exerciseIndex: number, setIndex: number, at: number) {
    unlockAudio();
    const entry = workout?.exercises[exerciseIndex];
    const ticking = entry?.sets[setIndex];
    const completing = Boolean(ticking && !ticking.completed);
    patch((current) => {
      const exercise = current.exercises[exerciseIndex];
      if (!exercise) return current;
      const set = exercise.sets[setIndex];
      if (!set) return current;
      const completed = !set.completed;
      return {
        ...current,
        exercises: current.exercises.map((entry, i) =>
          i === exerciseIndex
            ? { ...entry, sets: entry.sets.map((row, j) => (j === setIndex ? { ...row, completed } : row)) }
            : entry,
        ),
        rest:
          completed && exercise.restS > 0
            ? {
                exerciseEntryId: exercise.id,
                endsAt: at + exercise.restS * 1000,
                durationS: exercise.restS,
                fired: false,
              }
            : current.rest,
      };
    });
    if (!completing || !workout || !entry || !ticking || isWarmup(ticking) || !(ticking.reps > 0)) return;
    const meta = exercises.find((item) => item.id === entry.exerciseId);
    if (!meta) return;
    const next = celebrateCompletedSet({
      workouts,
      exercises,
      bodyWeights,
      exercise: meta,
      set: { ...ticking, completed: true },
      at: workout.startedAt,
      workoutId: workout.id,
    });
    if (next) setParty(next);
  }

  const time = timeStatus({ now, startedAt: workout.startedAt, budgetMin: workout.budgetMin, shiftEndAt: workout.shiftEndAt });
  const planDescription = templates.find((template) => template.id === workout.templateId)?.description?.trim() ?? "";
  const remaining = remainingLabel(time);
  const volume = workoutVolume(workout);
  const doneSets = completedSetCount(workout);
  const prs = prExerciseIds(workout, workouts);

  return (
    <div className="min-h-dvh px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <header className="screen-top sticky top-0 z-40 -mx-4 mb-2 bg-background px-4 pb-2">
        <div className="flex items-center gap-1">
          <Link href="/" aria-label="Back" className="grid size-10 place-items-center text-gym">
            <ChevronLeft className="size-7" />
          </Link>
          <div className="min-w-0 flex-1">
            <input
              aria-label="Workout name"
              value={workout.name}
              onChange={(event) => patch((current) => ({ ...current, name: event.target.value }))}
              className="w-full bg-transparent text-xl font-bold outline-none"
            />
            <button
              type="button"
              className="tabular flex items-center gap-2 text-sm text-faint"
              aria-label="Session time. Tap to change the budget or stop time."
              onClick={() => setTimeOpen(true)}
            >
              <span>{formatElapsed(now - workout.startedAt)}</span>
              {remaining ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold",
                    time.budget === "over" ? "bg-destructive text-white" : time.budget === "soft" ? "bg-amber-400 text-black" : "bg-deep text-foreground",
                  )}
                >
                  {remaining}
                </span>
              ) : (
                <span className="text-xs text-gym">Set time</span>
              )}
              {workout.shiftEndAt ? <span className="text-xs">stop {hhmmOf(workout.shiftEndAt)}</span> : null}
            </button>
          </div>
          <button type="button" className="px-2 text-base font-semibold text-gym" onClick={() => setFinishOpen(true)}>
            Finish
          </button>
        </div>
        {time.message ? (
          <div
            role="alert"
            className={cn(
              "mt-2 rounded-xl px-3 py-2 text-sm font-semibold",
              time.tone === "alert" ? "bg-destructive text-white" : "bg-amber-400 text-black",
            )}
          >
            {time.message}
          </div>
        ) : null}
      </header>

      {planDescription ? (
        <p className="mb-4 rounded-2xl border border-border bg-card px-3.5 py-3 text-sm leading-6">{planDescription}</p>
      ) : null}

      {workout.exercises.length === 0 ? (
        <p className="mt-8 text-center text-sm leading-6 text-faint">
          Add an exercise, then tick each set when it is done. The rest timer starts on the tick.
        </p>
      ) : null}

      <ReorderList
        items={workout.exercises}
        gap={12}
        onReorder={(next) => {
          setMenuIndex(null);
          patch((current) => ({ ...current, exercises: next }));
        }}
        renderItem={(exercise, exerciseIndex) => {
          const meta = exercises.find((item) => item.id === exercise.exerciseId);
          const previous = previousFor(exercise.exerciseId, workout.startedAt, workouts, exercises);
          const exerciseLabel = meta?.name ?? "exercise";
          return (
            <section className="rounded-2xl border border-border bg-card p-3.5">
              <div className="flex items-start gap-1">
                <DragHandle index={exerciseIndex} label={exerciseLabel} />
                <div className="min-w-0 flex-1">
                  <Link href={`/exercise?id=${exercise.exerciseId}`} className="text-[17px] font-semibold">
                    {meta?.name ?? "Exercise"}
                  </Link>
                  <p className="text-sm text-faint">
                    Rest {exercise.restS}s
                    {usesPlates(meta?.category) ? (
                      <>
                        {" · "}
                        <button type="button" className="font-semibold text-gym" onClick={() => setPlateIndex(exerciseIndex)}>
                          Plates
                        </button>
                      </>
                    ) : null}
                  </p>
                  {exercise.notes ? <p className="mt-1 text-sm text-muted-foreground">{exercise.notes}</p> : null}
                  <div className="mt-1 flex gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${exerciseLabel} up`}
                      disabled={exerciseIndex === 0}
                      className="h-8 px-1 text-xs font-semibold text-faint disabled:opacity-30"
                      onClick={() => patch((current) => ({ ...current, exercises: moveItem(current.exercises, exerciseIndex, -1) }))}
                    >
                      Move up
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${exerciseLabel} down`}
                      disabled={exerciseIndex >= workout.exercises.length - 1}
                      className="h-8 px-1 text-xs font-semibold text-faint disabled:opacity-30"
                      onClick={() => patch((current) => ({ ...current, exercises: moveItem(current.exercises, exerciseIndex, 1) }))}
                    >
                      Move down
                    </button>
                  </div>
                  {exercise.overload !== "ignored" && !exercise.sets.some((set) => set.completed) ? (
                    (() => {
                      const suggestion = overloadFor({
                        exerciseId: exercise.exerciseId,
                        repsTarget: exercise.sets.find((set) => set.repsTarget)?.repsTarget ?? null,
                        exercises,
                        workouts,
                        before: workout.startedAt,
                      });
                      if (!suggestion) return null;
                      return (
                        <OverloadChip
                          suggestion={suggestion}
                          choice={exercise.overload}
                          onAccept={(kg) =>
                            updateExercise(exerciseIndex, (entry) => ({ ...entry, overload: "accepted", sets: applyOverload(entry.sets, kg) }))
                          }
                          onIgnore={() => updateExercise(exerciseIndex, (entry) => ({ ...entry, overload: "ignored" }))}
                        />
                      );
                    })()
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label={`Options for ${exerciseLabel}`}
                  className="grid size-9 shrink-0 place-items-center text-gym"
                  onClick={() => setMenuIndex(exerciseIndex)}
                >
                  ···
                </button>
              </div>
              <div className="mt-3 grid grid-cols-[2.5rem_minmax(5.6rem,auto)_1fr_1fr_2.75rem] items-center gap-1.5 px-0.5 text-[11px] font-semibold tracking-wide text-faint">
                <span className="text-center">SET</span>
                <span className="text-center">PREVIOUS</span>
                <span className="text-center">KG</span>
                <span className="text-center">REPS</span>
                <span className="sr-only">Done</span>
              </div>
              {exercise.sets.length === 0 ? (
                <p className="mt-3 text-sm text-faint">No sets. Add one, or undo the delete.</p>
              ) : null}
              {exercise.sets.map((set, setIndex) => {
                const workingIndex = workingSetNumber(exercise.sets, setIndex);
                return (
                <SwipeSetRow
                  key={set.id}
                  active={openRow === set.id}
                  onSwipeStart={() => setOpenRow(set.id)}
                  onDelete={() => deleteSet(exerciseIndex, setIndex)}
                >
                <div className="grid grid-cols-[2.5rem_minmax(5.6rem,auto)_1fr_1fr_2.75rem] items-center gap-1.5 px-0.5 py-0.5">
                  <button
                    type="button"
                    aria-label={`Set ${setBadge(exercise.sets, setIndex)}, change type`}
                    className="grid size-11 place-items-center"
                    onClick={() => setTypePicker({ exerciseIndex, setIndex })}
                  >
                    <span
                      className={cn(
                        "grid size-9 place-items-center rounded-lg text-sm font-bold",
                        setTypeOf(set) === "normal" ? "bg-deep text-foreground" : "bg-gym text-white",
                      )}
                    >
                      {setBadge(exercise.sets, setIndex)}
                    </span>
                  </button>
                  <span className="text-center text-[11px] leading-tight text-faint">
                    {(() => {
                      const cell = previousColumnText(previous, (workingIndex ?? 1) - 1);
                      return (
                        <>
                          <span className="block truncate">{cell.weight}</span>
                          {cell.caption ? <span className="block text-[9px]">{cell.caption}</span> : null}
                        </>
                      );
                    })()}
                  </span>
                  <NumField
                    label={`Set ${setIndex + 1} kilograms`}
                    decimal
                    value={set.kg}
                    onChange={(kg) =>
                      updateExercise(exerciseIndex, (entry) => ({
                        ...entry,
                        sets: entry.sets.map((row, j) => (j === setIndex ? { ...row, kg } : row)),
                      }))
                    }
                  />
                  <div>
                    <NumField
                      label={`Set ${setIndex + 1} reps`}
                      value={set.reps}
                      onChange={(reps) =>
                        updateExercise(exerciseIndex, (entry) => ({
                          ...entry,
                          sets: entry.sets.map((row, j) => (j === setIndex ? { ...row, reps } : row)),
                        }))
                      }
                    />
                    {set.repsTarget ? (
                      <p className="mt-0.5 text-center text-[10px] leading-tight text-faint">target {set.repsTarget}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label={set.completed ? `Mark set ${setIndex + 1} incomplete` : `Complete set ${setIndex + 1}`}
                    className="grid size-11 place-items-center"
                    onClick={() => toggleSet(exerciseIndex, setIndex, Date.now())}
                  >
                    <span
                      className={cn(
                        "grid size-8 place-items-center rounded-full border-2",
                        set.completed ? "border-gym bg-gym text-white" : "border-[#5c6b7e]",
                      )}
                    >
                      {set.completed ? <Check className="size-5" strokeWidth={3} /> : null}
                    </span>
                  </button>
                </div>
                {effortField !== "off" ? (
                  <div className="grid grid-cols-[2.5rem_minmax(5.6rem,auto)_1fr_1fr_2.75rem] items-center gap-1.5 px-0.5 pb-1">
                    <span />
                    <span />
                    <span className="text-right text-[11px] font-semibold text-faint">{effortField === "rpe" ? "RPE" : "RIR"}</span>
                    <EffortField
                      kind={effortField}
                      value={effortField === "rpe" ? set.rpe : set.rir}
                      label={`Set ${setIndex + 1} ${effortField === "rpe" ? "RPE" : "reps in reserve"}`}
                      onChange={(value) =>
                        updateExercise(exerciseIndex, (entry) => ({
                          ...entry,
                          sets: entry.sets.map((row, j) => {
                            if (j !== setIndex) return row;
                            const next = { ...row };
                            if (effortField === "rpe") {
                              if (value == null) delete next.rpe;
                              else next.rpe = value;
                            } else if (value == null) delete next.rir;
                            else next.rir = value;
                            return next;
                          }),
                        }))
                      }
                    />
                    <span />
                  </div>
                ) : null}
                </SwipeSetRow>
              );
              })}
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="flex items-center gap-1 px-1 py-2 text-sm font-semibold text-gym"
                  onClick={() =>
                    updateExercise(exerciseIndex, (entry) => ({ ...entry, sets: [...entry.sets, addedSet(entry.sets, newId())] }))
                  }
                >
                  <Plus className="size-4" /> Add Set
                </button>
                {!exercise.sets.some((set) => set.completed) && firstWorkingKg(exercise.sets) > 0 ? (
                  <button
                    type="button"
                    className="px-1 py-2 text-sm font-semibold text-muted-foreground"
                    onClick={() =>
                      updateExercise(exerciseIndex, (entry) => ({ ...entry, sets: withWarmupLadder(entry.sets, meta?.category, newId) }))
                    }
                  >
                    {exercise.sets.some((set) => set.setType === "warmup") ? "Redo warm-up ladder" : "+ Warm-up ladder"}
                  </button>
                ) : null}
              </div>
            </section>
          );
        }}
      />

      <Button variant="secondary" className="mt-4 h-12 w-full text-base font-semibold" onClick={() => setPicker(true)}>
        Add Exercise
      </Button>
      <button type="button" className="mt-4 w-full py-2 text-sm text-destructive" onClick={() => setDiscardOpen(true)}>
        Discard workout
      </button>

      {undo ? (
        <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[min(100%-2rem,28rem)] -translate-x-1/2 items-center justify-between rounded-2xl bg-white px-4 py-3 text-deep shadow-lg">
          <span className="text-base font-semibold">Set deleted</span>
          <button type="button" className="h-11 px-3 text-base font-bold text-gym" onClick={undoDelete}>
            Undo
          </button>
        </div>
      ) : null}

      {picker ? (
        <div className="fixed inset-0 z-40 bg-black/60">
          <div className="mx-auto flex h-full max-w-[480px] flex-col bg-background">
            <div className="flex items-center justify-between px-4 screen-top">
              <h2 className="text-2xl font-bold">Add Exercise</h2>
              <button type="button" className="font-semibold text-gym" onClick={() => setPicker(false)}>
                Close
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8">
              <ExerciseBrowser
                onPick={(exerciseId) => {
                  const previous = previousFor(exerciseId, workout.startedAt, workouts, exercises);
                  const logged = previous?.origin === "log" ? previous.sets : null;
                  const entry: WorkoutExercise = {
                    id: newId(),
                    exerciseId,
                    restS: 90,
                    notes: "",
                    sets: makeSets(logged?.length || 3, prefillKg(previous, 0, 0), previous?.sets[0]?.reps || 8, logged),
                  };
                  patch((current) => ({ ...current, exercises: [...current.exercises, entry] }));
                  setPicker(false);
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {plateIndex !== null && workout.exercises[plateIndex] ? (
        <PlateDialog
          open
          onClose={() => setPlateIndex(null)}
          name={exercises.find((item) => item.id === workout.exercises[plateIndex]!.exerciseId)?.name ?? "Exercise"}
          sets={workout.exercises[plateIndex]!.sets}
        />
      ) : null}
      <ExerciseMenu
        open={menuIndex !== null}
        exercise={menuIndex !== null ? workout.exercises[menuIndex] : null}
        name={
          menuIndex !== null
            ? exercises.find((item) => item.id === workout.exercises[menuIndex]?.exerciseId)?.name ?? "Exercise"
            : ""
        }
        onClose={() => setMenuIndex(null)}
        onChange={(recipe) => {
          if (menuIndex === null) return;
          updateExercise(menuIndex, recipe);
        }}
        onMove={(dir) => {
          if (menuIndex === null) return;
          patch((current) => ({ ...current, exercises: moveItem(current.exercises, menuIndex, dir) }));
          setMenuIndex(null);
        }}
        onReplace={() => {
          if (menuIndex === null) return;
          setReplaceIndex(menuIndex);
          setMenuIndex(null);
        }}
        onRemove={() => {
          if (menuIndex === null) return;
          const removed = workout.exercises[menuIndex]!;
          patch((current) => ({
            ...current,
            exercises: current.exercises.filter((exercise) => exercise.id !== removed.id),
            rest: current.rest?.exerciseEntryId === removed.id ? null : current.rest,
          }));
          setMenuIndex(null);
        }}
      />

      {replaceIndex !== null && workout.exercises[replaceIndex] ? (
        <ReplaceExerciseSheet
          source={workout.exercises[replaceIndex]}
          sourceName={exercises.find((item) => item.id === workout.exercises[replaceIndex]?.exerciseId)?.name ?? "Exercise"}
          sessionExerciseIds={workout.exercises.map((item) => item.exerciseId)}
          onClose={() => setReplaceIndex(null)}
          onPick={(exerciseId, advisedKg) => {
            const index = replaceIndex;
            patch((current) => {
              const entry = current.exercises[index];
              if (!entry) return current;
              const next = replaceWorkoutExercise(entry, exerciseId, advisedKg, newId);
              const list = current.exercises.slice();
              list.splice(index, 1, ...next);
              return { ...current, exercises: list };
            });
            setReplaceIndex(null);
          }}
        />
      ) : null}

      <SessionTimeDialog
        open={timeOpen}
        workout={workout}
        defaultTime={settings.shiftEndTime}
        onClose={() => setTimeOpen(false)}
        onSave={(budgetMin, shiftEndAt) => {
          patch((current) => ({ ...current, budgetMin: budgetMin > 0 ? budgetMin : undefined, shiftEndAt }));
          setTimeOpen(false);
        }}
      />

      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle className="text-lg">Finish {workout.name || "workout"}?</DialogTitle>
          </DialogHeader>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div>
              <dt className="text-xs text-faint">Time</dt>
              <dd className="font-semibold">{formatDurationMs(now - workout.startedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Volume</dt>
              <dd className="font-semibold">{formatVolume(volume)}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Sets</dt>
              <dd className="font-semibold">
                {doneSets}/{plannedSetCount(workout)}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">
            {prs.length === 0 ? "No PRs in this session." : `${prs.length} PR${prs.length === 1 ? "" : "s"} if you save now.`}
            {doneSets === 0 ? " No sets are ticked yet." : ""}
          </p>
          <Button
            className="h-11 text-base font-semibold"
            onClick={() => {
              void finishWorkout(workout.id).then(() => router.replace(`/history/detail?id=${workout.id}&celebrate=1`));
            }}
          >
            Save workout
          </Button>
          <ShareWorkoutButton
            workout={{ ...workout, finishedAt: now }}
            nameOf={(id) => exercises.find((item) => item.id === id)?.name ?? "Exercise"}
            className="h-11 w-full text-base"
          />
          <Button variant="ghost" className="h-11" onClick={() => setFinishOpen(false)}>
            Keep going
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={typePicker !== null} onOpenChange={(open) => !open && setTypePicker(null)}>
        <DialogContent className="top-auto bottom-0 translate-y-0 rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DialogHeader>
            <DialogTitle>Set type</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            {(
              [
                ["normal", "Normal", "1"],
                ["warmup", "Warm-up", "W"],
                ["failure", "Failure", "F"],
                ["drop", "Drop set", "D"],
              ] as const
            ).map(([id, label, badge]) => (
              <button
                key={id}
                type="button"
                className="flex h-14 items-center justify-between rounded-xl bg-deep px-4 text-lg font-semibold"
                onClick={() => {
                  if (!typePicker) return;
                  const chosen = id satisfies SetType;
                  updateExercise(typePicker.exerciseIndex, (entry) => ({
                    ...entry,
                    sets: entry.sets.map((row, index) =>
                      index === typePicker.setIndex ? { ...row, setType: chosen } : row,
                    ),
                  }));
                  setTypePicker(null);
                }}
              >
                {label}
                <span className="grid size-10 place-items-center rounded-lg bg-gym text-base text-white">{badge}</span>
              </button>
            ))}
            <button
              type="button"
              className="h-14 rounded-xl bg-[#ff4d4f] text-lg font-bold text-white"
              onClick={() => {
                if (!typePicker) return;
                deleteSet(typePicker.exerciseIndex, typePicker.setIndex);
              }}
            >
              Delete set
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={discardOpen}
        title="Discard this workout?"
        body="Nothing from this session will be saved."
        confirmLabel="Discard"
        danger
        onClose={() => setDiscardOpen(false)}
        onConfirm={() => {
          void discardWorkout(workout.id).then(() => router.replace("/"));
        }}
      />
      {party ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-3">
          <div className="pointer-events-auto w-full max-w-[440px]">
            <RankUpCard celebration={party} onDismiss={() => setParty(null)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ExerciseMenu({
  open,
  exercise,
  name,
  onClose,
  onChange,
  onMove,
  onReplace,
  onRemove,
}: {
  open: boolean;
  exercise: WorkoutExercise | null;
  name: string;
  onClose: () => void;
  onChange: (recipe: (exercise: WorkoutExercise) => WorkoutExercise) => void;
  onMove: (dir: -1 | 1) => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  if (!exercise) {
    return (
      <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
        <DialogContent />
      </Dialog>
    );
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
        </DialogHeader>
        <div>
          <p className="mb-2 text-sm text-faint">Rest</p>
          <div className="flex flex-wrap gap-2">
            {REST_PRESETS.map((seconds) => (
              <button
                key={seconds}
                type="button"
                className={cn(
                  "h-9 rounded-full px-3 text-sm font-semibold",
                  exercise.restS === seconds ? "bg-gym text-white" : "bg-deep",
                )}
                onClick={() => onChange((entry) => ({ ...entry, restS: seconds }))}
              >
                {seconds}s
              </button>
            ))}
          </div>
        </div>
        <Textarea
          aria-label="Notes"
          value={exercise.notes}
          placeholder="Notes"
          onChange={(event) => onChange((entry) => ({ ...entry, notes: event.target.value }))}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => onMove(-1)}>
            Move up
          </Button>
          <Button variant="outline" onClick={() => onMove(1)}>
            Move down
          </Button>
        </div>
        <Button variant="outline" onClick={onReplace}>
          Replace exercise
        </Button>
        <Button variant="destructive" onClick={onRemove}>
          Remove exercise
        </Button>
        <p className="text-xs text-faint">Best set so far in this exercise: {bestLine(exercise)}</p>
      </DialogContent>
    </Dialog>
  );
}

function bestLine(exercise: WorkoutExercise): string {
  const top = bestSet(exercise.sets);
  return top ? formatSet(top.kg, top.reps) : "nothing ticked yet";
}

function SessionTimeDialog({
  open,
  workout,
  defaultTime,
  onClose,
  onSave,
}: {
  open: boolean;
  workout: Workout;
  defaultTime: string;
  onClose: () => void;
  onSave: (budgetMin: number, shiftEndAt: number | null) => void;
}) {
  const [budget, setBudget] = useState(workout.budgetMin ?? 0);
  const [shiftOn, setShiftOn] = useState(workout.shiftEndAt != null);
  const [shiftTime, setShiftTime] = useState(workout.shiftEndAt != null ? hhmmOf(workout.shiftEndAt) : defaultTime);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    // Reload the saved values each time the dialog opens.
    setWasOpen(open);
    if (open) {
      setBudget(workout.budgetMin ?? 0);
      setShiftOn(workout.shiftEndAt != null);
      setShiftTime(workout.shiftEndAt != null ? hhmmOf(workout.shiftEndAt) : defaultTime);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-[min(100%-2rem,28rem)] rounded-2xl">
        <DialogHeader>
          <DialogTitle>Session time</DialogTitle>
        </DialogHeader>
        <SessionTimeFields
          budgetMin={budget}
          onBudget={setBudget}
          shiftOn={shiftOn}
          onShiftOn={setShiftOn}
          shiftTime={shiftTime}
          onShiftTime={setShiftTime}
        />
        <Button className="h-12 font-bold" onClick={() => onSave(budget, shiftOn ? shiftEndFrom(workout.startedAt, shiftTime) : null)}>
          Save
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** RPE (1–10, halves) or RIR (0–10). Blank clears it. */
function EffortField({
  kind,
  value,
  label,
  onChange,
}: {
  kind: "rpe" | "rir";
  value: number | undefined;
  label: string;
  onChange: (value: number | undefined) => void;
}) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(value == null ? "" : String(value));
  }
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      placeholder="–"
      value={text}
      onChange={(event) => {
        const raw = event.target.value.replace(",", ".");
        const ok = kind === "rpe" ? /^(\d{0,2})(\.5?)?$/.test(raw) : /^\d{0,2}$/.test(raw);
        if (!ok) return;
        setText(raw);
        if (raw === "" || raw === ".") {
          onChange(undefined);
          return;
        }
        const n = Number(raw);
        if (!Number.isFinite(n)) return;
        if (kind === "rpe" && n >= 1 && n <= 10) onChange(n);
        else if (kind === "rir" && n >= 0 && n <= 10) onChange(n);
      }}
      className="h-8 text-center text-sm"
    />
  );
}
