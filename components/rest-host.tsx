"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { notifyRest, playRestDone, unlockAudio, vibrateAlert } from "@/lib/audio";
import { setDocumentTitle } from "@/lib/dom";
import { formatRest, formatElapsed } from "@/lib/format";
import { restRemaining, shiftRestEnd } from "@/lib/logic";
import { normalizePath } from "@/lib/paths";
import { useStore } from "@/lib/store";
import { acquireWakeLock, releaseWakeLock } from "@/lib/wake";
import { cn } from "cn";

export function RestHost() {
  const { workouts, exercises, settings, patchWorkout } = useStore();
  const path = normalizePath(usePathname() || "/");
  const hideTabs = path.startsWith("/workout") || path.startsWith("/template");
  const active = workouts.find((w) => w.finishedAt == null) ?? null;
  const activeId = active?.id ?? null;
  const rest = active?.rest ?? null;
  const [now, setNow] = useState(() => Date.now());
  const firedKey = useRef<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pointerdown", unlock);
    };
  }, []);

  useEffect(() => {
    if (!activeId || !settings.wakeLock) {
      void releaseWakeLock();
      return;
    }
    let stop = false;
    const kick = () => {
      if (!stop && document.visibilityState === "visible") void acquireWakeLock();
    };
    kick();
    document.addEventListener("visibilitychange", kick);
    return () => {
      stop = true;
      document.removeEventListener("visibilitychange", kick);
      void releaseWakeLock();
    };
  }, [activeId, settings.wakeLock]);

  useEffect(() => {
    if (!active?.rest) {
      setDocumentTitle("Reps");
      return;
    }
    const remaining = restRemaining(active.rest.endsAt, now);
    if (remaining > 0) {
      setDocumentTitle(`${formatRest(remaining)} · Rest`);
      return;
    }
    if (active.rest.fired) {
      setDocumentTitle("Rest finished · Reps");
      return;
    }
    const key = `${active.id}:${active.rest.endsAt}`;
    if (firedKey.current === key) return;
    firedKey.current = key;
    if (settings.sound) playRestDone();
    vibrateAlert();
    if (settings.notify) {
      const entry = active.exercises.find((ex) => ex.id === active.rest?.exerciseEntryId);
      const exerciseName = exercises.find((ex) => ex.id === entry?.exerciseId)?.name ?? "";
      void notifyRest(exerciseName);
    }
    void patchWorkout(active.id, (workout) =>
      workout.rest && !workout.rest.fired ? { ...workout, rest: { ...workout.rest, fired: true } } : workout,
    );
  }, [active, exercises, now, patchWorkout, settings.notify, settings.sound]);

  if (!active || !rest) return null;

  const entry = active.exercises.find((ex) => ex.id === rest.exerciseEntryId);
  const exerciseName = exercises.find((ex) => ex.id === entry?.exerciseId)?.name ?? "Next set";
  const remaining = restRemaining(rest.endsAt, now);
  const done = remaining <= 0 || rest.fired;

  function shift(delta: number) {
    if (!active) return;
    firedKey.current = null;
    void patchWorkout(active.id, (workout) => {
      if (!workout.rest) return workout;
      const at = Date.now();
      const endsAt = shiftRestEnd(workout.rest.endsAt, at, delta);
      return {
        ...workout,
        rest: {
          ...workout.rest,
          endsAt,
          durationS: Math.max(1, Math.round((endsAt - at) / 1000)),
          fired: false,
        },
      };
    });
  }

  return (
    <div
      className={cn(
        "fixed left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2",
        hideTabs ? "bottom-0" : "bottom-[calc(3.6rem+env(safe-area-inset-bottom))]",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2 border-t border-white/10 px-3 py-2.5",
          done ? "rest-flash bg-[#30d158] text-black" : "bg-card text-foreground",
          hideTabs && "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        )}
      >
        <button
          type="button"
          className={cn(
            "grid h-11 min-w-14 place-items-center rounded-xl text-sm font-semibold",
            done ? "bg-black/10" : "bg-deep",
          )}
          onClick={() => shift(-15)}
        >
          −15
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className={cn("tabular text-2xl font-semibold leading-none tracking-tight", !done && "text-gym")}>
            {done ? "0:00" : formatRest(remaining)}
          </div>
          <div className={cn("mt-1 truncate text-xs", done ? "text-black/70" : "text-faint")}>
            {done ? "Rest finished" : "Rest"} · {exerciseName}
          </div>
        </div>
        <button
          type="button"
          className={cn(
            "grid h-11 min-w-14 place-items-center rounded-xl text-sm font-semibold",
            done ? "bg-black/10" : "bg-deep",
          )}
          onClick={() => shift(15)}
        >
          +15
        </button>
        <button
          type="button"
          className={cn("h-11 rounded-xl px-3 text-sm font-semibold", done ? "text-black" : "text-gym")}
          onClick={() => void patchWorkout(active.id, (workout) => ({ ...workout, rest: null }))}
        >
          {done ? "OK" : "Skip"}
        </button>
      </div>
      {active && !hideTabs ? (
        <span className="sr-only">{formatElapsed(now - active.startedAt)}</span>
      ) : null}
    </div>
  );
}
