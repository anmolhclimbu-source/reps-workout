"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatKg, formatSet } from "@/lib/format";
import { filterExercises, lastSessionBest } from "@/lib/logic";
import { adviseReplacement, inferCategory, similarExerciseNames, workingWeightKg } from "@/lib/replace";
import { useStore } from "@/lib/store";
import type { Exercise, WorkoutExercise } from "@/lib/types";

export function ReplaceExerciseSheet({
  source,
  sourceName,
  onClose,
  onPick,
}: {
  source: WorkoutExercise;
  sourceName: string;
  onClose: () => void;
  onPick: (exerciseId: string, advisedKg: number | null) => void;
}) {
  const { exercises, workouts } = useStore();
  const [query, setQuery] = useState("");
  const sourceExercise = exercises.find((item) => item.id === source.exerciseId) ?? null;
  const historyKg = lastSessionBest(source.exerciseId, workouts)?.kg ?? 0;
  const sourceKg = workingWeightKg(source.sets) || historyKg;

  const similar = useMemo(() => {
    const names = similarExerciseNames(sourceName);
    return names
      .map((name) => exercises.find((item) => item.name === name))
      .filter((item): item is Exercise => item != null && item.id !== source.exerciseId);
  }, [exercises, source.exerciseId, sourceName]);

  const searched = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return filterExercises(exercises, q, "Any", "Any").filter((item) => item.id !== source.exerciseId);
  }, [exercises, query, source.exerciseId]);

  const rows = query.trim() ? searched : similar;

  function adviceFor(exercise: Exercise) {
    return adviseReplacement({
      history: lastSessionBest(exercise.id, workouts),
      sourceKg,
      sourceCategory: inferCategory(sourceName, sourceExercise?.category),
      targetCategory: exercise.category,
    });
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/60">
      <div className="mx-auto flex h-full max-w-[480px] flex-col bg-background">
        <div className="px-4 screen-top">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">Replace</h2>
            <button type="button" className="shrink-0 font-semibold text-gym" onClick={onClose}>
              Close
            </button>
          </div>
          <p className="mt-1 text-sm text-faint">{sourceName}</p>
        </div>
        <div className="px-4 pt-3">
          <div className="flex items-center gap-2 rounded-xl bg-deep px-3">
            <Search className="size-4 text-faint" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search all exercises"
              aria-label="Search all exercises"
              className="h-11 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <p className="mt-3 text-sm text-faint">
            {query.trim()
              ? "Every exercise in the library."
              : "Similar movements. A weight from your log is used when you have one. Otherwise it is marked suggested."}
          </p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-8">
          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-faint">
              {query.trim() ? "No exercises match that search." : "No saved alternatives. Search the library."}
            </p>
          ) : (
            <ul>
              {rows.map((exercise) => {
                const advice = adviceFor(exercise);
                const weight =
                  advice == null
                    ? "No weight yet"
                    : advice.suggested
                      ? advice.kg > 0
                        ? `${formatKg(advice.kg)} kg suggested`
                        : "Bodyweight"
                      : formatSet(advice.kg, advice.reps ?? 0);
                return (
                  <li key={exercise.id} className="border-b border-border/70">
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 py-3 text-left"
                      onClick={() => onPick(exercise.id, advice ? advice.kg : null)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-medium">{exercise.name}</span>
                        <span className="block text-sm text-faint">
                          {exercise.bodyPart} · {exercise.category}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-sm text-faint">{weight}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
