import { BASE_PATH } from "./paths";

export type UpdateResult = "updated" | "current" | "unsupported";

/** Ask the browser for a new service worker and activate it. The page reloads when it takes control. */
export async function checkForAppUpdate(): Promise<UpdateResult> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return "unsupported";
  const scope = `${BASE_PATH}/`;
  const registration = await navigator.serviceWorker.getRegistration(scope);
  if (!registration) return "unsupported";

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: UpdateResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const timer = window.setTimeout(() => finish("current"), 4000);
    const installing = registration.installing;
    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
          window.clearTimeout(timer);
          worker.postMessage({ type: "SKIP_WAITING" });
          finish("updated");
        }
      });
    };
    watch(installing);
    registration.addEventListener("updatefound", () => watch(registration.installing));
    void registration.update().catch(() => {
      window.clearTimeout(timer);
      finish("current");
    });
  });
}
