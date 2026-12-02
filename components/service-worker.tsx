"use client";

import { useEffect } from "react";
import { BASE_PATH } from "@/lib/paths";

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const scope = `${BASE_PATH}/`;
    navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope }).catch(() => undefined);
  }, []);
  return null;
}
