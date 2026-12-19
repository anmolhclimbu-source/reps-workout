"use client";

import { useRef, useState } from "react";
import { cn } from "cn";
import { SWIPE_REVEAL, swipeAxis, swipeEndAction, swipeOffset } from "@/lib/swipe";

/**
 * iOS-style swipe left. The row uses touch-action: pan-y, and the gesture
 * stays undecided until the finger is clearly horizontal, so a vertical
 * scroll is never captured.
 */
export function SwipeSetRow({
  active,
  onSwipeStart,
  onDelete,
  children,
}: {
  active: boolean;
  onSwipeStart: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  const [offset, setOffsetState] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [wasActive, setWasActive] = useState(active);
  const row = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const start = useRef<{ x: number; y: number; offset: number; id: number } | null>(null);
  const axis = useRef<"undecided" | "h" | "v">("undecided");
  const suppressClick = useRef(false);

  if (active !== wasActive) {
    setWasActive(active);
    if (!active && offset !== 0) setOffsetState(0);
  }

  function commit(next: number) {
    offsetRef.current = next;
    setOffsetState(next);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    offsetRef.current = offset;
    start.current = { x: event.clientX, y: event.clientY, offset, id: event.pointerId };
    axis.current = "undecided";
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || event.pointerId !== origin.id) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (axis.current === "undecided") {
      const next = swipeAxis(dx, dy);
      if (next === "undecided") return;
      axis.current = next;
      if (next === "v") return;
      onSwipeStart();
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (axis.current !== "h") return;
    commit(swipeOffset(origin.offset, dx, row.current?.offsetWidth ?? 0));
  }

  function finish(event: React.PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || event.pointerId !== origin.id) return;
    const horizontal = axis.current === "h";
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    start.current = null;
    axis.current = "undecided";
    setDragging(false);
    if (!horizontal) {
      if (origin.offset < 0 && Math.hypot(dx, dy) < 12) {
        commit(0);
        suppressClick.current = true;
      }
      return;
    }
    suppressClick.current = true;
    const action = swipeEndAction(offsetRef.current, row.current?.offsetWidth ?? 0);
    if (action === "delete") {
      commit(0);
      onDelete();
      return;
    }
    commit(action === "open" ? -SWIPE_REVEAL : 0);
  }

  return (
    <div ref={row} className="relative mt-1.5 overflow-hidden rounded-xl bg-card">
      <button
        type="button"
        aria-label="Delete set"
        tabIndex={offset < 0 ? 0 : -1}
        className={cn(
          "absolute inset-y-0 right-0 w-24 rounded-r-xl border-0 bg-destructive p-0 text-base font-semibold text-white",
          offset < 0 ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onDelete}
      >
        Delete
      </button>
      <div
        className={cn(
          "relative z-10 bg-card touch-pan-y [&_*]:touch-pan-y",
          !dragging && "transition-transform duration-200",
        )}
        style={{ transform: `translate3d(${offset}px, 0, 0)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {children}
      </div>
    </div>
  );
}
