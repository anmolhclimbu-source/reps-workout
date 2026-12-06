"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ExerciseForm } from "@/components/exercise-form";
import { Button } from "@/components/ui/button";
import { formatDay, formatSet } from "@/lib/format";
import { exerciseHistory, prExerciseIds } from "@/lib/logic";
import { exerciseTrend } from "@/lib/stats";
import { LineChart, type LinePoint } from "@/components/charts";
import { useStore } from "@/lib/store";

export function ExerciseDetailScreen() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const router = useRouter();
  const { exercises, workouts, deleteExercise } = useStore();
  const exercise = exercises.find((item) => item.id === id) ?? null;
  const [editing, setEditing] = useState(false);
  const [chartMode, setChartMode] = useState<"e1rm" | "kg">("e1rm");
  const [error, setError] = useState<string | null>(null);
  const history = exerciseHistory(id, workouts);

  if (!exercise) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <Link href="/exercises" className="text-gym">
          Back to exercises
        </Link>
      </div>
    );
  }

  const trend = exerciseTrend(id, workouts);
  const loaded = trend.some((p) => p.kg > 0);
  const mode: ChartMode = !loaded ? "reps" : chartMode;
  const points: LinePoint[] = trend.map((p) => ({
    x: p.at,
    y: mode === "e1rm" ? p.e1rm : mode === "kg" ? p.kg : p.reps,
    label: shortDate(p.at),
  }));

  return (
    <div className="min-h-dvh px-4 screen-top pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <Link href="/exercises" className="inline-flex items-center gap-1 text-gym">
        <ChevronLeft className="size-5" /> Exercises
      </Link>
      <h1 className="mt-3 text-[32px] leading-tight font-bold tracking-tight">{exercise.name}</h1>
      <p className="mt-1 text-sm text-faint">
        {exercise.bodyPart} · {exercise.category}
        {exercise.custom ? " · Custom" : ""}
      </p>
      {trend.length > 0 ? (
        <section className="mt-4 rounded-2xl border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{mode === "e1rm" ? "Estimated 1RM" : mode === "kg" ? "Best set weight" : "Best set reps"}</h2>
            {loaded ? (
              <div className="flex rounded-lg bg-deep p-0.5 text-xs font-semibold" role="radiogroup" aria-label="Chart">
                {(
                  [
                    ["e1rm", "e1RM"],
                    ["kg", "Best set"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={chartMode === value}
                    onClick={() => setChartMode(value)}
                    className={chartMode === value ? "rounded-md bg-gym px-2.5 py-1 text-white" : "px-2.5 py-1 text-muted-foreground"}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <LineChart
            points={points}
            format={(v) => (mode === "reps" ? String(Math.round(v)) : `${Math.round(v * 10) / 10}`)}
            ariaLabel={`${exercise.name} ${mode === "e1rm" ? "estimated one-rep max" : "best set"} over time`}
          />
          {trend.length >= 1 ? (
            <p className="mt-1 text-xs text-faint">
              Latest best set {formatSet(trend[trend.length - 1]!.kg, trend[trend.length - 1]!.reps)}
              {mode === "e1rm" ? ` · e1RM ${trend[trend.length - 1]!.e1rm} kg (Epley)` : ""}
            </p>
          ) : null}
        </section>
      ) : null}
      {exercise.custom ? (
        <div className="mt-3 flex gap-3">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={() => {
              void deleteExercise(exercise.id).then((message) => {
                if (message) setError(message);
                else router.replace("/exercises");
              });
            }}
          >
            Delete
          </Button>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      <h2 className="mt-6 text-lg font-semibold">History</h2>
      {history.length === 0 ? (
        <p className="mt-2 text-sm text-faint">No completed sets yet. It will show up here after a workout.</p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {history.map((session) => {
            const workout = workouts.find((item) => item.id === session.workoutId);
            const pr = workout ? prExerciseIds(workout, workouts).includes(exercise.id) : false;
            return (
              <li key={session.workoutId} className="rounded-xl border border-border bg-card px-3 py-3">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/history/detail?id=${session.workoutId}`} className="font-medium">
                    {formatDay(session.at)}
                  </Link>
                  {pr ? <span className="text-sm font-semibold text-gym">PR</span> : null}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {session.sets
                    .filter((set) => set.completed)
                    .map((set) => formatSet(set.kg, set.reps))
                    .join(", ")}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <ExerciseForm open={editing} exercise={exercise} onClose={() => setEditing(false)} />
    </div>
  );
}

type ChartMode = "e1rm" | "kg" | "reps";

function shortDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}
