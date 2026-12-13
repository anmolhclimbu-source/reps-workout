"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useStore } from "@/lib/store";

export function RestoreCoachButton({ className }: { className?: string }) {
  const { restoreCoachTemplates } = useStore();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Restore Coach&apos;s templates
      </button>
      <ConfirmDialog
        open={open}
        title="Restore Coach's templates?"
        body="Push Full, Pull Full, Legs Full, Push Short, Pull Short, and Legs Short go back to Coach's exercises, order, sets, reps, weights, and notes. Upper/Lower plans leave the start list. Templates you created stay. Workouts, rides, and body weight stay."
        confirmLabel="Restore"
        onClose={() => setOpen(false)}
        onConfirm={() => void restoreCoachTemplates()}
      />
    </>
  );
}
