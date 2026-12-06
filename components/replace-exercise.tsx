"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { coachBaseline, lastLoggedBest, relatedExerciseIds, relatedHistoryFloorKg } from "@/lib/history";
import { filterExercises, lastSessionBest } from "@/lib/logic";
import { adviseReplacement, inferCategory, similarExerciseNames, workingWeightKg } from "@/lib/replace";
import { useStore } from "@/lib/store";
import {
  FEELER_HINT,
  STRAPS_NOTE,
  adviceLabel,
  adviseSwap,
  findSwapOption,
  findSwapSource,
  needsStraps,
  normaliseName,
  perUnitFor,
  type SwapAdvice,
  type SwapOption,
} from "@/lib/swaps";
import type { Exercise, WorkoutExercise } from "@/lib/types";

function sessionHas(exercises: Exercise[], name: string, ids: string[]): boolean {
  const wanted = normaliseName(name);
  return exercises.some((item) => normaliseName(item.name) === wanted && ids.includes(item.id));
}

export function ReplaceExerciseSheet({
  source,
  sourceName,
  onClose,
  onPick,
  sessionExerciseIds = [],
}: {
  source: WorkoutExercise;
  sourceName: string;
  onClose: () => void;
  onPick: (exerciseId: string, advisedKg: number | null) => void;
  /** Exercises already in this workout. */
  sessionExerciseIds?: string[];
}) {
  const { exercises, workouts } = useStore();
  const [query, setQuery] = useState("");
  const sourceExercise = exercises.find((item) => item.id === source.exerciseId) ?? null;
  const sourceRelated = relatedExerciseIds(source.exerciseId, exercises);
  const historyKg = lastLoggedBest(source.exerciseId, workouts, sourceRelated)?.kg ?? lastSessionBest(source.exerciseId, workouts)?.kg ?? 0;
  const sourceBaseline = sourceExercise ? coachBaseline(sourceExercise.name) : null;
  // Scale from what he actually lifted: ticked sets now, then his log, then Coach's baseline.
  // Untouched template prefills (such as the old 50 kg Incline Smith default) do not count.
  const sourceKg =
    workingWeightKg(source.sets.filter((set) => set.completed)) || historyKg || sourceBaseline?.kg || workingWeightKg(source.sets) || 0;

  const swapSource = useMemo(() => findSwapSource(sourceName), [sourceName]);

  // Coach's list when he has one for this lift, otherwise the generic groups.
  const similar = useMemo(() => {
    const byName = new Map(exercises.map((item) => [normaliseName(item.name), item]));
    if (swapSource) {
      return swapSource.options
        .filter((option) => !(option.onlyIfNotInSession && sessionHas(exercises, option.name, sessionExerciseIds)))
        .map((option) => ({ exercise: byName.get(normaliseName(option.name)) ?? null, option }))
        .filter(
          (row): row is { exercise: Exercise; option: SwapOption } =>
            row.exercise != null && row.exercise.id !== source.exerciseId,
        );
    }
    return similarExerciseNames(sourceName)
      .map((name) => exercises.find((item) => item.name === name))
      .filter((item): item is Exercise => item != null && item.id !== source.exerciseId)
      .map((exercise) => ({ exercise, option: null as SwapOption | null }));
  }, [exercises, source.exerciseId, sourceName, swapSource, sessionExerciseIds]);

  const searched = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return filterExercises(exercises, q, "Any", "Any")
      .filter((item) => item.id !== source.exerciseId)
      .map((exercise) => ({
        exercise,
        option: swapSource ? findSwapOption(swapSource, exercise.name) : null,
      }));
  }, [exercises, query, source.exerciseId, swapSource]);

  const rows = query.trim() ? searched : similar;

  function adviceFor(exercise: Exercise, option: SwapOption | null): SwapAdvice | null {
    const related = relatedExerciseIds(exercise.id, exercises);
    const history = lastLoggedBest(exercise.id, workouts, related) ?? lastSessionBest(exercise.id, workouts, related);
    const floor = relatedHistoryFloorKg({ id: exercise.id, name: exercise.name }, workouts, exercises);
    const targetBaseline = coachBaseline(exercise.name);
    if (option) {
      const basisName = option.basis ? normaliseName(option.basis.name) : null;
      const basisExercise = basisName ? exercises.find((item) => normaliseName(item.name) === basisName) : null;
      const basisRelated = basisExercise ? relatedExerciseIds(basisExercise.id, exercises) : [];
      return adviseSwap({
        option,
        history,
        sourceKg,
        basisKg: basisExercise ? (lastLoggedBest(basisExercise.id, workouts, basisRelated)?.kg ?? null) : null,
        sourceBaselineKg: swapSource?.sourceBaselineKg ?? sourceBaseline?.kg ?? null,
        targetBaselineKg: targetBaseline?.kg ?? null,
        relatedFloorKg: floor,
      });
    }
    if (history) {
      return { kg: history.kg, reps: history.reps, suggested: false };
    }
    const generic = adviseReplacement({
      history: null,
      sourceKg,
      sourceCategory: inferCategory(sourceName, sourceExercise?.category),
      targetCategory: exercise.category,
    });
    if (generic && generic.suggested && floor > 0 && generic.kg < floor) {
      return { ...generic, kg: floor };
    }
    if (generic) return generic;
    if (targetBaseline) return { kg: targetBaseline.kg, reps: null, suggested: false, baseline: true };
    if (floor > 0) return { kg: floor, reps: null, suggested: true };
    return null;
  }

  const hasSuggested = rows.some(({ exercise, option }) => adviceFor(exercise, option)?.suggested);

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
              : swapSource
                ? "Coach's swaps, best first. A weight from your log is used when you have one. Otherwise it is marked suggested."
                : "Similar movements. A weight from your log is used when you have one. Otherwise it is marked suggested."}
          </p>
          {hasSuggested ? <p className="mt-1 text-sm text-faint">{FEELER_HINT}</p> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-8">
          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-faint">
              {query.trim() ? "No exercises match that search." : "No saved alternatives. Search the library."}
            </p>
          ) : (
            <ul>
              {rows.map(({ exercise, option }) => {
                const advice = adviceFor(exercise, option);
                const weight = adviceLabel(advice, perUnitFor(exercise.name, option));
                const prefill = advice == null || advice.startLight ? null : advice.kg;
                const details = [option?.reps, option?.note, needsStraps(sourceName, exercise.name, swapSource) ? STRAPS_NOTE : null]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={exercise.id} className="border-b border-border/70">
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 py-3 text-left"
                      onClick={() => onPick(exercise.id, prefill)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-medium">{exercise.name}</span>
                        <span className="block text-sm text-faint">
                          {exercise.bodyPart} · {exercise.category}
                        </span>
                        {details ? <span className="block text-sm text-faint">{details}</span> : null}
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
