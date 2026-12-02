let sentinel: WakeLockSentinel | null = null;

export function wakeLockSupported(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

export async function acquireWakeLock(): Promise<"ok" | "unsupported" | "failed"> {
  if (!wakeLockSupported()) return "unsupported";
  try {
    sentinel = await navigator.wakeLock.request("screen");
    sentinel.addEventListener("release", () => {
      sentinel = null;
    });
    return "ok";
  } catch {
    return "failed";
  }
}

export async function releaseWakeLock(): Promise<void> {
  try {
    await sentinel?.release();
  } catch {
    /* already released */
  }
  sentinel = null;
}
