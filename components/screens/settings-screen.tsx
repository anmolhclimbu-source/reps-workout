"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { RestoreCoachButton } from "@/components/restore-templates";
import { ensureNotifyPermission } from "@/lib/audio";
import { formatDay } from "@/lib/format";
import { useStore } from "@/lib/store";
import { EXPORT_EVERY_DAYS, downloadBackup, persistenceStatus, requestPersistence } from "@/lib/safety";
import { checkForAppUpdate } from "@/lib/updates";
import { APP_VERSION } from "@/lib/version";
import { cn } from "cn";

export function SettingsScreen() {
  const store = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(store.settings.sheetUrl);
  const [secret, setSecret] = useState(store.settings.syncSecret);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "reset" | "workouts" | "import">(null);
  const [pendingImport, setPendingImport] = useState<string | null>(null);
  const [updateNote, setUpdateNote] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [storageNote, setStorageNote] = useState<string | null>(null);

  async function saveConnection() {
    setError(null);
    setNote(null);
    await store.updateSettings({ sheetUrl: url.trim(), syncSecret: secret.trim(), lastSyncError: null });
    try {
      const message = await store.testConnection(url.trim(), secret.trim());
      setNote(message);
      await store.syncNow();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the sheet.");
    }
  }

  return (
    <div className="min-h-dvh px-4 screen-top pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="h-10" />
      <h1 className="text-[34px] leading-none font-bold tracking-tight">Settings</h1>
      <p className="mt-2 text-sm font-semibold text-faint">Version {APP_VERSION}</p>
      <Button
        variant="outline"
        className="mt-3 h-11"
        disabled={checkingUpdate}
        onClick={() => {
          setCheckingUpdate(true);
          setUpdateNote(null);
          void checkForAppUpdate()
            .then((result) => {
              if (result === "updated") setUpdateNote("Update found. Reloading…");
              else if (result === "unsupported") setUpdateNote("Open Reps from the home screen to check for an update.");
              else setUpdateNote("This is the latest version.");
            })
            .finally(() => setCheckingUpdate(false));
        }}
      >
        {checkingUpdate ? "Checking…" : "Check for update"}
      </Button>
      {updateNote ? <p className="mt-2 text-sm text-muted-foreground">{updateNote}</p> : null}
      <p className="mt-2 text-sm leading-6 text-faint">
        Units are kilograms. Everything is stored in IndexedDB on this phone. The sheet is optional.
      </p>

      <section className="mt-6 grid gap-3">
        <h2 className="text-lg font-semibold">Google Sheet</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="sheet-url">Apps Script web app URL</Label>
          <Input
            id="sheet-url"
            value={url}
            placeholder="https://script.google.com/macros/s/…/exec"
            onChange={(event) => setUrl(event.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="sheet-secret">Sync secret (optional)</Label>
          <Input
            id="sheet-secret"
            value={secret}
            placeholder="Only if you set SECRET in the script"
            onChange={(event) => setSecret(event.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <Button className="h-11" onClick={() => void saveConnection()}>
          Save and sync
        </Button>
        <Button
          variant="outline"
          className="h-11"
          onClick={() => {
            setError(null);
            void store.syncNow();
          }}
        >
          {store.syncing ? "Syncing…" : "Sync now"}
        </Button>
        {store.settings.lastSyncAt ? (
          <p className="text-sm text-faint">Last sync {formatDay(store.settings.lastSyncAt)}.</p>
        ) : null}
        {note ? <p className="text-sm text-gym">{note}</p> : null}
        {error || store.settings.lastSyncError ? (
          <p className="text-sm leading-5 text-destructive">{error || store.settings.lastSyncError}</p>
        ) : null}
      </section>

      <section className="mt-8 grid gap-3">
        <h2 className="text-lg font-semibold">During a workout</h2>
        <Toggle
          label="Rest beep"
          on={store.settings.sound}
          onChange={(sound) => void store.updateSettings({ sound })}
        />
        <Toggle
          label="Keep screen awake"
          on={store.settings.wakeLock}
          onChange={(wakeLock) => void store.updateSettings({ wakeLock })}
        />
        <Toggle
          label="Shift night stop by default"
          on={store.settings.shiftEndDefault}
          onChange={(shiftEndDefault) => void store.updateSettings({ shiftEndDefault })}
        />
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-3">
          <label htmlFor="shift-end" className="text-[15px] font-medium">
            Stop time
          </label>
          <Input
            id="shift-end"
            type="time"
            value={store.settings.shiftEndTime}
            onChange={(event) => {
              if (event.target.value) void store.updateSettings({ shiftEndTime: event.target.value });
            }}
            className="h-10 w-28"
          />
        </div>
        <Toggle
          label="Effort per set (RPE / RIR)"
          on={(store.settings.effortField ?? "off") !== "off"}
          onChange={(on) => void store.updateSettings({ effortField: on ? "rpe" : "off" })}
        />
        {(store.settings.effortField ?? "off") !== "off" ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-3">
            <span className="text-[15px] font-medium">Show</span>
            <div className="flex rounded-lg bg-deep p-0.5 text-sm font-semibold" role="radiogroup" aria-label="Effort scale">
              {(
                [
                  ["rpe", "RPE 1–10"],
                  ["rir", "Reps in reserve"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={store.settings.effortField === value}
                  onClick={() => void store.updateSettings({ effortField: value })}
                  className={store.settings.effortField === value ? "rounded-md bg-gym px-2.5 py-1 text-white" : "px-2.5 py-1 text-muted-foreground"}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <Toggle
          label="Rest notification"
          on={store.settings.notify}
          onChange={(notify) => {
            if (!notify) {
              void store.updateSettings({ notify: false });
              return;
            }
            void ensureNotifyPermission().then((permission) => {
              if (permission === "granted") void store.updateSettings({ notify: true });
              else setError(permission === "unsupported" ? "This browser has no notifications." : "Notification permission was not granted.");
            });
          }}
        />
        <p className="text-sm leading-5 text-faint">
          iPhone Safari cannot vibrate. The beep, the on-screen “Rest finished” banner, and a notification (only if you allow it on an installed home-screen app) are the alerts. The screen stays awake only while Reps is open.
        </p>
      </section>

      <section className="mt-8 grid gap-3">
        <h2 className="text-lg font-semibold">Backup</h2>
        <Button
          variant="outline"
          className="h-11"
          onClick={() => {
            downloadBackup(store.exportBackup());
            void store.markExported();
          }}
        >
          Export JSON
        </Button>
        <p className="text-sm text-faint">
          {store.settings.lastExportAt
            ? `Last export ${formatDay(store.settings.lastExportAt)}. A reminder shows on Start every ${EXPORT_EVERY_DAYS} days.`
            : `No export yet. A reminder shows on Start every ${EXPORT_EVERY_DAYS} days.`}
        </p>
        <Button variant="outline" className="h-11" onClick={() => fileRef.current?.click()}>
          Import JSON
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void file.text().then((raw) => {
              setPendingImport(raw);
              setConfirm("import");
            });
          }}
        />
        <p className="text-sm leading-5 text-faint">
          A backup includes workouts, templates, exercises, body weights, and the sheet URL and secret if you set one. Treat the file as private.
        </p>
      </section>

      <section className="mt-8 grid gap-3">
        <h2 className="text-lg font-semibold">Storage</h2>
        <Button
          variant="outline"
          className="h-11"
          onClick={() => {
            setStorageNote("Checking…");
            void persistenceStatus().then(async (status) => {
              let state = status.state;
              if (state === "not-persisted") state = await requestPersistence();
              const size = status.usageMb != null ? ` Using ${status.usageMb} MB.` : "";
              setStorageNote(
                state === "persisted"
                  ? `Persistent: yes. The browser will not clear this log to free space.${size}`
                  : state === "unsupported"
                    ? "This browser does not report persistent storage. Keep exporting backups."
                    : `Persistent: not granted. Safari decides this itself; adding Reps to the Home Screen and using it often helps. Keep exporting backups.${size}`,
              );
            });
          }}
        >
          Check storage
        </Button>
        {storageNote ? <p className="text-sm leading-5 text-muted-foreground">{storageNote}</p> : null}
      </section>

      <section className="mt-8 grid gap-3">
        <h2 className="text-lg font-semibold">This phone</h2>
        <RestoreCoachButton className="flex h-11 w-full items-center justify-center rounded-lg border border-border bg-card text-sm font-semibold" />
        <p className="text-sm leading-5 text-faint">
          Puts the six Push, Pull, and Legs plans back to Coach&apos;s sets, notes, and order. Templates you created, workouts, rides, and body weight stay.
        </p>
        <Button variant="outline" className="h-11" onClick={() => setConfirm("workouts")}>
          Delete workout history
        </Button>
        <Button variant="destructive" className="h-11" onClick={() => setConfirm("reset")}>
          Reset to starter data
        </Button>
        <p className="text-sm leading-5 text-faint">
          The starter log includes Push Day, Pull Day, and Legs And Abs, plus the November sessions, so previous sets show up the first time you train.
        </p>
      </section>

      <ConfirmDialog
        open={confirm === "workouts"}
        title="Delete every finished workout?"
        body="Templates and the exercise library stay. An in-progress workout stays too."
        confirmLabel="Delete history"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => void store.deleteAllWorkouts()}
      />
      <ConfirmDialog
        open={confirm === "reset"}
        title="Reset this phone?"
        body="Workouts, templates, and custom exercises go back to the starter set. Your sheet URL stays."
        confirmLabel="Reset"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => void store.resetAll()}
      />
      <ConfirmDialog
        open={confirm === "import"}
        title="Replace this phone’s log?"
        body="Import overwrites workouts, templates, exercises, and settings on this phone."
        confirmLabel="Import"
        danger
        onClose={() => {
          setConfirm(null);
          setPendingImport(null);
        }}
        onConfirm={() => {
          if (!pendingImport) return;
            const raw = pendingImport;
            void store
            .importBackup(raw)
            .then(() => {
              try {
                const parsed = JSON.parse(raw) as { settings?: { sheetUrl?: string; syncSecret?: string } };
                if (typeof parsed.settings?.sheetUrl === "string") setUrl(parsed.settings.sheetUrl);
                if (typeof parsed.settings?.syncSecret === "string") setSecret(parsed.settings.syncSecret);
              } catch {
                /* the importer already validated the file */
              }
              setNote("Backup imported.");
              setError(null);
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Import failed."));
        }}
      />
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-3">
      <span className="text-[15px] font-medium">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={cn("h-7 w-12 rounded-full p-0.5", on ? "bg-gym" : "bg-[#3a4656]")}
      >
        <span className={cn("block size-6 rounded-full bg-white transition-transform", on && "translate-x-5")} />
      </button>
    </div>
  );
}
