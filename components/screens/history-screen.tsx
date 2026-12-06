"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bike, Calendar, ChevronLeft, ChevronRight, Clock, ExternalLink, Flame, Trophy, Weight } from "lucide-react";
import { LogRideButton } from "@/components/ride-dialog";
import { formatKm, formatMovingShort } from "@/lib/ride";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Overflow } from "@/components/overflow";
import { ShareWorkoutButton } from "@/components/share-workout";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { formatDay, formatDurationMs, formatMonthLabel, formatSet, formatVolume } from "@/lib/format";
import { bestSet, groupWorkoutsByMonth, isWarmup, prExerciseIds, workoutVolume } from "@/lib/logic";
import { useStore } from "@/lib/store";
import { cn } from "cn";

export function HistoryScreen() {
  const router = useRouter();
  const { workouts, exercises, deleteWorkout, saveTemplateFromWorkout } = useStore();
  const groups = useMemo(() => groupWorkoutsByMonth(workouts), [workouts]);
  const [calendar, setCalendar] = useState(false);
  const [cursor, setCursor] = useState(() => new Date(groups[0]?.labelTs ?? Date.now()));
  const [day, setDay] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);

  const shown = groups
    .map((group) => ({
      ...group,
      workouts: group.workouts.filter((workout) => {
        if (!day) return true;
        const date = new Date(workout.startedAt);
        const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
        return key === day;
      }),
    }))
    .filter((group) => group.workouts.length > 0);

  return (
    <div className="min-h-dvh px-4 screen-top pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="flex h-10 items-center justify-end">
        <button type="button" className="text-base font-semibold text-gym" onClick={() => setCalendar((open) => !open)}>
          {calendar ? "List" : "Calendar"}
        </button>
      </div>
      <h1 className="text-[34px] leading-none font-bold tracking-tight">History</h1>
      <LogRideButton className="mt-4 h-11 text-[15px]" />

      {calendar ? (
        <MonthGrid
          cursor={cursor}
          workouts={workouts.filter((w) => w.finishedAt != null).map((w) => w.startedAt)}
          selected={day}
          onShift={(delta) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1))}
          onPick={(key) => {
            setDay((current) => (current === key ? null : key));
            setCalendar(false);
          }}
        />
      ) : null}

      {day ? (
        <button type="button" className="mt-4 text-sm font-semibold text-gym" onClick={() => setDay(null)}>
          Show every month
        </button>
      ) : null}

      {shown.length === 0 ? (
        <p className="mt-10 text-center text-sm leading-6 text-faint">
          No workouts yet. Finish one from Start, or log a ride, and it will land here.
        </p>
      ) : (
        shown.map((group) => (
          <section key={group.key} className="mt-6">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-faint">{formatMonthLabel(group.labelTs)}</h2>
            <div className="mt-3 grid gap-3">
              {group.workouts.map((workout) => {
                if (workout.ride) {
                  const ride = workout.ride;
                  return (
                    <article key={workout.id} className="relative rounded-2xl border border-border bg-card p-4">
                      <Link href={`/history/detail?id=${workout.id}`} className="absolute inset-0 rounded-2xl" aria-label={workout.name} />
                      <div className="pointer-events-none relative z-10 flex items-start justify-between gap-2">
                        <h3 className="inline-flex items-center gap-2 text-[17px] font-semibold">
                          <Bike className="size-4 text-gym" /> {workout.name}
                        </h3>
                        <div className="pointer-events-auto -mt-1 -mr-1 flex items-center">
                          <ShareWorkoutButton workout={workout} nameOf={() => ""} className="h-9 px-2 text-sm" />
                          <Overflow label={`${workout.name} actions`}>
                            <DropdownMenuItem className="min-h-10" onClick={() => router.push(`/history/detail?id=${workout.id}`)}>
                              Open
                            </DropdownMenuItem>
                            {ride.stravaUrl ? (
                              <DropdownMenuItem className="min-h-10" onClick={() => window.open(ride.stravaUrl, "_blank", "noopener")}>
                                Open in Strava
                              </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuItem className="min-h-10" variant="destructive" onClick={() => setRemoveId(workout.id)}>
                              Delete
                            </DropdownMenuItem>
                          </Overflow>
                        </div>
                      </div>
                      <p className="pointer-events-none relative z-10 mt-1 text-sm text-muted-foreground">{formatDay(workout.startedAt)}</p>
                      <div className="pointer-events-none relative z-10 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span>{formatKm(ride.distanceKm)} km</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" />
                          {formatMovingShort(ride.movingS)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Flame className="size-3.5" />
                          {ride.kcal} kcal
                        </span>
                        {ride.stravaUrl ? (
                          <span className="inline-flex items-center gap-1 text-gym">
                            <ExternalLink className="size-3.5" /> Strava
                          </span>
                        ) : null}
                        {ride.track ? <span>Map</span> : null}
                      </div>
                    </article>
                  );
                }
                const prs = prExerciseIds(workout, workouts);
                return (
                  <article key={workout.id} className="relative rounded-2xl border border-border bg-card p-4">
                    <Link href={`/history/detail?id=${workout.id}`} className="absolute inset-0 rounded-2xl" aria-label={workout.name} />
                    <div className="pointer-events-none relative z-10 flex items-start justify-between gap-2">
                      <h3 className="text-[17px] font-semibold">{workout.name}</h3>
                      <div className="pointer-events-auto -mt-1 -mr-1 flex items-center">
                        <ShareWorkoutButton
                          workout={workout}
                          nameOf={(id) => exercises.find((item) => item.id === id)?.name ?? "Exercise"}
                          className="h-9 px-2 text-sm"
                        />
                        <Overflow label={`${workout.name} actions`}>
                          <DropdownMenuItem className="min-h-10" onClick={() => router.push(`/history/detail?id=${workout.id}`)}>
                            Open
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="min-h-10"
                            onClick={() => void saveTemplateFromWorkout(workout.id).then((id) => router.push(`/template?id=${id}`))}
                          >
                            Save as template
                          </DropdownMenuItem>
                          <DropdownMenuItem className="min-h-10" variant="destructive" onClick={() => setRemoveId(workout.id)}>
                            Delete
                          </DropdownMenuItem>
                        </Overflow>
                      </div>
                    </div>
                    <p className="pointer-events-none relative z-10 mt-1 text-sm text-muted-foreground">{formatDay(workout.startedAt)}</p>
                    <div className="pointer-events-none relative z-10 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {formatDurationMs((workout.finishedAt ?? workout.startedAt) - workout.startedAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Weight className="size-3.5" />
                        {formatVolume(workoutVolume(workout))}
                      </span>
                      {prs.length > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="size-3.5" />
                          {prs.length} PR{prs.length === 1 ? "" : "s"}
                        </span>
                      ) : null}
                    </div>
                    <div className="pointer-events-none relative z-10 mt-3">
                      <div className="flex text-sm font-semibold">
                        <span className="flex-1">Exercise</span>
                        <span>Best Set</span>
                      </div>
                      <ul className="mt-1 grid gap-1">
                        {workout.exercises.map((exercise) => {
                          const name = exercises.find((item) => item.id === exercise.exerciseId)?.name ?? "Exercise";
                          const top = bestSet(exercise.sets);
                          const count = exercise.sets.filter((set) => set.completed && !isWarmup(set)).length;
                          if (!top || count === 0) return null;
                          return (
                            <li key={exercise.id} className="flex items-baseline gap-3 text-sm">
                              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                                <span className="text-foreground">{count} × </span>
                                {name}
                              </span>
                              <span className="shrink-0">{formatSet(top.kg, top.reps)}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}

      <ConfirmDialog
        open={removeId !== null}
        title={workouts.find((w) => w.id === removeId)?.ride ? "Delete this ride?" : "Delete this workout?"}
        body="It is removed from this phone. A copy already sent to the sheet stays there until you delete those rows."
        confirmLabel="Delete"
        danger
        onClose={() => setRemoveId(null)}
        onConfirm={() => {
          if (removeId) void deleteWorkout(removeId);
        }}
      />
    </div>
  );
}

function MonthGrid({
  cursor,
  workouts,
  selected,
  onShift,
  onPick,
}: {
  cursor: Date;
  workouts: number[];
  selected: string | null;
  onShift: (delta: number) => void;
  onPick: (key: string) => void;
}) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const pad = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const marks = new Set(
    workouts
      .filter((ts) => {
        const date = new Date(ts);
        return date.getFullYear() === year && date.getMonth() === month;
      })
      .map((ts) => new Date(ts).getDate()),
  );
  return (
    <div className="mt-4 rounded-2xl border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => onShift(-1)} className="grid size-9 place-items-center">
          <ChevronLeft />
        </button>
        <div className="inline-flex items-center gap-2 text-sm font-semibold">
          <Calendar className="size-4 text-gym" />
          {formatMonthLabel(cursor.getTime())}
        </div>
        <button type="button" aria-label="Next month" onClick={() => onShift(1)} className="grid size-9 place-items-center">
          <ChevronRight />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[11px] text-faint">
        {["M", "T", "W", "T", "F", "S", "S"].map((label, index) => (
          <div key={`${label}${index}`}>{label}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-y-1 text-center">
        {Array.from({ length: pad }, (_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = i + 1;
          const key = `${year}-${month}-${date}`;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onPick(key)}
              className={cn("mx-auto grid size-9 place-items-center rounded-full text-sm", selected === key && "bg-gym text-white")}
            >
              <span className="relative">
                {date}
                {marks.has(date) ? <span className="absolute -bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-gym" /> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
