"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, ChevronsUp, ChevronUp, Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExerciseBrowser } from "@/components/exercise-browser";
import { NumField } from "@/components/num-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatCompactSet, formatDurationMs, formatElapsed, formatSet, formatVolume } from "@/lib/format";
import {
  addedSet,
  bestSet,
  completedSetCount,
  makeSets,
  moveItem,
  moveItemTo,
  newId,
  plannedSetCount,
  previousCompletedSets,
  prExerciseIds,
  workoutVolume,
} from "@/lib/logic";
import { useStore } from "@/lib/store";
import { unlockAudio } from "@/lib/audio";
import type { Workout, WorkoutExercise } from "@/lib/types";
import { cn } from "cn";

const REST_PRESETS = [30, 45, 60, 90, 120, 180];

export function WorkoutScreen() {
  const params = useSearchParams();
  const id = params.get("id");
  const router = useRouter();
  const { workouts, exercises, patchWorkout, finishWorkout, discardWorkout } = useStore();
  const workout = workouts.find((w) => w.id === id) ?? null;
  const [now, setNow] = useState(() => Date.now());
  const [picker, setPicker] = useState(false);
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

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

  function toggleSet(exerciseIndex: number, setIndex: number, at: number) {
    unlockAudio();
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
  }

  const volume = workoutVolume(workout);
  const doneSets = completedSetCount(workout);
  const prs = prExerciseIds(workout, workouts);

  return (
    <div className="min-h-dvh px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <header className="screen-top sticky top-0 z-20 -mx-4 mb-2 bg-background px-4 pb-2">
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
            <div className="tabular text-sm text-faint">{formatElapsed(now - workout.startedAt)}</div>
          </div>
          <button type="button" className="px-2 text-base font-semibold text-gym" onClick={() => setFinishOpen(true)}>
            Finish
          </button>
        </div>
      </header>

      {workout.exercises.length === 0 ? (
        <p className="mt-8 text-center text-sm leading-6 text-faint">
          Add an exercise, then tick each set when it is done. The rest timer starts on the tick.
        </p>
      ) : null}

      <div className="grid gap-3">
        {workout.exercises.map((exercise, exerciseIndex) => {
          const meta = exercises.find((item) => item.id === exercise.exerciseId);
          const previous = previousCompletedSets(exercise.exerciseId, workout.startedAt, workouts);
          return (
            <section key={exercise.id} className="rounded-2xl border border-border bg-card p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={`/exercise?id=${exercise.exerciseId}`} className="text-[17px] font-semibold">
                    {meta?.name ?? "Exercise"}
                  </Link>
                  <p className="text-sm text-faint">Rest {exercise.restS}s</p>
                  {exercise.notes ? <p className="mt-1 text-sm text-muted-foreground">{exercise.notes}</p> : null}
                </div>
                <div className="flex shrink-0">
                  <button
                    type="button"
                    aria-label="Move to top"
                    disabled={exerciseIndex === 0}
                    className="grid size-9 place-items-center text-gym disabled:opacity-30"
                    onClick={() =>
                      patch((current) => ({
                        ...current,
                        exercises: moveItemTo(current.exercises, exerciseIndex, 0),
                      }))
                    }
                  >
                    <ChevronsUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={exerciseIndex === 0}
                    className="grid size-9 place-items-center text-gym disabled:opacity-30"
                    onClick={() =>
                      patch((current) => ({
                        ...current,
                        exercises: moveItem(current.exercises, exerciseIndex, -1),
                      }))
                    }
                  >
                    <ChevronUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={exerciseIndex === workout.exercises.length - 1}
                    className="grid size-9 place-items-center text-gym disabled:opacity-30"
                    onClick={() =>
                      patch((current) => ({
                        ...current,
                        exercises: moveItem(current.exercises, exerciseIndex, 1),
                      }))
                    }
                  >
                    <ChevronDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Options for ${meta?.name ?? "exercise"}`}
                    className="grid size-9 place-items-center text-gym"
                    onClick={() => setMenuIndex(exerciseIndex)}
                  >
                    ···
                  </button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-[1.4rem_4.4rem_1fr_1fr_2.75rem] items-center gap-1.5 px-0.5 text-[11px] font-semibold tracking-wide text-faint">
                <span>SET</span>
                <span className="text-center">PREVIOUS</span>
                <span className="text-center">KG</span>
                <span className="text-center">REPS</span>
                <span className="sr-only">Done</span>
              </div>
              {exercise.sets.map((set, setIndex) => (
                <div
                  key={set.id}
                  className="mt-1.5 grid grid-cols-[1.4rem_4.4rem_1fr_1fr_2.75rem] items-center gap-1.5"
                >
                  <span className="text-center text-sm text-faint">{setIndex + 1}</span>
                  <span className="truncate text-center text-xs text-faint">
                    {previous?.[setIndex] ? formatCompactSet(previous[setIndex].kg, previous[setIndex].reps) : "—"}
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
                    {set.repsTarget || set.toFailure ? (
                      <p className="mt-0.5 text-center text-[10px] leading-tight text-faint">
                        {set.repsTarget ? `target ${set.repsTarget}` : ""}
                        {set.toFailure ? `${set.repsTarget ? " · " : ""}to failure` : ""}
                      </p>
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
              ))}
              <button
                type="button"
                className="mt-2 flex items-center gap-1 px-1 py-2 text-sm font-semibold text-gym"
                onClick={() =>
                  updateExercise(exerciseIndex, (entry) => ({ ...entry, sets: [...entry.sets, addedSet(entry.sets, newId())] }))
                }
              >
                <Plus className="size-4" /> Add Set
              </button>
            </section>
          );
        })}
      </div>

      <Button variant="secondary" className="mt-4 h-12 w-full text-base font-semibold" onClick={() => setPicker(true)}>
        Add Exercise
      </Button>
      <button type="button" className="mt-4 w-full py-2 text-sm text-destructive" onClick={() => setDiscardOpen(true)}>
        Discard workout
      </button>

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
                  const previous = previousCompletedSets(exerciseId, workout.startedAt, workouts);
                  const entry: WorkoutExercise = {
                    id: newId(),
                    exerciseId,
                    restS: 90,
                    notes: "",
                    sets: makeSets(previous?.length || 3, previous?.[0]?.kg ?? 0, previous?.[0]?.reps ?? 8, previous),
                  };
                  patch((current) => ({ ...current, exercises: [...current.exercises, entry] }));
                  setPicker(false);
                }}
              />
            </div>
          </div>
        </div>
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
          patch((current) => ({
            ...current,
            exercises:
              dir === "top"
                ? moveItemTo(current.exercises, menuIndex, 0)
                : moveItem(current.exercises, menuIndex, dir),
          }));
          setMenuIndex(null);
        }}
        canMoveUp={menuIndex !== null && menuIndex > 0}
        canMoveDown={menuIndex !== null && menuIndex < workout.exercises.length - 1}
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
              void finishWorkout(workout.id).then(() => router.replace(`/history/detail?id=${workout.id}`));
            }}
          >
            Save workout
          </Button>
          <Button variant="ghost" className="h-11" onClick={() => setFinishOpen(false)}>
            Keep going
          </Button>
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
  onRemove,
  canMoveUp,
  canMoveDown,
}: {
  open: boolean;
  exercise: WorkoutExercise | null;
  name: string;
  onClose: () => void;
  onChange: (recipe: (exercise: WorkoutExercise) => WorkoutExercise) => void;
  onMove: (dir: -1 | 1 | "top") => void;
  onRemove: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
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
          <Button variant="outline" disabled={!canMoveUp} onClick={() => onMove(-1)}>
            Move up
          </Button>
          <Button variant="outline" disabled={!canMoveDown} onClick={() => onMove(1)}>
            Move down
          </Button>
        </div>
        <Button variant="outline" disabled={!canMoveUp} onClick={() => onMove("top")}>
          Move to top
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
