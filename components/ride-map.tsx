"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "cn";

/**
 * Draws a stored ride track on OpenStreetMap tiles with Leaflet.
 * Leaflet is loaded in the browser only (dynamic import, no SSR). Tiles load
 * on demand as the map is shown: no prefetch and no offline packs.
 */
export function RideMap({ track, className }: { track: [number, number][]; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!host.current || track.length < 2) return;
    let cancelled = false;
    let map: import("leaflet").Map | null = null;
    let timer: number | undefined;
    import("leaflet")
      .then((mod) => {
        const L = mod.default ?? mod;
        if (cancelled || !host.current) return;
        map = L.map(host.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
        map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>');
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
        }).addTo(map);
        const line = L.polyline(track, { color: "#fc4c02", weight: 4, opacity: 0.9 }).addTo(map);
        L.circleMarker(track[0]!, { radius: 6, color: "#ffffff", weight: 2, fillColor: "#22c55e", fillOpacity: 1 })
          .bindTooltip("Start")
          .addTo(map);
        L.circleMarker(track[track.length - 1]!, { radius: 6, color: "#ffffff", weight: 2, fillColor: "#ef4444", fillOpacity: 1 })
          .bindTooltip("Finish")
          .addTo(map);
        map.fitBounds(line.getBounds(), { padding: [16, 16] });
        // Dialogs animate in; measure again once they settle.
        timer = window.setTimeout(() => {
          map?.invalidateSize();
          map?.fitBounds(line.getBounds(), { padding: [16, 16] });
        }, 250);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      map?.remove();
    };
  }, [track]);

  if (track.length < 2) return null;
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-border bg-deep", className)}>
      <div ref={host} className="h-56 w-full" role="img" aria-label="Map of the ride" />
      {failed ? <p className="absolute inset-0 grid place-items-center text-sm text-faint">The map could not load. Check your connection.</p> : null}
    </div>
  );
}
