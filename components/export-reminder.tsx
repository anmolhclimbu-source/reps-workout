"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { daysSince, downloadBackup, EXPORT_EVERY_DAYS, EXPORT_SNOOZE_DAYS, exportReminderDue } from "@/lib/safety";
import { useStore } from "@/lib/store";

/** Every 14 days, a nudge to save the JSON backup. Snooze 3 days, or dismiss until the next 14. */
export function ExportReminder() {
  const { settings, exportBackup, markExported, snoozeExport } = useStore();
  const [now] = useState(() => Date.now());
  if (!exportReminderDue(settings, now)) return null;
  const days = daysSince(settings.lastExportAt, now);
  return (
    <section className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
      <h2 className="font-semibold">Back up your log</h2>
      <p className="mt-1 text-sm leading-5 text-muted-foreground">
        {days == null
          ? "You have not saved a backup yet. Save one to Files so a phone reset cannot lose your workouts."
          : `Last backup ${days} days ago. Save a fresh one to Files.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          className="h-10"
          onClick={() => {
            downloadBackup(exportBackup());
            void markExported();
          }}
        >
          Export now
        </Button>
        <Button variant="outline" className="h-10" onClick={() => void snoozeExport(EXPORT_SNOOZE_DAYS)}>
          Snooze {EXPORT_SNOOZE_DAYS} days
        </Button>
        <Button variant="ghost" className="h-10" onClick={() => void snoozeExport(EXPORT_EVERY_DAYS)}>
          Dismiss
        </Button>
      </div>
    </section>
  );
}
