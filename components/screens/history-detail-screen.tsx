"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Trophy } from "lucide-react";
import { ShareWorkoutButton } from "@/components/share-workout";
import { formatDay, formatDurationMs, formatSet, formatTime, formatVolume } from "@/lib/format";
import { bestSet, completedSetCount, prExerciseIds, setBadge, setTypeOf, workoutVolume } from "@/lib/logic";
import { useStore } from "@/lib/store";

export function HistoryDetailScreen() {
  const params = useSearchParams();
  const id = params.get("id");
  const router = useRouter();
  const { workouts, exercises, saveTemplateFromWorkout } = useStore();
  const workout = workouts.find((item) => item.id === id) ?? null;

  if (!workout || workout.finishedAt == null) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-semibold">Workout not found.</p>
          <Link href="/history" className="mt-3 inline-block text-gym">
            Back to history
          </Link>
        </div>
      </div>
    );
  }

  const prs = new Set(prExerciseIds(workout, workouts));

  return (
    <div className="min-h-dvh px-4 screen-top pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <Link href="/history" className="inline-flex items-center gap-1 text-gym">
        <ChevronLeft className="size-5" /> History
      </Link>
      <h1 className="mt-3 text-[32px] leading-none font-bold tracking-tight">{workout.name}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {formatDay(workout.startedAt)} · {formatTime(workout.startedAt)}–{formatTime(workout.finishedAt)}
        {typeof workout.durationMin === "number" ? ` · ${workout.durationMin} min` : ""}
      </p>
      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-3 text-center">
        <div>
          <dt className="text-xs text-faint">Duration</dt>
          <dd className="font-semibold">{formatDurationMs(workout.finishedAt - workout.startedAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-faint">Volume</dt>
          <dd className="font-semibold">{formatVolume(workoutVolume(workout))}</dd>
        </div>
        <div>
          <dt className="text-xs text-faint">Sets</dt>
          <dd className="font-semibold">{completedSetCount(workout)}</dd>
        </div>
      </dl>
      <div className="mt-4 flex items-center gap-5">
        <ShareWorkoutButton
          workout={workout}
          nameOf={(id) => exercises.find((item) => item.id === id)?.name ?? "Exercise"}
          className="text-sm"
        />
        <button
          type="button"
          className="text-sm font-semibold text-gym"
          onClick={() => void saveTemplateFromWorkout(workout.id).then((templateId) => router.push(`/template?id=${templateId}`))}
        >
          Save as template
        </button>
      </div>
      <div className="mt-5 grid gap-3">
        {workout.exercises.map((exercise) => {
          const name = exercises.find((item) => item.id === exercise.exerciseId)?.name ?? "Exercise";
          const top = bestSet(exercise.sets);
          const isPr = prs.has(exercise.exerciseId);
          return (
            <section key={exercise.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/exercise?id=${exercise.exerciseId}`} className="text-[17px] font-semibold">
                  {name}
                </Link>
                {isPr ? (
                  <span className="inline-flex items-center gap-1 text-sm text-gym">
                    <Trophy className="size-4" /> PR
                  </span>
                ) : null}
              </div>
              {exercise.notes ? <p className="mt-1 text-sm text-muted-foreground">{exercise.notes}</p> : null}
              <ul className="mt-2 grid gap-1 text-sm">
                {exercise.sets.map((set, index) => {
                  const type = setTypeOf(set);
                  const typeLabel = type === "warmup" ? "Warm-up" : type === "failure" ? "Failure" : type === "drop" ? "Drop" : "";
                  return (
                  <li key={set.id} className="flex justify-between gap-3 text-muted-foreground">
                    <span className="font-semibold text-foreground">{setBadge(exercise.sets, index)}</span>
                    <span className={top?.id === set.id && isPr ? "text-gym" : "text-foreground"}>
                      {set.completed ? formatSet(set.kg, set.reps) : "not completed"}
                      {typeLabel ? ` · ${typeLabel}` : ""}
                    </span>
                  </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
