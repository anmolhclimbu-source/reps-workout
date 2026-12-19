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
      <div className="flex h-10 items-center justify-end">
        <button
          type="button"
          aria-label={searching ? "Close search" : "Search templates"}
          className="grid size-10 place-items-center text-gym"
          onClick={() => {
            setSearching((open) => !open);
            setQuery("");
          }}
        >
          <Search className="size-6" />
        </button>
      </div>
      <h1 className="text-[34px] leading-none font-bold tracking-tight">Start Workout</h1>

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
        <p className="mt-4 rounded-xl bg-deep px-3 py-2 text-sm leading-5 text-muted-foreground">
          Sheet sync failed, and the log on this phone is unchanged. {settings.lastSyncError}
        </p>
      ) : syncMessage ? (
        <p className="mt-4 text-sm text-faint">{syncMessage}</p>
      ) : null}

      <section className="mt-6">
        <h2 className="text-[22px] font-semibold tracking-tight">Workout in progress</h2>
        {active ? (
          <button
            type="button"
            onClick={() => router.push(`/workout?id=${active.id}`)}
            className="mt-3 w-full rounded-2xl bg-card p-4 text-left"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-lg font-semibold">{active.name}</div>
                <div className="mt-1 text-sm text-faint">
                  {active.exercises.reduce((n, ex) => n + ex.sets.filter((s) => s.completed).length, 0)} sets ticked
                </div>
              </div>
              <span className="font-semibold text-gym">Resume</span>
            </div>
          </button>
        ) : (
          <p className="mt-1 text-sm leading-5 text-faint">An in-progress session shows up here.</p>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-[22px] font-semibold tracking-tight">Quick Start</h2>
        <Button className="mt-3 h-[52px] w-full rounded-xl text-[17px] font-semibold" onClick={() => begin({ kind: "empty" })}>
          Start an Empty Workout
        </Button>
        <LogRideButton className="mt-2" />
      </section>

      <section className="mt-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[22px] font-semibold tracking-tight">Templates</h2>
          <button
            type="button"
            onClick={() => router.push("/template")}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-gym-dim px-3 text-sm font-semibold text-gym"
          >
            <Plus className="size-4" /> Template
          </button>
        </div>
        <h3 className="mt-4 text-[17px] font-semibold">My Templates ({visible.length})</h3>
        {visible.length === 0 ? (
          <p className="mt-3 text-sm text-faint">No templates yet. Add one, or pull them from the sheet.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3">
            {visible.map((template) => {
              const names = template.exercises
                .map((ex) => exercises.find((e) => e.id === ex.exerciseId)?.name)
                .filter(Boolean)
                .join(", ");
              return (
                <article key={template.id} className="relative flex min-h-[158px] flex-col rounded-2xl bg-card p-3.5">
                  <button
                    type="button"
                    className="absolute inset-0 rounded-2xl"
                    aria-label={`Preview ${template.name}`}
                    onClick={() => router.push(`/template/preview?id=${template.id}`)}
                  />
                  <div className="pointer-events-none relative z-10 flex items-start justify-between gap-1">
                    <h3 className="text-[17px] leading-tight font-semibold">{template.name}</h3>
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
                  <p className="pointer-events-none relative z-10 mt-1 line-clamp-3 text-sm leading-5 text-muted-foreground">{names}</p>
                  <p className="pointer-events-none relative z-10 mt-auto flex items-center gap-1 pt-3 text-xs text-faint">
                    <Clock className="size-3.5" />
                    {formatRelative(templateStamp(template, workouts))}
                  </p>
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
                    className="rounded-xl bg-card px-3 py-3 text-left"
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
