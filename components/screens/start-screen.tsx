"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock, Plus, Search } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Overflow } from "@/components/overflow";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { formatRelative } from "@/lib/format";
import { activeWorkout, templateStamp } from "@/lib/logic";
import { resolveMuscles } from "@/lib/muscle-map";
import type { MuscleId } from "@/lib/muscles";
import type { BodyPart, Exercise, Template } from "@/lib/types";
import { BodyWeightCard } from "@/components/body-weight-card";
import { RestoreCoachButton } from "@/components/restore-templates";
import { ExportReminder } from "@/components/export-reminder";
import { LogRideButton } from "@/components/ride-dialog";
import { DEFAULT_BUDGET_MIN, budgetForTemplate, shiftEndFrom } from "@/lib/session-time";
import { useStore } from "@/lib/store";

export function StartScreen() {
  const router = useRouter();
  const logWeight = useSearchParams().get("logWeight") === "1";
  const { templates, workouts, exercises, settings, syncMessage, startEmpty, startFromTemplate, discardWorkout, duplicateTemplate, deleteTemplate } =
    useStore();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [pending, setPending] = useState<null | { kind: "empty" } | { kind: "template"; id: string }>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const active = activeWorkout(workouts);
  const [showArchived, setShowArchived] = useState(false);
  const archived = templates.filter((template) => template.archived).slice().sort((a, b) => a.name.localeCompare(b.name));

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ordered = templates.filter((template) => !template.archived).slice().sort((a, b) => a.position - b.position);
    if (!q) return ordered;
    return ordered.filter((template) => {
      if (template.name.toLowerCase().includes(q)) return true;
      return template.exercises.some((ex) => exercises.find((e) => e.id === ex.exerciseId)?.name.toLowerCase().includes(q));
    });
  }, [exercises, query, templates]);

  async function go(action: NonNullable<typeof pending> | { kind: "empty" } | { kind: "template"; id: string }) {
    const startedAt = Date.now();
    const shiftEndAt = settings.shiftEndDefault ? shiftEndFrom(startedAt, settings.shiftEndTime) : null;
    const id =
      action.kind === "empty"
        ? await startEmpty({ budgetMin: DEFAULT_BUDGET_MIN, shiftEndAt })
        : await startFromTemplate(action.id, {
            budgetMin: budgetForTemplate(templates.find((t) => t.id === action.id)?.name ?? ""),
            shiftEndAt,
          });
    router.push(`/workout?id=${id}`);
  }

  function begin(action: { kind: "empty" } | { kind: "template"; id: string }) {
    if (active) setPending(action);
    else void go(action);
  }

  return (
    <div className="min-h-dvh px-4 screen-top pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Start Workout</h1>
        <button
          type="button"
          aria-label={searching ? "Close search" : "Search templates"}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-card text-[#d2dae4]"
          onClick={() => {
            setSearching((open) => !open);
            setQuery("");
          }}
        >
          <Search className="size-4" />
        </button>
      </div>

      <BodyWeightCard key={logWeight ? "log-weight" : "body-weight"} startOpen={logWeight} />
      <ExportReminder />

      {searching ? (
        <Input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search templates"
          aria-label="Search templates"
          className="mt-4 h-11"
        />
      ) : null}

      {settings.lastSyncError ? (
        <p className="mt-4 rounded-[14px] bg-deep px-3 py-2 text-[12px] leading-4 text-[#a6acb8]">
          Sheet sync failed, and the log on this phone is unchanged. {settings.lastSyncError}
        </p>
      ) : syncMessage ? (
        <p className="mt-4 text-[12px] leading-4 text-[#a6acb8]">{syncMessage}</p>
      ) : null}

      {active ? (
        <button
          type="button"
          onClick={() => router.push(`/workout?id=${active.id}`)}
          className="mt-4 w-full rounded-[20px] bg-card px-4 py-3.5 text-left"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="card-title">{active.name}</div>
              <div className="mt-1 text-[12px] leading-4 text-[#a6acb8]">
                {active.exercises.reduce((n, ex) => n + ex.sets.filter((s) => s.completed).length, 0)} sets ticked
              </div>
            </div>
            <span className="text-[13px] font-semibold text-gym">Resume</span>
          </div>
        </button>
      ) : null}

      <section className="mt-4">
        <Button className="h-[46px] w-full rounded-[14px] text-[15px] font-semibold" onClick={() => begin({ kind: "empty" })}>
          Start an Empty Workout
        </Button>
        <LogRideButton subtle />
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title">My Templates ({visible.length})</h2>
          <button
            type="button"
            onClick={() => router.push("/template")}
            className="inline-flex h-7 items-center gap-1 rounded-full bg-card px-2.5 text-[13px] font-semibold text-gym"
          >
            <Plus className="size-3.5" /> Template
          </button>
        </div>
        {visible.length === 0 ? (
          <p className="mt-3 text-[12px] leading-4 text-[#a6acb8]">No templates yet. Add one, or pull them from the sheet.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3">
            {visible.map((template) => {
              const names = template.exercises
                .map((ex) => exercises.find((e) => e.id === ex.exerciseId)?.name)
                .filter(Boolean)
                .join(", ");
              const tag = templateMuscleTag(template, exercises);
              const stamp = templateStamp(template, workouts);
              return (
                <article key={template.id} className="relative flex min-h-[148px] flex-col rounded-[20px] bg-card p-3.5">
                  <button
                    type="button"
                    className="absolute inset-0 rounded-[20px]"
                    aria-label={`Preview ${template.name}`}
                    onClick={() => router.push(`/template/preview?id=${template.id}`)}
                  />
                  <div className="pointer-events-none relative z-10 flex items-start justify-between gap-1">
                    <h3 className="card-title">{template.name}</h3>
                    <div className="pointer-events-auto -mt-1 -mr-1">
                      <Overflow label={`${template.name} actions`}>
                        <DropdownMenuItem className="min-h-10 text-[15px]" onClick={() => router.push(`/template?id=${template.id}`)}>
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="min-h-10 text-[15px]"
                          onClick={() => void duplicateTemplate(template.id)}
                        >
                          Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="min-h-10 text-[15px]"
                          variant="destructive"
                          onClick={() => setRemoveId(template.id)}
                        >
                          Delete
                        </DropdownMenuItem>
                      </Overflow>
                    </div>
                  </div>
                  {tag ? (
                    <span className="pointer-events-none relative z-10 mt-2 inline-flex w-fit rounded-[10px] bg-deep px-2 py-0.5 text-[11px] text-[#c8ced8]">
                      {tag}
                    </span>
                  ) : null}
                  <p className="pointer-events-none relative z-10 mt-2 line-clamp-2 text-[12px] leading-4 text-[#a6acb8]">{names}</p>
                  {stamp ? (
                    <p className="pointer-events-none relative z-10 mt-auto flex items-center gap-1 pt-3 text-[11px] text-[#7c828e]">
                      <Clock className="size-3" />
                      {formatRelative(stamp)}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
        {archived.length > 0 ? (
          <div className="mt-5">
            <button type="button" className="text-sm font-semibold text-faint" onClick={() => setShowArchived((open) => !open)}>
              {showArchived ? "Hide archived" : `Archived (${archived.length})`}
            </button>
            {showArchived ? (
              <div className="mt-3 grid gap-2">
                {archived.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className="rounded-[20px] bg-card px-3 py-3 text-left"
                    onClick={() => router.push(`/template/preview?id=${template.id}`)}
                  >
                    <span className="font-semibold">{template.name}</span>
                    <span className="mt-1 block text-xs text-faint">Kept for history. Not in the current plan.</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <RestoreCoachButton className="mt-4 text-sm font-semibold text-faint" />
      </section>

      <ConfirmDialog
        open={pending !== null}
        title="Workout in progress"
        body={active ? `${active.name} is still open. Discard it and start this one?` : ""}
        confirmLabel="Discard and start"
        danger
        onClose={() => setPending(null)}
        onConfirm={() => {
          if (!pending || !active) return;
          const action = pending;
          void discardWorkout(active.id).then(() => go(action));
        }}
      />
      <ConfirmDialog
        open={removeId !== null}
        title="Delete template?"
        body="Past workouts stay. The template is removed from this phone and, on the next sync, from the sheet."
        confirmLabel="Delete"
        danger
        onClose={() => setRemoveId(null)}
        onConfirm={() => {
          if (removeId) void deleteTemplate(removeId);
        }}
      />
    </div>
  );
}

const GROUP_LABELS: Record<MuscleId, string> = {
  chest: "Chest",
  frontDelts: "Shoulders",
  sideDelts: "Shoulders",
  rearDelts: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  abs: "Core",
  traps: "Back",
  lats: "Back",
  lowerBack: "Back",
  quads: "Legs",
  hamstrings: "Legs",
  glutes: "Legs",
  calves: "Legs",
};

function templateMuscleTag(template: Template, exercises: Exercise[]): string {
  const counts = new Map<string, number>();
  for (const row of template.exercises) {
    const exercise = exercises.find((item) => item.id === row.exerciseId);
    if (!exercise) continue;
    const target = resolveMuscles(exercise.name, exercise.bodyPart as BodyPart);
    if (!target.primary) continue;
    const label = GROUP_LABELS[target.primary];
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 2)
    .map(([label]) => label)
    .join(" · ");
}
