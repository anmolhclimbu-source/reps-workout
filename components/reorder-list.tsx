"use client";

import { createContext, useContext, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";
import { moveItem } from "@/lib/logic";
import { clampDragDelta, dragShift, dropIndex, edgeScroll, pointerDeltaY } from "@/lib/reorder";
import { cn } from "cn";

interface DragVisual {
  from: number;
  to: number;
  deltaY: number;
  heights: number[];
}

interface ReorderContextValue {
  start: (event: ReactPointerEvent<HTMLElement>, index: number) => void;
  moveBy: (index: number, dir: -1 | 1) => void;
}

const ReorderContext = createContext<ReorderContextValue | null>(null);

export function ReorderList<T extends { id: string }>({
  items,
  gap,
  className,
  onReorder,
  renderItem,
}: {
  items: T[];
  /** Pixel gap between cards. Must match the list's CSS gap. */
  gap: number;
  className?: string;
  onReorder: (items: T[]) => void;
  renderItem: (item: T, index: number) => ReactNode;
}) {
  const itemRefs = useRef(new Map<string, HTMLDivElement>());
  const itemsRef = useRef(items);
  const onReorderRef = useRef(onReorder);
  const gapRef = useRef(gap);
  itemsRef.current = items;
  onReorderRef.current = onReorder;
  gapRef.current = gap;
  const [drag, setDrag] = useState<DragVisual | null>(null);
  const session = useRef<{ cleanup: () => void } | null>(null);

  useEffect(() => {
    return () => session.current?.cleanup();
  }, []);

  const api: ReorderContextValue = {
    start(event, index) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (session.current) return;
      const list = itemsRef.current;
      if (index < 0 || index >= list.length) return;
      if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true });
      event.preventDefault();
      event.stopPropagation();
      const heights = list.map((item) => itemRefs.current.get(item.id)?.getBoundingClientRect().height ?? 0);
      const pointerId = event.pointerId;
      const startY = event.clientY;
      const startScroll = window.scrollY;
      const listGap = gapRef.current;
      let to = index;
      let deltaY = 0;
      const body = document.body;
      const previousTouchAction = body.style.touchAction;
      const previousUserSelect = body.style.userSelect;
      body.style.touchAction = "none";
      body.style.userSelect = "none";

      const paint = () => setDrag({ from: index, to, deltaY, heights });
      let finished = false;
      let frame = 0;
      let clientY = startY;
      const apply = () => {
        const nextDelta = clampDragDelta(index, pointerDeltaY(clientY, startY, window.scrollY, startScroll), heights, listGap);
        const nextTo = dropIndex(index, nextDelta, heights, listGap);
        if (nextDelta === deltaY && nextTo === to) return;
        deltaY = nextDelta;
        to = nextTo;
        paint();
      };
      const tick = () => {
        if (finished) return;
        const speed = edgeScroll(clientY, window.innerHeight);
        if (speed) window.scrollBy(0, speed);
        apply();
        frame = window.requestAnimationFrame(tick);
      };
      const end = (commit: boolean) => {
        if (finished) return;
        finished = true;
        window.cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        body.style.touchAction = previousTouchAction;
        body.style.userSelect = previousUserSelect;
        session.current = null;
        setDrag(null);
        if (commit && to !== index) {
          const current = itemsRef.current;
          if (index < current.length && to < current.length) {
            const next = current.slice();
            const [item] = next.splice(index, 1);
            next.splice(to, 0, item as T);
            onReorderRef.current(next);
          }
        }
      };
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        if (moveEvent.cancelable) moveEvent.preventDefault();
        clientY = moveEvent.clientY;
        apply();
      };
      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        end(true);
      };
      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        end(false);
      };
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      session.current = { cleanup: () => end(false) };
      frame = window.requestAnimationFrame(tick);
      paint();
    },
    moveBy(index, dir) {
      const current = itemsRef.current;
      const next = moveItem(current, index, dir);
      if (next === current) return;
      onReorderRef.current(next);
    },
  };

  const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <ReorderContext.Provider value={api}>
      <div className={cn("grid", className)} style={{ gap }}>
        {items.map((item, index) => {
          const dragging = drag?.from === index;
          const offset = drag
            ? dragging
              ? drag.deltaY
              : dragShift(index, drag.from, drag.to, drag.heights[drag.from] ?? 0, gap)
            : 0;
          return (
            <div
              key={item.id}
              ref={(node) => {
                if (node) itemRefs.current.set(item.id, node);
                else itemRefs.current.delete(item.id);
              }}
              style={{
                transform: offset ? `translate3d(0, ${offset}px, 0)` : undefined,
                transition: dragging || reduceMotion || !drag ? undefined : "transform 180ms ease",
                zIndex: dragging ? 30 : undefined,
                position: "relative",
              }}
              className={cn(dragging && "rounded-2xl shadow-[0_16px_40px_rgba(0,0,0,0.45)]")}
            >
              {renderItem(item, index)}
            </div>
          );
        })}
      </div>
    </ReorderContext.Provider>
  );
}

export function DragHandle({ index, label }: { index: number; label: string }) {
  const reorder = useContext(ReorderContext);
  return (
    <button
      type="button"
      draggable={false}
      aria-label={`Reorder ${label}`}
      aria-keyshortcuts="ArrowUp ArrowDown"
      title="Drag to reorder. Arrow keys move it."
      className="grid size-11 shrink-0 touch-none place-items-center rounded-lg text-faint select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gym active:bg-deep"
      onPointerDown={(event) => reorder?.start(event, index)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        reorder?.moveBy(index, event.key === "ArrowUp" ? -1 : 1);
      }}
    >
      <GripVertical className="size-5" />
    </button>
  );
}

export function MoveButtons({
  index,
  count,
  label,
  onMove,
}: {
  index: number;
  count: number;
  label: string;
  onMove: (dir: -1 | 1) => void;
}) {
  return (
    <div className="flex shrink-0">
      <button
        type="button"
        aria-label={`Move ${label} up`}
        disabled={index === 0}
        className="grid size-9 place-items-center disabled:opacity-30"
        onClick={() => onMove(-1)}
      >
        <ChevronUp className="size-4" />
      </button>
      <button
        type="button"
        aria-label={`Move ${label} down`}
        disabled={index >= count - 1}
        className="grid size-9 place-items-center disabled:opacity-30"
        onClick={() => onMove(1)}
      >
        <ChevronDown className="size-4" />
      </button>
    </div>
  );
}
