# Reps

A personal workout log for the gym. It is a free static site: no account, no server, kilograms only. Workouts stay in IndexedDB on the phone, and you can optionally mirror them to a Google Sheet so an assistant can read history and write templates.

The phone UI follows the dark Start / History / Exercises flow: templates, a live workout with previous sets, a rest timer, and history with volume and PRs.

## Run it locally

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:4327](http://localhost:4327). `npm run dev` serves the Next.js app on port 4327.

`npm run build` writes a static site to `out/`. `output: 'export'` means there is no Node server in production. Serve the folder with any static host:

```bash
npx serve out
```

## What’s on the phone

- **Start.** Resume an open workout, or start an empty one. Tapping a template opens a preview (planned sets, and the last weights you logged) before Start workout begins the session. Templates can be created, edited, duplicated, and deleted from the phone. Drag the handle on an exercise while editing a template to change its order, or use the arrows and the arrow keys. **Restore Coach's templates** (on Start and in Settings) puts Push Full, Pull Full, Legs Full, Push Short, Pull Short, and Legs Short back to Coach's plan, including the Short workout descriptions and effort notes. Templates you created, workouts, rides, and body weight stay.
- **Body weight.** A card at the top of Start shows the latest weight, a 7-day average, the change per week, and the target (72 kg by 11 Feb 2027 by default). Tap it to log a weight for any date (kg to one decimal, in clothes or stripped), and to edit or delete past entries.
- **Time budget.** Each session has a plan: Push Full and Legs Full 75 min, Pull Full 67 min, the three Short PPL plans 40 min. Other Short templates are 30 min, other Full templates 75, and anything else 60. Change it in the template preview or by tapping the timer during a workout. The header shows minutes left; an amber banner appears at 80% and a red one once you are over. An optional shift-night stop (default 21:30) warns 15 and 5 minutes before and once it has passed. Both are saved with the session.
- **Progressive overload.** If every working set last time (not warm-ups or drop sets) reached the top of the rep range at one weight, the preview and the workout card offer +2.5 kg (compound lifts) or +1.25 kg (isolation and cable). Accept changes only this session’s prefilled weights; the template is never rewritten.
- **Log ride.** A button on Start and History opens a short form: Commute in / out, distance (km), moving time (`32:15`, `32m 15s`, or minutes), date (today by default), and an optional Strava link (`strava.com/activities/ID` or a `strava.app.link` share; the ID is read when the link has one). Repeat last ride fills in last time’s route for that direction with today’s date, so only the time needs changing. Rides show in History with a bike icon, open in Strava from the detail page, and are included in Share, the JSON backup, and the Rides sheet tab. They do not count as gym sessions in Profile stats.
  - **kcal estimate:** `kcal = MET × body kg × moving hours`, using the latest logged body weight (75 kg if none). MET by average moving speed, from the Compendium of Physical Activities (2011): under 16 km/h 4.0; 16–19.2 km/h 6.8; 19.3–22.4 km/h 8.0; 22.5–25.6 km/h 10.0; 25.7–30.5 km/h 12.0; 30.6 km/h and over 15.8. It is a gross estimate and includes resting burn.
  - **Add map (optional), three steps:** (1) with an activity ID, Download GPX opens `https://www.strava.com/activities/<ID>/export_gpx` in Safari (signed in to Strava), which saves the file to Files; (2) Import GPX opens the file picker; (3) the file fills in distance, moving time (time spent above about 2.9 km/h) and climbing (rises of 2 m or more), and draws the route with Leaflet on OpenStreetMap tiles (© OpenStreetMap contributors). The track is simplified (Douglas–Peucker, at most 400 points, 5 decimals) before it is stored. Tiles load only while a map is on screen: no prefetch, no offline packs. No Strava login, no GPS tracking.
- **Plates.** Barbell exercises show a Plates link on the workout card: each set’s total split per side for a 20 kg bar with 25, 20, 15, 10, 5, 2.5 and 1.25 kg plates, plus a box for any weight. If a total cannot be made exactly, it shows the closest lower load.
- **Warm-up ladder (optional).** Before the first set is ticked, “+ Warm-up ladder” adds warm-up sets in front of the first working set: the empty bar (barbell lifts only), then about 50%, 70% and 90% of the working weight, rounded to the kit’s steps. They are ordinary tickable warm-up sets, so they stay out of volume, PRs and the overload suggestion.
- **Effort (optional).** Settings → Effort per set adds an RPE (1–10, halves allowed) or reps-in-reserve box under each set. Hidden by default. Logged values appear in History, Share (`60 kg × 8 @ RPE 8`, `· 2 RIR`) and the Workouts sheet (`rpe`, `rir` columns).
- **Charts.** Each exercise page charts the best set per session, as Epley estimated 1RM or best-set weight. Profile charts weekly volume and gym sessions per week for the last 12 weeks. Plain SVG, no chart library.
- **4 per 8 days.** Profile shows how many gym sessions you have done in the last 8 calendar days (today included) against a target of 4, with the days listed. It never counts streaks or tells you off; rides are not counted.
- **Muscles, ranks, and streak.** Profile leads with a streak and a body map drawn in the app, so it works offline. Gym sessions and rides extend the streak, and up to two rest days in a row keep it; a third missed day resets it. The map has two modes. Activity colours each muscle by how recently you trained it: bright for the last 2 days, warm for 3–6, dull for 7–13, and grey after 14 days or if you have never logged it. Ranks colours the same muscles by a bodyweight-adjusted tier, Iron through Symmetric, from logged working sets and your latest body weight (75 kg until you log one). Tap a muscle for the last session, sets in the last 7 and 14 days, the current rank, and what the next tier needs. Ticking a set that is a PR or crosses a tier shows a Rank up card that does not block the next set. Saving the workout shows that card again on the summary.
- **Workout.** Elapsed timer, previous performance beside each set, editable kg and reps, tick to complete. Add, remove, reorder, or replace exercises while you train. Each exercise has a drag handle so you can move it without fighting the page scroll; arrow keys and the up/down buttons do the same. The new order is saved on the phone immediately, so a reload, History, Share, and the JSON backup all keep it. Replace keeps sets you already ticked on the old exercise. Swipe a set left for Delete (a full swipe deletes it), or choose Delete set from the set badge. Remaining sets renumber, warm-ups stay out of that count, and Undo puts the set back. Deleting the last set leaves the exercise in place. Finish saves the session.
- **Rest.** Ticking a set starts that exercise’s rest time. −15 / +15 / Skip. At zero: a beep (Web Audio), a full-screen banner, vibration where the browser supports it, and a notification if you turned that on.
- **History.** Past workouts with date, duration, volume, best set, and PRs. Open a workout for every set. Share sends a plain-text summary (date, times, duration, and each set), or copies it if the phone has no share sheet. Calendar filters by day. Per-exercise history lives on the exercise page.
- **Exercises.** Search, body part, category, A–Z index, custom exercises.
- **Settings.** Sheet sync, beep, screen wake lock, shift-night stop default, storage check, JSON backup, reset.
- **Data safety.** On first launch the app asks the browser to keep its storage (`navigator.storage.persist()`); Settings → Check storage shows whether that was granted. Every 14 days Start shows a reminder to export a JSON backup (Export now, Snooze 3 days, or Dismiss for 14 days).

The first launch keeps every past workout and archives Push Day, Pull Day, and Legs And Abs. The current plan is Push Full, Pull Full, Legs Full, Push Short, Pull Short, and Legs Short. An existing phone that still has Upper Full, Lower Full, Upper Short, and Lower Short archives those four on the next open and adds the six Push/Pull/Legs plans. Workouts, rides, body weight, and templates you created stay. The three Short plans show Coach's effort notes at the top of the preview and of the workout, and on each exercise. Rep targets can be a range such as 8–10. Coach's shorter names map onto lifts already in the library (Lat Pulldown, Seated Cable Row, Pec Deck, Cable Lateral Raise, Face Pull, Barbell Curl, Leg Press, Leg Extension, and the rest of the plan) so the previous session still shows. Captain's Chair Leg Raise is added and shares history with Hanging Leg Raise. Archived templates stay on the phone under Archived on the Start screen.

A PR is a completed set whose score beats every earlier session of that exercise. Loaded sets use the Epley estimate `kg × (1 + reps / 30)`. Bodyweight sets (0 kg) PR on reps. Volume is the sum of `kg × reps` for ticked sets.

## Add it to an iPhone home screen

1. Deploy the `out/` folder (see below) over HTTPS. Home-screen install needs a secure origin; `localhost` is the exception while you are developing.
2. Open the site in Safari.
3. Share → **Add to Home Screen**. Name it Reps.
4. Open Reps from the icon, not from a Safari tab. That is the standalone window the manifest asks for.

The manifest, icons, and service worker are included. After the first online visit, the service worker caches the shell so the log opens offline. The dev server does not register the service worker; test offline against `out/`.

## iOS limits (honest)

These are limits of Safari and home-screen web apps, not bugs you can turn off in Settings.

- **No vibration.** `navigator.vibrate` is not implemented in iOS Safari, including installed home-screen apps. The app calls it when it exists (Android). On an iPhone the alert is the beep plus the on-screen “Rest finished” banner.
- **The beep needs a tap first, and the ringer matters.** iOS will not play Web Audio until you have tapped the page (ticking a set counts). Later beeps play while the page stays open. If the hardware silent switch is on, or the volume is down, you will not hear it. The banner still appears.
- **Updates.** Settings shows the app version and **Check for update**. That checks the service worker with the HTTP cache bypassed, then reloads. Pages and the worker script are fetched from the network, and an old cache is deleted when a new version activates. The template migration runs after that reload.
- **The timer is reliable with the screen on.** A screen Wake Lock is requested while a workout is open (Safari 16.4 and later, page visible). iOS releases it when you leave the app, lock the phone, or switch tabs. Background timers are throttled or paused. If the rest ends while the screen is off, the beep and banner run when you come back, if that end time has passed. They do not ring in your pocket.
- **Notifications are optional and limited.** Turning on “Rest notification” asks permission. iOS only delivers web notifications from an installed home-screen app, and not in every case. Do not rely on them as the rest alarm.
- **Wake Lock can fail** in Low Power Mode or if the page is not visible. The workout still runs; the phone may dim.

## Google Sheet sync

The sheet is optional. Without a URL, nothing leaves the phone.

The web app URL is a password. Deploy it as **Anyone** so the phone can call it without a Google login. Anyone who has the URL can read and write the sheet. Set `SECRET` in the script and the same value in Settings if you want a second check. Do not commit the URL or put it in a shared backup carelessly — JSON export includes both.

### 1. Create the sheet

Create a Google Sheet. The name can be anything, for example `Reps`.

### 2. Paste the script

Extensions → **Apps Script**. Delete the placeholder, and paste the contents of [`apps-script/Code.gs`](apps-script/Code.gs). This has to be a container-bound script (opened from the sheet). A standalone script cannot see the spreadsheet.

Leave `SECRET` as `""`, or set a private string.

### 3. Create the tabs

In the script editor, select `setup` and Run. Approve the permissions. This creates five tabs (Templates, Workouts, Exercises, BodyWeights, Rides) and a frozen header row, and deletes an empty `Sheet1`.

### 4. Deploy the web app

Deploy → **New deployment** → type **Web app**.

- Execute as: **Me**
- Who has access: **Anyone**

Copy the URL that ends in `/exec`. “Anyone with a Google account” will not work: the phone does not send a Google login.

After you edit the script, deploy a **new version**. The `/exec` URL stays the same only if you manage deployments and update that deployment to the new version.

### 5. Paste the URL into Reps

Settings → Apps Script web app URL → **Save and sync**.

What happens:

- On open, and when you tap Sync now, the phone pulls templates and custom exercises.
- If the Templates tab has rows, they **replace** the templates on the phone. Matching names keep their id. Unchanged content keeps its “days ago” stamp.
- If the Templates tab is empty, the phone uploads its templates instead of wiping them.
- Saving a template on the phone uploads the whole Templates tab (last writer wins).
- Finishing a workout appends one row per **completed** set. Pushing the same workout again replaces that `workout_id`, so retries do not duplicate rows.
- Logging, editing, or deleting a body weight rewrites the whole **BodyWeights** tab from the phone (the phone is the source of truth). The first sync after connecting uploads any entries already on the phone.
- Logging, editing, or deleting a ride rewrites the whole **Rides** tab from the phone.
- The phone does not import workout rows. Editing the Workouts tab does not change the phone. Deleting a workout on the phone does not delete sheet rows that were already written.

Unknown exercise names in a template become custom exercises (body part Full Body, category guessed from a trailing `(Barbell)` / `(Dumbbell)` / `(Machine)` / `(Cable)` and so on). Built-in library rows are not rewritten by the Exercises tab.

### Sheet columns

Do not rename the headers. An assistant can add, edit, and delete rows directly.

**Templates** — one row per exercise in a template. `order` is 1-based. Rows for one `template_name` are one template. Delete all of its rows to delete it. Add rows with a new name to create one.

| template_name | order | exercise | sets | reps | weight_kg | rest_s | notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Push Day | 1 | Pec Deck (Machine) | 3 | 12 | 40 | 90 | |
| Push Day | 2 | Bench Press (Barbell) | 4 | 6 | 70 | 180 | Pause on the chest. |

**Workouts** — one row per completed set. `date` and `start_time` are the phone’s local start, `YYYY-MM-DD HH:mm`. `end_time` is the local finish. `template_name` is the workout name (the template it started from, or whatever you renamed it to). `completed` is `TRUE`. `duration_min` is the whole session, repeated on every row. `set_no` is the set’s position in that exercise, starting at 1. `set_type` is `normal`, `warmup`, `failure`, or `drop`. `rpe` and `rir` are blank unless effort logging is on. Warm-up sets are stored but do not count toward volume. `reps` on **Templates** may be a range such as `8-10`. If the Workouts tab already exists, the next sync adds `start_time` and `end_time` at the end and leaves the older columns where they are. Re-deploy the Apps Script web app after pasting the updated `Code.gs`.

| workout_id | date | template_name | exercise | set_no | kg | reps | completed | duration_min | start_time | end_time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 3f2a… | 2026-11-30 06:30 | Morning Workout | Incline Bench Press (Barbell) | 4 | 60 | 8 | TRUE | 121 | 2026-11-30 06:30 | 2026-11-30 08:31 |

**Exercises** — custom exercises only.

| name | body_part | category | is_custom |
| --- | --- | --- | --- |
| Landmine Press | Shoulders | Barbell | TRUE |

**BodyWeights** — one row per day, written by the phone. `in_clothes` is `TRUE` or `FALSE`. Edit weights on the phone, not here: the next push overwrites the tab.

| id | date | kg | in_clothes |
| --- | --- | --- | --- |
| bw-2026-12-06 | 2026-12-06 | 79.9 | TRUE |

**Rides** — one row per logged ride, written by the phone. `date` is the local start `YYYY-MM-DD HH:mm`. `moving_time` is `h:mm:ss` or `mm:ss`; `moving_min` is the same in minutes. `kcal` is the estimate described under Log ride. `has_map` is `TRUE` when a GPX track was imported (the track itself stays on the phone and in the JSON backup).

| id | date | direction | distance_km | moving_time | moving_min | avg_kmh | kcal | elevation_m | strava_id | strava_url | body_kg | has_map |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 9c1e… | 2026-12-07 07:05 | Commute in | 8.4 | 32:15 | 32.3 | 15.6 | 172 | 41 | 16543210987 | https://www.strava.com/activities/16543210987 | 79.9 | TRUE |

If the sheet was set up with an older script, paste the new `Code.gs`, run `setup` once more (it only adds the missing tab), and deploy a new version.

`body_part` is one of: Chest, Back, Shoulders, Biceps, Triceps, Forearms, Legs, Glutes, Calves, Core, Full Body, Cardio.

`category` is one of: Barbell, Dumbbell, Machine, Cable, Smith, Kettlebell, Band, Bodyweight, Cardio, Other.

### For an assistant editing the sheet

Read **Workouts** for history. Group by `workout_id`. Best set and volume can be derived from `kg`, `reps`, and `set_no`. Write **Templates** to give him a new plan: one row per exercise, sequential `order`, exercise names that match the library when you can. The phone picks the new template up on the next open or Sync now. Do not expect edits to **Workouts** to change the phone.

If you and the phone edit Templates at the same time, the last successful write wins. The phone uploads the full tab when you save a template, and replaces local templates when it pulls a non-empty tab.

## JSON backup

Settings → Export JSON downloads `reps-backup-YYYY-MM-DD.json` (version 1: exercises, templates, workouts including rides and their tracks, body weights, settings). Import replaces the log on that phone. Older backups without body weights still import, and keep the body weights already on the phone. The file contains the sheet URL and secret when those are set.

## Deploy for free

`npm run build` produces `out/`. Publish that directory.

- **Netlify / Cloudflare Pages:** build command `npm run build`, publish directory `out`.
- **Vercel:** the repo sets `output: 'export'`, so the deployment is static.
- **GitHub Pages:** [`.github/workflows/pages.yml`](.github/workflows/pages.yml) builds with `NEXT_PUBLIC_BASE_PATH=/reps-workout` and deploys `out/` with `actions/deploy-pages`. In the repo settings, set Pages → Build and deployment → Source to **GitHub Actions**. The site is then `https://<github-user>.github.io/reps-workout/`.

That base path is applied to asset URLs, the manifest `start_url` and `scope` (`/reps-workout/`), icon paths, and the service worker (`/reps-workout/sw.js`, scope `/reps-workout/`). A manual build for another project-site name is:

```bash
NEXT_PUBLIC_BASE_PATH=/REPO_NAME npm run build
```

User sites and the hosts above should leave the base path unset. The `.nojekyll` file in `public/` is copied into `out/` so GitHub Pages does not drop files that start with an underscore.

There is no login and no paid API. Google Sheets is the only optional external service, and the Apps Script web app is free.

## Tests

```bash
npm test
```

Vitest covers volume, PRs, previous-set prefill, the seeded templates, rest adjustments, backup parsing, sheet row mapping, sync decisions, and IndexedDB seeding.
