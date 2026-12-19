"use client";

import Link from "next/link";
import { formatDay, formatSet, formatVolume } from "@/lib/format";
import { periodStats, recentPrs } from "@/lib/logic";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { BarChart } from "@/components/charts";
import { ProgressPanel } from "@/components/progress-panel";
import { sessionsInWindow, weeklyStats, windowMessage } from "@/lib/stats";
import { cn } from "cn";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function dayMonth(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}
function compactKg(v: number): string {
  if (v >= 1000) return `${Math.round(v / 100) / 10}t`;
  return `${Math.round(v)}`;
}

export function ProfileScreen() {
  const { workouts, exercises } = useStore();
  const [now] = useState(() => Date.now());
  const stats = periodStats(workouts, now);
  const prs = recentPrs(workouts, 8);
  const win = sessionsInWindow(workouts, now);
  const weeks = weeklyStats(workouts, now, 12);

  return (
    <div className="min-h-dvh px-4 screen-top pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="flex h-10 items-center justify-end">
        <Link href="/settings" className="text-base font-semibold text-gym">
          Settings
        </Link>
      </div>
      <h1 className="text-[34px] leading-none font-bold tracking-tight">Profile</h1>
      <p className="mt-2 text-sm text-faint">Your log lives on this phone. Kilograms only.</p>
      <ProgressPanel />
      <section className="mt-5 rounded-2xl bg-card p-4" aria-label="Sessions in the last 8 days">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15px] font-semibold">Last 8 days</h2>
          <span className="text-xs text-faint">
            {dayMonth(win.windowStart)} – today
          </span>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span className="text-3xl font-semibold tabular tracking-tight">
            {win.count}
            <span className="text-lg font-semibold text-faint"> / {win.target}</span>
          </span>
          <div className="flex gap-1.5" aria-hidden>
            {Array.from({ length: Math.max(win.target, win.count) }, (_, i) => (
              <span key={i} className={cn("size-3.5 rounded-full", i < win.count ? "bg-gym-fill" : "bg-deep")} />
            ))}
          </div>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{windowMessage(win)}</p>
        {win.sessions.length ? (
          <p className="mt-1 text-xs text-faint">{win.sessions.map((ts) => `${DAY_NAMES[new Date(ts).getDay()]} ${new Date(ts).getDate()}`).join(" · ")}</p>
        ) : null}
      </section>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Workouts" value={String(stats.workouts)} />
        <Stat label="Last 30 days" value={String(stats.recentWorkouts)} />
        <Stat label="30-day volume" value={formatVolume(stats.recentVolume)} />
        <Stat label="All-time volume" value={formatVolume(stats.totalVolume)} />
      </div>
      <section className="mt-6">
        <h2 className="text-[22px] font-semibold tracking-tight">Weekly volume</h2>
        <p className="text-xs text-faint">Ticked working sets, kg × reps, Monday–Sunday. Last 12 weeks.</p>
        <BarChart
          bars={weeks.map((w) => ({ label: dayMonth(w.weekStart), value: w.volume }))}
          format={compactKg}
          ariaLabel="Weekly volume, last 12 weeks"
        />
      </section>
      <section className="mt-6">
        <h2 className="text-[22px] font-semibold tracking-tight">Sessions per week</h2>
        <p className="text-xs text-faint">Gym sessions only; rides are not counted.</p>
        <BarChart
          bars={weeks.map((w) => ({ label: dayMonth(w.weekStart), value: w.sessions }))}
          format={(v) => String(Math.round(v * 10) / 10)}
          ariaLabel="Gym sessions per week, last 12 weeks"
        />
      </section>
      <h2 className="mt-7 text-[22px] font-semibold tracking-tight">Recent PRs</h2>
      {prs.length === 0 ? (
        <p className="mt-2 text-sm leading-6 text-faint">Finish a workout and a PR shows up when a set beats your previous best estimated 1RM.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {prs.map((pr) => (
            <li key={`${pr.workoutId}-${pr.exerciseId}`}>
              <Link href={`/history/detail?id=${pr.workoutId}`} className="flex items-center justify-between gap-3 rounded-xl bg-card px-3 py-3">
                <span>
                  <span className="block font-medium">{exercises.find((e) => e.id === pr.exerciseId)?.name ?? "Exercise"}</span>
                  <span className="text-sm text-faint">{formatDay(pr.at)}</span>
                </span>
                <span className="font-semibold tabular text-gym">{formatSet(pr.kg, pr.reps)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card p-3">
      <div className="text-xs text-faint">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular tracking-tight">{value}</div>
    </div>
  );
}
