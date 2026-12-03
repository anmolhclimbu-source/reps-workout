"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronsUp, ChevronUp, Plus, Trash2 } from "lucide-react";
import { ExerciseBrowser } from "@/components/exercise-browser";
import { NumField } from "@/components/num-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { moveItem, moveItemTo, newId, repsLabel, repsLowerBound } from "@/lib/logic";
import { useStore } from "@/lib/store";
import type { Template, TemplateExercise } from "@/lib/types";

export function TemplateScreen() {
  const params = useSearchParams();
  const id = params.get("id");
  const { templates } = useStore();
  const existing = templates.find((template) => template.id === id) ?? null;

  if (id && !existing) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <Link href="/" className="text-gym">
          Template not found
        </Link>
      </div>
    );
  }

  return <TemplateEditor key={existing?.id ?? "new"} initial={existing} position={templates.length} />;
}

function TemplateEditor({ initial, position }: { initial: Template | null; position: number }) {
  const router = useRouter();
  const { exercises, saveTemplate } = useStore();
  const [draft, setDraft] = useState<Template>(() =>
    initial
      ? structuredClone(initial)
      : {
          id: newId(),
          name: "",
          createdAt: Date.now(),
          updatedAt: Date.now(),
          position,
          exercises: [],
        },
  );
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateExercise(index: number, patch: Partial<TemplateExercise>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            exercises: current.exercises.map((exercise, i) => (i === index ? { ...exercise, ...patch } : exercise)),
          }
        : current,
    );
  }

  return (
    <div className="min-h-dvh px-4 screen-top pb-28">
      <div className="flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-1 text-gym">
          <ChevronLeft className="size-5" /> Back
        </Link>
        <button
          type="button"
          className="font-semibold text-gym"
          onClick={() => {
            if (!draft.name.trim()) {
              setError("Name the template.");
              return;
            }
            if (draft.exercises.length === 0) {
              setError("Add at least one exercise.");
              return;
            }
            const saved = { ...draft, name: draft.name.trim(), updatedAt: Date.now() };
            void saveTemplate(saved)
              .then(() => router.push("/"))
              .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not save."));
          }}
        >
          Save
        </button>
      </div>
      <h1 className="mt-3 text-[32px] font-bold tracking-tight">{initial ? "Edit template" : "New template"}</h1>
      <Input
        aria-label="Template name"
        value={draft.name}
        placeholder="Push Day"
        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        className="mt-4 h-12 text-lg font-semibold"
      />
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      <div className="mt-4 grid gap-3">
        {draft.exercises.map((exercise, index) => {
          const name = exercises.find((item) => item.id === exercise.exerciseId)?.name ?? "Exercise";
          return (
            <section key={exercise.id} className="rounded-2xl border border-border bg-card p-3.5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-[16px] font-semibold">{name}</h2>
                <div className="flex">
                  <button
                    type="button"
                    aria-label="Move to top"
                    disabled={index === 0}
                    className="grid size-9 place-items-center disabled:opacity-30"
                    onClick={() => setDraft({ ...draft, exercises: moveItemTo(draft.exercises, index, 0) })}
                  >
                    <ChevronsUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={index === 0}
                    className="grid size-9 place-items-center disabled:opacity-30"
                    onClick={() => setDraft({ ...draft, exercises: moveItem(draft.exercises, index, -1) })}
                  >
                    <ChevronUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={index === draft.exercises.length - 1}
                    className="grid size-9 place-items-center disabled:opacity-30"
                    onClick={() => setDraft({ ...draft, exercises: moveItem(draft.exercises, index, 1) })}
                  >
                    <ChevronDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove exercise"
                    className="grid size-9 place-items-center text-destructive"
                    onClick={() => setDraft({ ...draft, exercises: draft.exercises.filter((row) => row.id !== exercise.id) })}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2">
                <Field label="Sets">
                  <NumField label="Sets" value={exercise.sets} onChange={(sets) => updateExercise(index, { sets: Math.max(1, Math.round(sets)) })} />
                </Field>
                <Field label="Reps">
                  <Input
                    aria-label="Reps"
                    value={repsLabel(exercise)}
                    onChange={(event) => {
                      const repsTarget = event.target.value;
                      updateExercise(index, { repsTarget, reps: repsLowerBound(repsTarget) });
                    }}
                    className="h-11 rounded-lg border-0 bg-input px-1 text-center text-base font-semibold"
                  />
                </Field>
                <Field label="kg">
                  <NumField label="Kilograms" decimal value={exercise.weightKg} onChange={(weightKg) => updateExercise(index, { weightKg })} />
                </Field>
                <Field label="Rest s">
                  <NumField label="Rest seconds" value={exercise.restS} onChange={(restS) => updateExercise(index, { restS: Math.max(0, Math.round(restS)) })} />
                </Field>
              </div>
              <Textarea
                aria-label="Notes"
                value={exercise.notes}
                placeholder="Notes"
                className="mt-2 min-h-12"
                onChange={(event) => updateExercise(index, { notes: event.target.value })}
              />
            </section>
          );
        })}
      </div>
      <Button variant="secondary" className="mt-4 h-12 w-full text-base font-semibold" onClick={() => setPicker(true)}>
        <Plus className="size-4" /> Add exercise
      </Button>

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
                  const row: TemplateExercise = {
                    id: newId(),
                    exerciseId,
                    sets: 3,
                    reps: 8,
                    weightKg: 0,
                    restS: 90,
                    notes: "",
                  };
                  setDraft({ ...draft, exercises: [...draft.exercises, row] });
                  setPicker(false);
                }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-center text-[11px] font-semibold tracking-wide text-faint">
      {label}
      {children}
    </label>
  );
}
