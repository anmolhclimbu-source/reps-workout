"use client";

import { useEffect } from "react";
import { BASE_PATH } from "@/lib/paths";

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    const onControllerChange = () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const scope = `${BASE_PATH}/`;
    void navigator.serviceWorker
      .register(`${BASE_PATH}/sw.js`, { scope, updateViaCache: "none" })
      .then((registration) => {
        const refresh = () => {
          void registration.update();
        };
        refresh();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") refresh();
        });
        const waiting = registration.waiting;
        if (waiting && navigator.serviceWorker.controller) {
          waiting.postMessage({ type: "SKIP_WAITING" });
        }
      })
      .catch(() => undefined);

    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);
  return null;
}
