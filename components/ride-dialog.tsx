"use client";

import { useMemo, useRef, useState } from "react";
import { Bike, Repeat } from "lucide-react";
import { RideMap } from "@/components/ride-map";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { localDateIso } from "@/lib/body-weight";
import {
  avgSpeedKmh,
  cyclingMet,
  estimateRideKcal,
  FALLBACK_BODY_KG,
  formatKm,
  formatMovingTime,
  lastRide,
  latestBodyKg,
  parseMovingTime,
  parseStravaLink,
  stravaGpxUrl,
  summariseGpx,
} from "@/lib/ride";
import { useStore } from "@/lib/store";
import type { RideDirection, Workout } from "@/lib/types";
import { cn } from "cn";

/** "Log ride" button that opens the ride form. */
export function LogRideButton({
  className,
  label = "Log ride",
  subtle = false,
}: {
  className?: string;
  label?: string;
  subtle?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {subtle ? (
        <button
          type="button"
          className={cn("mx-auto mt-2 flex h-10 items-center justify-center gap-1.5 text-[13.5px] font-semibold text-[#a6acb8]", className)}
          onClick={() => setOpen(true)}
        >
          <Bike className="size-4" /> {label}
        </button>
      ) : (
        <Button variant="outline" className={cn("h-[46px] w-full rounded-[14px] text-[15px] font-semibold", className)} onClick={() => setOpen(true)}>
          <Bike className="mr-1 size-5" /> {label}
        </Button>
      )}
      <RideDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Morning rides are usually the commute in. */
function guessDirection(): RideDirection {
  return new Date().getHours() < 14 ? "in" : "out";
}

export function RideDialog({
  open,
  onClose,
  editing = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing?: Workout | null;
  onSaved?: (id: string) => void;
}) {
  const { workouts, bodyWeights, saveRide, deleteWorkout } = useStore();
  const [direction, setDirection] = useState<RideDirection>("in");
  const [date, setDate] = useState(localDateIso());
  const [distanceText, setDistanceText] = useState("");
  const [timeText, setTimeText] = useState("");
  const [linkText, setLinkText] = useState("");
  const [elevationM, setElevationM] = useState<number | null>(null);
  const [track, setTrack] = useState<[number, number][] | null>(null);
  const [gpxNote, setGpxNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const lastIn = useMemo(() => lastRide(workouts, "in"), [workouts]);
  const lastOut = useMemo(() => lastRide(workouts, "out"), [workouts]);

  function load(from: Workout | null, keepDate: boolean, keepLink: boolean) {
    const ride = from?.ride;
    setDirection(ride?.direction ?? guessDirection());
    setDate(keepDate && from ? localDateIso(from.startedAt) : localDateIso());
    setDistanceText(ride ? formatKm(ride.distanceKm) : "");
    setTimeText(ride ? formatMovingTime(ride.movingS) : "");
    setLinkText(keepLink && ride?.stravaUrl ? ride.stravaUrl : "");
    setElevationM(ride?.elevationM ?? null);
    setTrack(ride?.track ?? null);
    setMapOpen(Boolean(ride?.track));
    setGpxNote("");
    setError("");
    setConfirmDelete(false);
  }

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) load(editing, true, true);
  }

  function repeat(from: Workout) {
    // Same commute route: everything from last time, today's date, no Strava link.
    load(from, false, false);
  }

  const distanceKm = Number(distanceText.replace(",", "."));
  const movingS = parseMovingTime(timeText);
  const link = parseStravaLink(linkText);
  const linkError = link && "error" in link ? link.error : null;
  const strava = link && !("error" in link) ? link : null;
  const bodyKg = editing?.ride?.bodyKg ?? latestBodyKg(bodyWeights);
  const kmh = movingS ? avgSpeedKmh(distanceKm, movingS) : 0;
  const kcal = movingS && distanceKm > 0 ? estimateRideKcal(distanceKm, movingS, bodyKg) : null;

  async function importGpx(file: File) {
    setGpxNote("");
    setError("");
    try {
      const text = await file.text();
      const summary = summariseGpx(text);
      if ("error" in summary) {
        setError(summary.error);
        return;
      }
      setDistanceText(formatKm(summary.distanceKm));
      if (summary.movingS) setTimeText(formatMovingTime(summary.movingS));
      setElevationM(summary.elevationM);
      setTrack(summary.track);
      const bits = [`${formatKm(summary.distanceKm)} km`];
      if (summary.movingS) bits.push(`${formatMovingTime(summary.movingS)} moving`);
      if (summary.elevationM != null) bits.push(`${summary.elevationM} m climbing`);
      setGpxNote(`Filled in from the GPX: ${bits.join(", ")}. Check them against Strava and edit if needed.`);
    } catch {
      setError("Could not read that file.");
    }
  }

  async function save() {
    if (linkError) {
      setError(linkError);
      return;
    }
    if (!(distanceKm > 0)) {
      setError("Enter the distance in km.");
      return;
    }
    if (!movingS) {
      setError("Enter the moving time, for example 32:15 or 32m 15s.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const id = await saveRide({ date, direction, distanceKm, movingS, strava, elevationM, track }, editing?.id);
      onSaved?.(id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the ride.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[88dvh] max-w-[min(100%-2rem,28rem)] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit ride" : "Log ride"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          {!editing && (lastIn || lastOut) ? (
            <div className="grid gap-2">
              {[lastIn, lastOut].map((from) =>
                from?.ride ? (
                  <button
                    key={from.id}
                    type="button"
                    onClick={() => repeat(from)}
                    className="flex items-center gap-2 rounded-xl bg-gym-dim px-3 py-2.5 text-left text-sm font-semibold text-gym"
                  >
                    <Repeat className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                      Repeat last ride · Commute {from.ride.direction}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {formatKm(from.ride.distanceKm)} km · {formatMovingTime(from.ride.movingS)}
                        {from.ride.track ? " · with map" : ""} — today’s date, then just edit the time
                      </span>
                    </span>
                  </button>
                ) : null,
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Direction">
            {(["in", "out"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={direction === value}
                onClick={() => setDirection(value)}
                className={cn(
                  "h-10 rounded-xl text-sm font-semibold",
                  direction === value ? "bg-gym text-white" : "bg-deep text-muted-foreground",
                )}
              >
                Commute {value}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-1">
              <Label htmlFor="ride-km">Distance</Label>
              <div className="relative mt-1">
                <Input
                  id="ride-km"
                  inputMode="decimal"
                  placeholder="8.4"
                  value={distanceText}
                  onChange={(event) => {
                    const raw = event.target.value.replace(",", ".");
                    if (raw === "" || /^\d{0,3}(\.\d{0,2})?$/.test(raw)) setDistanceText(raw);
                  }}
                  className="h-11 pr-8"
                />
                <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-faint">km</span>
              </div>
            </div>
            <div className="col-span-2">
              <Label htmlFor="ride-time">Moving time</Label>
              <Input
                id="ride-time"
                inputMode="text"
                autoComplete="off"
                placeholder="32:15 or 32m 15s"
                value={timeText}
                onChange={(event) => setTimeText(event.target.value)}
                className="mt-1 h-11"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="ride-date">Date</Label>
            <Input
              id="ride-date"
              type="date"
              value={date}
              max={localDateIso()}
              onChange={(event) => setDate(event.target.value)}
              className="mt-1 h-11"
            />
          </div>

          <div>
            <Label htmlFor="ride-link">Strava link (optional)</Label>
            <Input
              id="ride-link"
              inputMode="url"
              autoComplete="off"
              placeholder="Paste from Strava → Share"
              value={linkText}
              onChange={(event) => setLinkText(event.target.value)}
              className="mt-1 h-11"
            />
            {linkError ? (
              <p className="mt-1 text-xs text-destructive">{linkError}</p>
            ) : strava?.id ? (
              <p className="mt-1 text-xs text-faint">Activity {strava.id}</p>
            ) : strava ? (
              <p className="mt-1 text-xs text-faint">Short link saved. It opens Strava, but the map step needs the full strava.com/activities link.</p>
            ) : null}
          </div>

          <p className="rounded-xl bg-deep px-3 py-2 text-sm text-muted-foreground">
            {kcal != null ? (
              <>
                <span className="font-semibold text-foreground">≈ {kcal} kcal</span> · {formatKm(kmh, 1)} km/h · MET {cyclingMet(kmh)} ×{" "}
                {bodyKg ?? FALLBACK_BODY_KG} kg{bodyKg ? "" : " (no weight logged yet)"}
                {elevationM != null ? ` · ${elevationM} m climbing` : ""}
              </>
            ) : (
              "Enter distance and moving time for a kcal estimate."
            )}
          </p>

          <div className="overflow-hidden rounded-[20px] bg-card">
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-2.5 text-sm font-semibold"
              onClick={() => setMapOpen((value) => !value)}
              aria-expanded={mapOpen}
            >
              <span>{track ? "Map added" : "Add map (optional)"}</span>
              <span className="text-gym">{mapOpen ? "Hide" : "Show"}</span>
            </button>
            {mapOpen ? (
              <ol className="grid gap-3 border-t border-border px-3 py-3 text-sm">
                <li className="flex gap-2">
                  <Step n={1} />
                  <div className="min-w-0 flex-1">
                    {strava?.id ? (
                      <a
                        href={stravaGpxUrl(strava.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 items-center rounded-xl bg-gym px-3 font-semibold text-white"
                      >
                        Download GPX from Strava
                      </a>
                    ) : (
                      <p className="text-faint">Paste a strava.com/activities/… link above to get the download button.</p>
                    )}
                    <p className="mt-1 text-xs text-faint">Opens in Safari, signed in to Strava. Save the file to Files.</p>
                  </div>
                </li>
                <li className="flex gap-2">
                  <Step n={2} />
                  <div className="min-w-0 flex-1">
                    <Button variant="outline" className="h-10" onClick={() => fileRef.current?.click()}>
                      Import GPX
                    </Button>
                    <input
                      ref={fileRef}
                      type="file"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void importGpx(file);
                      }}
                    />
                    <p className="mt-1 text-xs text-faint">Pick the .gpx file from Files.</p>
                  </div>
                </li>
                <li className="flex gap-2">
                  <Step n={3} />
                  <div className="min-w-0 flex-1">
                    {track ? (
                      <>
                        {gpxNote ? <p className="mb-2 text-xs text-gym">{gpxNote}</p> : null}
                        <RideMap track={track} />
                        <button
                          type="button"
                          className="mt-2 text-xs font-semibold text-muted-foreground"
                          onClick={() => {
                            setTrack(null);
                            setElevationM(null);
                            setGpxNote("");
                          }}
                        >
                          Remove map
                        </button>
                      </>
                    ) : (
                      <p className="text-faint">Distance, moving time and climbing fill in, and the route is drawn here.</p>
                    )}
                  </div>
                </li>
              </ol>
            ) : null}
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button className="h-11 font-bold" disabled={busy} onClick={() => void save()}>
            {editing ? "Save changes" : "Save ride"}
          </Button>
          {editing ? (
            confirmDelete ? (
              <Button
                variant="destructive"
                className="h-11"
                onClick={() => {
                  void deleteWorkout(editing.id).then(onClose);
                }}
              >
                Confirm delete
              </Button>
            ) : (
              <Button variant="ghost" className="h-11 text-destructive" onClick={() => setConfirmDelete(true)}>
                Delete ride
              </Button>
            )
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Step({ n }: { n: number }) {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gym-dim text-xs font-bold text-gym" aria-hidden>
      {n}
    </span>
  );
}
