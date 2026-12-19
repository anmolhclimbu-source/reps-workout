"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BodyFigure } from "@/components/body-figure";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildActivity } from "@/lib/activity";
import { formatDay } from "@/lib/format";
import {
  FOCUS_COLORS,
  MUSCLE_LABELS,
  MUSCLE_ORDER,
  MUSCLE_VIEW,
  RANK_COLORS,
  RANK_TIERS,
  RANK_TIER_LABELS,
  focusFill,
  type FocusStatus,
  type MuscleId,
} from "@/lib/muscles";
import { buildRankReport } from "@/lib/ranks";
import { buildStreak, type DayKind } from "@/lib/streak";
import { useStore } from "@/lib/store";
import { cn } from "cn";

const STATUS_ORDER: FocusStatus[] = ["needs-focus", "fading", "fresh", "active"];

export function ProgressPanel() {
  const { workouts, exercises, bodyWeights } = useStore();
  const [now] = useState(() => Date.now());
  const [mode, setMode] = useState<"activity" | "ranks">("activity");
  const [side, setSide] = useState<"front" | "back">("front");
  const [selected, setSelected] = useState<MuscleId | null>(null);
  const [open, setOpen] = useState(false);

  const activity = useMemo(() => buildActivity(workouts, exercises, now), [workouts, exercises, now]);
  const ranks = useMemo(
    () => buildRankReport(workouts, exercises, bodyWeights, now),
    [workouts, exercises, bodyWeights, now],
  );
  const streak = useMemo(() => buildStreak(workouts, now), [workouts, now]);

  function colorFor(id: MuscleId): string {
    if (mode === "ranks") {
      const rank = ranks.muscles[id].rank;
      return rank ? RANK_COLORS[rank.tier] : FOCUS_COLORS["needs-focus"];
    }
    const muscle = activity.byMuscle[id];
    return focusFill(muscle.status, muscle.weighted14);
  }

  function glowFor(id: MuscleId): boolean {
    return mode === "activity" && activity.byMuscle[id].status === "active";
  }

  function openMuscle(id: MuscleId) {
    setSelected(id);
    const view = MUSCLE_VIEW[id];
    if (view !== "both") setSide(view);
    setOpen(true);
  }

  const list = MUSCLE_ORDER.slice().sort((a, b) => {
    if (mode === "ranks") {
      const ar = ranks.muscles[a].rank?.index ?? -1;
      const br = ranks.muscles[b].rank?.index ?? -1;
      if (ar !== br) return br - ar;
    } else {
      const as = STATUS_ORDER.indexOf(activity.byMuscle[a].status);
      const bs = STATUS_ORDER.indexOf(activity.byMuscle[b].status);
      if (as !== bs) return as - bs;
      const ad = activity.byMuscle[a].daysAgo ?? 999;
      const bd = activity.byMuscle[b].daysAgo ?? 999;
      if (ad !== bd) return bd - ad;
    }
    return MUSCLE_LABELS[a].localeCompare(MUSCLE_LABELS[b]);
  });

  const topLifts = ranks.lifts.filter((lift) => lift.rank).slice(0, 5);
  const selectedActivity = selected ? activity.byMuscle[selected] : null;
  const selectedRank = selected ? ranks.muscles[selected] : null;

  return (
    <div className="mt-5 min-w-0" data-testid="progress-panel">
      <section className="rounded-2xl bg-card p-4" aria-label="Streak" data-testid="streak-card">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold tracking-wide text-faint">STREAK</div>
            <div className={cn("mt-1 text-4xl font-semibold tabular tracking-tight", streak.current > 0 && "text-gym")}>{streak.current}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-faint">Longest</div>
            <div className="text-xl font-semibold tabular">{streak.longest}</div>
          </div>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{streak.message}</p>
        <p className="mt-1 text-xs text-faint">Gym sessions and rides count. Two rest days in a row keep it.</p>
        <div
          className="mt-3 grid w-full grid-flow-col grid-rows-7 gap-[3px]"
          style={{ gridAutoColumns: "minmax(0, 1fr)" }}
          role="img"
          aria-label="Workout calendar, last 20 weeks"
        >
          {streak.weeks.flat().map((day) => (
            <span
              key={day.ts}
              className={cn("aspect-square min-w-0 rounded-[3px]", day.today && "ring-1 ring-white/70")}
              style={{ background: dayColor(day.kind, day.future) }}
            />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-faint">
          <Legend swatch="#2f9bf2" label="Gym" />
          <Legend swatch="#3ddc97" label="Ride" />
          <Legend swatch="#2c2c2e" label="Rest" />
        </div>
      </section>

      <section className="mt-4 min-w-0" aria-label="Muscles">
        <h2 className="text-[22px] font-semibold tracking-tight">Muscles</h2>
        <div className="mt-3 grid grid-cols-2 rounded-full bg-deep p-1" role="tablist" aria-label="Body map mode">
          <ModeButton active={mode === "activity"} onClick={() => setMode("activity")}>
            Activity
          </ModeButton>
          <ModeButton active={mode === "ranks"} onClick={() => setMode("ranks")}>
            Ranks
          </ModeButton>
        </div>
        {ranks.fallbackBodyKg ? (
          <p className="mt-2 text-xs leading-5 text-faint">
            Ranks use 75 kg until you{" "}
            <Link href="/?logWeight=1" className="font-semibold text-gym">
              log body weight
            </Link>
            .
          </p>
        ) : null}

        {mode === "activity" ? (
          <>
            <div className="mt-3 flex flex-wrap gap-2">
              <Pill className="bg-[#3ddc97]/15 text-[#b6f5d8]">{activity.active} active</Pill>
              <Pill className="bg-[#f0a04b]/15 text-[#ffd7a8]">{activity.fresh} fresh / ready</Pill>
              <Pill className="bg-white/5 text-faint">{activity.fading + activity.needsFocus} fading — needs focus</Pill>
            </div>
            <p className="mt-2 text-xs leading-5 text-faint">
              Colour fades when you stop training a muscle. Bright is the last 2 days, warm is 3–6, dull is 7–13, grey is 14 or more, or never.
            </p>
          </>
        ) : (
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5" data-testid="rank-legend">
            {RANK_TIERS.map((tier) => (
              <span key={tier} className="inline-flex items-center gap-1.5 text-[11px] text-faint">
                <span className="size-2.5 rounded-full" style={{ background: RANK_COLORS[tier] }} />
                {RANK_TIER_LABELS[tier]}
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 rounded-2xl bg-card px-2 py-3" data-testid="body-map">
          <div className="mx-auto grid w-full max-w-[240px] grid-cols-2 rounded-full bg-deep p-1" role="tablist" aria-label="Body side">
            <ModeButton active={side === "front"} onClick={() => setSide("front")}>
              Front
            </ModeButton>
            <ModeButton active={side === "back"} onClick={() => setSide("back")}>
              Back
            </ModeButton>
          </div>
          <div className="mt-2 flex justify-center">
            <BodyFigure side={side} colorFor={colorFor} glowFor={glowFor} selected={selected} onSelect={openMuscle} />
          </div>
          {mode === "activity" ? (
            <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-faint">
              <Legend swatch={FOCUS_COLORS.active} label="Active" />
              <Legend swatch={FOCUS_COLORS.fresh} label="Fresh" />
              <Legend swatch={FOCUS_COLORS.fading} label="Fading" />
              <Legend swatch={FOCUS_COLORS["needs-focus"]} label="Needs focus" />
            </div>
          ) : (
            <p className="mt-1 text-center text-[11px] text-faint">Coloured by strength rank. Grey is unranked.</p>
          )}
        </div>

        <ul className="mt-2 grid">
          {list.map((id) => {
            const muscle = activity.byMuscle[id];
            const rank = ranks.muscles[id];
            const color = colorFor(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => openMuscle(id)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-1 py-2 text-left"
                >
                  <span
                    className="size-3 shrink-0 rounded-full"
                    style={{ background: color, boxShadow: glowFor(id) ? `0 0 8px ${color}` : undefined }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{MUSCLE_LABELS[id]}</span>
                    <span className="block truncate text-xs text-faint">
                      {mode === "activity" ? muscle.daysLabel : (rank.exerciseName ?? "No lifts yet")}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-medium",
                      mode === "activity" && (muscle.status === "needs-focus" || muscle.status === "fading") && "text-faint",
                    )}
                    style={
                      mode === "ranks" && rank.rank
                        ? { color: RANK_COLORS[rank.rank.tier] }
                        : mode === "activity" && (muscle.status === "active" || muscle.status === "fresh")
                          ? { color: FOCUS_COLORS[muscle.status] }
                          : undefined
                    }
                  >
                    {mode === "activity" ? muscle.statusLabel : (rank.rank?.label ?? "Unranked")}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {mode === "ranks" ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Strongest lifts</h3>
            {topLifts.length === 0 ? (
              <p className="mt-1 text-sm text-faint">Finish a workout and your best sets show up here.</p>
            ) : (
              <ul className="mt-2 grid gap-2">
                {topLifts.map((lift) => (
                  <li key={lift.exerciseId} className="flex items-center justify-between gap-3 rounded-xl bg-card px-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{lift.name}</span>
                      <span className="text-xs text-faint">
                        {lift.bestKg > 0 ? `${lift.bestKg} kg × ${lift.bestReps}` : `${lift.bestReps} reps`}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold" style={{ color: RANK_COLORS[lift.rank!.tier] }}>
                      {lift.rank!.label}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-auto bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-h-[78dvh] translate-y-0 overflow-y-auto rounded-b-3xl pb-4">
          {selectedActivity && selectedRank ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-2xl">{selectedActivity.label}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-wrap gap-2">
                <Pill className="bg-white/10 text-foreground">{selectedActivity.statusLabel}</Pill>
                <Pill className="bg-white/10 text-foreground">{selectedRank.rank?.label ?? "Unranked"}</Pill>
              </div>
              <dl className="grid gap-3 text-sm">
                <div>
                  <dt className="text-xs text-faint">Last trained</dt>
                  <dd className="mt-0.5 font-medium">
                    {selectedActivity.lastAt
                      ? `${formatDay(selectedActivity.lastAt)} · ${selectedActivity.daysLabel}`
                      : "Never trained"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-faint">Recent sets</dt>
                  <dd className="mt-0.5 font-medium">
                    {selectedActivity.sets7} in the last 7 days · {selectedActivity.sets14} in 14 days
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-faint">Next rank</dt>
                  <dd className="mt-0.5 font-medium">
                    {selectedRank.rank && !selectedRank.next
                      ? "Top rank"
                      : (selectedRank.nextText ?? "Log a working set")}
                  </dd>
                </div>
              </dl>
              <div>
                <h3 className="text-xs text-faint">Recent exercises</h3>
                {selectedActivity.recent.length === 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground">Nothing logged for this muscle yet.</p>
                ) : (
                  <ul className="mt-2 grid gap-2">
                    {selectedActivity.recent.map((hit) => {
                      const lift = ranks.lifts.find((item) => item.exerciseId === hit.exerciseId);
                      return (
                        <li key={hit.exerciseId} className="flex items-center justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{hit.name}</span>
                            <span className="text-xs text-faint">{formatDay(hit.at)}</span>
                          </span>
                          {lift?.rank ? (
                            <span className="shrink-0 text-xs font-semibold" style={{ color: RANK_COLORS[lift.rank.tier] }}>
                              {lift.rank.label}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function dayColor(kind: DayKind | null, future: boolean): string {
  if (future) return "transparent";
  if (kind === "both") return "linear-gradient(135deg, #2f9bf2 50%, #3ddc97 50%)";
  if (kind === "gym") return "#2f9bf2";
  if (kind === "ride") return "#3ddc97";
  return "#2c2c2e";
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-[2px]" style={{ background: swatch }} />
      {label}
    </span>
  );
}

function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-semibold", className)}>{children}</span>;
}

function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn("h-9 rounded-full text-sm font-semibold", active ? "bg-card text-white" : "text-faint")}
    >
      {children}
    </button>
  );
}
