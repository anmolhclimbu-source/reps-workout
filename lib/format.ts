const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatKg(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 100) / 100;
  return String(rounded);
}

export function formatSet(kg: number, reps: number): string {
  if (!(reps > 0)) return "—";
  if (!(kg > 0)) return `${reps} reps`;
  return `${formatKg(kg)} kg × ${reps}`;
}

export function formatCompactSet(kg: number, reps: number): string {
  if (!(reps > 0)) return "—";
  if (!(kg > 0)) return `${reps} reps`;
  return `${formatKg(kg)}×${reps}`;
}

export function formatVolume(kg: number): string {
  const rounded = Math.round(kg);
  return `${rounded.toLocaleString("en-GB")} kg`;
}

export function formatDurationMs(ms: number): string {
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))}s`;
  const total = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}

export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (hh > 0) return `${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${mm}:${String(ss).padStart(2, "0")}`;
}

export function formatRest(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const ss = s % 60;
  return `${m}:${String(ss).padStart(2, "0")}`;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatDay(ts: number): string {
  const d = new Date(ts);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatMonthLabel(ts: number): string {
  const d = new Date(ts);
  return `${MONTHS_FULL[d.getMonth()].toUpperCase()} ${d.getFullYear()}`;
}

export function formatRelative(ts: number, now = Date.now()): string {
  const diff = now - ts;
  const day = 86_400_000;
  if (diff < 0) return formatDay(ts);
  if (diff < day) return "Today";
  if (diff < 2 * day) return "Yesterday";
  const days = Math.floor(diff / day);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** Local wall time, so the sheet shows the clock time on the phone. */
export function formatSheetDate(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function localTs(y: number, m: number, d: number, h = 8, min = 0): number {
  return new Date(y, m - 1, d, h, min, 0, 0).getTime();
}
