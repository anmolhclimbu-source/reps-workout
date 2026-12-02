/**
 * Rest-finished alert.
 *
 * iOS Safari does not implement navigator.vibrate, including installed home-screen
 * web apps. The beep is the alert that actually fires there. It has to be unlocked
 * by a tap (completing a set counts) and the page has to stay open — iOS will not
 * keep playing once the screen locks or Safari is backgrounded.
 */

type AudioContextCtor = typeof AudioContext;

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

/** Call from a tap so later timer beeps are allowed to play. */
export function unlockAudio(): void {
  const audio = context();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume();
  const buffer = audio.createBuffer(1, 1, 22050);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  try {
    source.start();
  } catch {
    /* already started */
  }
}

export function playRestDone(): void {
  const audio = context();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume();
  const start = audio.currentTime + 0.02;
  const beeps = [
    { at: 0, freq: 880, dur: 0.18 },
    { at: 0.28, freq: 880, dur: 0.18 },
    { at: 0.56, freq: 1175, dur: 0.42 },
  ];
  for (const beep of beeps) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(beep.freq, start + beep.at);
    const t0 = start + beep.at;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.85, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + beep.dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + beep.dur + 0.02);
  }
}

export function vibrateAlert(): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([180, 90, 180, 90, 280]);
    }
  } catch {
    /* iOS exposes nothing, or throws in a locked-down webview */
  }
}

export async function ensureNotifyPermission(): Promise<"granted" | "denied" | "unsupported" | "default"> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  const result = await Notification.requestPermission();
  if (result === "granted" || result === "denied" || result === "default") return result;
  return "default";
}

export async function notifyRest(exerciseName: string): Promise<void> {
  const body = exerciseName ? `Next up: ${exerciseName}` : "Time for the next set.";
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg && typeof Notification !== "undefined" && Notification.permission === "granted") {
      await reg.showNotification("Rest finished", { body, tag: "reps-rest" });
      return;
    }
  } catch {
    /* fall through to the page notification */
  }
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification("Rest finished", { body, tag: "reps-rest" });
    }
  } catch {
    /* iOS only shows notifications from an installed PWA, and not always then */
  }
}
