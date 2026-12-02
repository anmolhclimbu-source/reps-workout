"use client";

import Link from "next/link";
import { formatDay, formatSet, formatVolume } from "@/lib/format";
import { periodStats, recentPrs } from "@/lib/logic";
import { useState } from "react";
import { useStore } from "@/lib/store";

export function ProfileScreen() {
  const { workouts, exercises } = useStore();
  const [now] = useState(() => Date.now());
  const stats = periodStats(workouts, now);
  const prs = recentPrs(workouts, 8);

  return (
    <div className="min-h-dvh px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="flex h-10 items-center justify-end">
        <Link href="/settings" className="text-base font-semibold text-gym">
          Settings
        </Link>
      </div>
      <h1 className="text-[34px] leading-none font-bold tracking-tight">Profile</h1>
      <p className="mt-2 text-sm text-faint">Your log lives on this phone. Kilograms only.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stat label="Workouts" value={String(stats.workouts)} />
        <Stat label="Last 30 days" value={String(stats.recentWorkouts)} />
        <Stat label="30-day volume" value={formatVolume(stats.recentVolume)} />
        <Stat label="All-time volume" value={formatVolume(stats.totalVolume)} />
      </div>
      <h2 className="mt-7 text-xl font-bold">Recent PRs</h2>
      {prs.length === 0 ? (
        <p className="mt-2 text-sm leading-6 text-faint">Finish a workout and a PR shows up when a set beats your previous best estimated 1RM.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {prs.map((pr) => (
            <li key={`${pr.workoutId}-${pr.exerciseId}`}>
              <Link href={`/history/detail?id=${pr.workoutId}`} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-3">
                <span>
                  <span className="block font-medium">{exercises.find((e) => e.id === pr.exerciseId)?.name ?? "Exercise"}</span>
                  <span className="text-sm text-faint">{formatDay(pr.at)}</span>
                </span>
                <span className="font-semibold text-gym">{formatSet(pr.kg, pr.reps)}</span>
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
    <div className="rounded-2xl border border-border bg-card p-3">
      <div className="text-xs text-faint">{label}</div>
      <div className="mt-1 text-lg font-bold">{value}</div>
    </div>
  );
}
