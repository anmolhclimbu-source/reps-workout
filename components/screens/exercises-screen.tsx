"use client";

import { useState } from "react";
import { ExerciseBrowser } from "@/components/exercise-browser";
import { ExerciseForm } from "@/components/exercise-form";

export function ExercisesScreen() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="flex h-10 items-center justify-between">
        <button type="button" className="text-base font-semibold text-gym" onClick={() => setOpen(true)}>
          New
        </button>
        <span className="text-sm text-faint">kg</span>
      </div>
      <h1 className="text-[34px] leading-none font-bold tracking-tight">Exercises</h1>
      <div className="mt-4">
        <ExerciseBrowser />
      </div>
      <ExerciseForm open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
