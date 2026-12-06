/**
 * Reps — Google Sheet sync.
 *
 * Bind this script to the spreadsheet (Extensions → Apps Script). Do not create a
 * standalone script: SpreadsheetApp.getActive() only works for a container-bound one.
 *
 * Optional: set SECRET to a private string, and put the same string in the app.
 * Leave it blank to allow anyone who has the web app URL.
 *
 * Tabs (created by setup):
 *   Templates  — one row per exercise in a template
 *   Workouts   — one row per completed set
 *   Exercises  — custom exercises only
 *   BodyWeights — one row per day: id, date (YYYY-MM-DD), kg, in_clothes (TRUE/FALSE)
 *   Rides      — one row per logged bike ride (written whole by the phone)
 *
 * After pasting this file, run setup() once from the editor (Run ▶) to create
 * the tabs and grant permission. Then Deploy → New deployment → Web app.
 *
 * Deploy as a web app: Execute as Me, Who has access: Anyone.
 * After every script edit, deploy a new version. The /exec URL stays the same.
 */

var SECRET = "";

var TEMPLATE_HEADERS = ["template_name", "order", "exercise", "sets", "reps", "weight_kg", "rest_s", "notes"];
var WORKOUT_HEADERS = ["workout_id", "date", "template_name", "exercise", "set_no", "kg", "reps", "completed", "duration_min", "start_time", "end_time", "set_type", "rpe", "rir"];
var EXERCISE_HEADERS = ["name", "body_part", "category", "is_custom"];
var BODY_WEIGHT_HEADERS = ["id", "date", "kg", "in_clothes"];
var RIDE_HEADERS = ["id", "date", "direction", "distance_km", "moving_time", "moving_min", "avg_kmh", "kcal", "elevation_m", "strava_id", "strava_url", "body_kg", "has_map"];
var SCRIPT_VERSION = 4;

function setup() {
  ensureSheet_("Templates", TEMPLATE_HEADERS);
  ensureSheet_("Workouts", WORKOUT_HEADERS);
  ensureSheet_("Exercises", EXERCISE_HEADERS);
  ensureSheet_("BodyWeights", BODY_WEIGHT_HEADERS);
  ensureSheet_("Rides", RIDE_HEADERS);
  var ss = SpreadsheetApp.getActive();
  var blank = ss.getSheetByName("Sheet1");
  if (blank && blank.getLastRow() <= 1 && ss.getSheets().length > 1) {
    ss.deleteSheet(blank);
  }
}

function doGet(e) {
  var params = e && e.parameter ? e.parameter : {};
  return handle_(params, null);
}

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse(e && e.postData && e.postData.contents ? e.postData.contents : "{}");
  } catch (err) {
    return json_({ ok: false, error: "Invalid JSON: " + err });
  }
  var params = e && e.parameter ? e.parameter : {};
  return handle_(params, body);
}

function handle_(params, body) {
  try {
    var action = (body && body.action) || params.action || "pull";
    var secret = (body && body.secret) || params.secret || "";
    if (!authorized_(secret)) return json_({ ok: false, error: "Bad sync secret." });
    if (action === "ping") return json_({ ok: true, version: SCRIPT_VERSION });
    if (action === "pull") {
      return json_({
        ok: true,
        templates: readObjects_("Templates", TEMPLATE_HEADERS),
        exercises: readObjects_("Exercises", EXERCISE_HEADERS),
        bodyWeights: readObjects_("BodyWeights", BODY_WEIGHT_HEADERS),
      });
    }
    if (action === "hasWorkout") {
      var id = params.id || (body && body.id) || "";
      return json_({ ok: true, exists: hasWorkout_(String(id)) });
    }
    if (action === "pushWorkout") return json_(withLock_(function () { return pushWorkout_(body.rows || []); }));
    if (action === "pushTemplates") return json_(withLock_(function () { return writeAll_("Templates", TEMPLATE_HEADERS, body.rows || []); }));
    if (action === "pushBodyWeights") return json_(withLock_(function () { return writeAll_("BodyWeights", BODY_WEIGHT_HEADERS, body.rows || []); }));
    if (action === "pushRides") return json_(withLock_(function () { return writeAll_("Rides", RIDE_HEADERS, body.rows || []); }));
    if (action === "pushExercises") return json_(withLock_(function () { return writeAll_("Exercises", EXERCISE_HEADERS, body.rows || []); }));
    return json_({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function authorized_(got) {
  if (!SECRET) return true;
  return String(got || "") === String(SECRET);
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function ss_() {
  var ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error("Bind this script to the Reps spreadsheet, then deploy the web app.");
  return ss;
}

function currentHeaders_(sh) {
  var width = Math.max(sh.getLastColumn(), 1);
  var first = sh.getRange(1, 1, 1, width).getValues()[0];
  var headers = [];
  for (var i = 0; i < first.length; i++) {
    var name = String(first[i] == null ? "" : first[i]).trim();
    if (!name) break;
    headers.push(name);
  }
  return headers;
}

/** Append any missing headers. Never reorder columns that already have data. */
function mergeHeaders_(existing, wanted) {
  var current = (existing || []).map(function (header) { return String(header).trim(); }).filter(Boolean);
  if (!current.length) return wanted.slice();
  var missing = wanted.filter(function (header) { return current.indexOf(header) === -1; });
  return current.concat(missing);
}

function ensureSheet_(name, headers) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  var merged = mergeHeaders_(currentHeaders_(sh), headers);
  var current = currentHeaders_(sh);
  if (merged.join("|") !== current.join("|")) {
    sh.getRange(1, 1, 1, merged.length).setValues([merged]);
  }
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, merged.length).setFontWeight("bold");
  return sh;
}

function readObjects_(name, headers) {
  var sh = ensureSheet_(name, headers);
  var headersOnSheet = currentHeaders_(sh);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, headersOnSheet.length).getValues();
  var rows = [];
  values.forEach(function (row) {
    var blank = row.every(function (cell) { return String(cell == null ? "" : cell).trim() === ""; });
    if (blank) return;
    var obj = {};
    headersOnSheet.forEach(function (header, index) { obj[header] = cellToJson_(row[index]); });
    rows.push(obj);
  });
  return rows;
}

function cellToJson_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm");
  }
  if (typeof value === "number" && isFinite(value)) return value;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return value == null ? "" : String(value);
}

function writeAll_(name, headers, rows) {
  var sh = ensureSheet_(name, headers);
  var headersOnSheet = currentHeaders_(sh);
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, headersOnSheet.length).clearContent();
  if (!rows || !rows.length) return { ok: true, count: 0 };
  var values = rows.map(function (row) {
    return headersOnSheet.map(function (header) {
      var value = row[header];
      return value == null ? "" : value;
    });
  });
  sh.getRange(2, 1, values.length, headersOnSheet.length).setValues(values);
  return { ok: true, count: values.length };
}

function pushWorkout_(rows) {
  if (!rows.length) return { ok: true, count: 0 };
  var workoutId = String(rows[0].workout_id || "");
  if (!workoutId) return { ok: false, error: "workout_id is required." };
  var existing = readObjects_("Workouts", WORKOUT_HEADERS).filter(function (row) {
    return String(row.workout_id) !== workoutId;
  });
  return writeAll_("Workouts", WORKOUT_HEADERS, existing.concat(rows));
}

function hasWorkout_(id) {
  if (!id) return false;
  var rows = readObjects_("Workouts", WORKOUT_HEADERS);
  return rows.some(function (row) { return String(row.workout_id) === id; });
}
