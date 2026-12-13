/**
 * Pixels to scroll this frame while a drag is held near the top or bottom.
 * Negative scrolls up. Zero when the pointer is in the middle of the screen.
 */
export function edgeScroll(clientY: number, viewHeight: number, edge = 160, maxSpeed = 20): number {
  const speed = (distance: number) => Math.round(maxSpeed * (1 - Math.max(0, distance) / edge));
  if (clientY < edge) return -speed(clientY);
  const fromBottom = viewHeight - clientY;
  if (fromBottom < edge) return speed(fromBottom);
  return 0;
}

/** Pointer travel along the list, including any scrolling that happened during the drag. */
export function pointerDeltaY(clientY: number, startClientY: number, scrollY: number, startScrollY: number): number {
  return clientY - startClientY + (scrollY - startScrollY);
}

/** Move the item at `from` so it occupies `to`. Other items shift to fill the gap. */
export function reorderList<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items.slice();
  const next = items.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** Vertical center of each item in a stacked list. `gap` is the space between items. */
export function listCenters(heights: number[], gap: number): number[] {
  const centers: number[] = [];
  let top = 0;
  for (let i = 0; i < heights.length; i += 1) {
    const height = heights[i] ?? 0;
    centers.push(top + height / 2);
    top += height + (i < heights.length - 1 ? gap : 0);
  }
  return centers;
}

/**
 * Index the dragged item should land on.
 * `deltaY` is how far the pointer has moved from the drag start.
 * The nearest item center wins, so a short card and a tall card both swap at the midpoint.
 */
export function dropIndex(from: number, deltaY: number, heights: number[], gap: number): number {
  const count = heights.length;
  if (count === 0) return 0;
  const origin = Math.max(0, Math.min(from, count - 1));
  const centers = listCenters(heights, gap);
  const pointer = (centers[origin] ?? 0) + deltaY;
  let best = origin;
  let bestDist = Math.abs(deltaY);
  for (let i = 0; i < count; i += 1) {
    const dist = Math.abs(pointer - (centers[i] ?? 0));
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

/** Keep a dragged card inside the list so it cannot fly off the top or bottom. */
export function clampDragDelta(from: number, deltaY: number, heights: number[], gap: number): number {
  const count = heights.length;
  if (count === 0) return 0;
  const origin = Math.max(0, Math.min(from, count - 1));
  const tops: number[] = [];
  let top = 0;
  for (let i = 0; i < count; i += 1) {
    tops.push(top);
    top += (heights[i] ?? 0) + (i < count - 1 ? gap : 0);
  }
  const min = -(tops[origin] ?? 0);
  const last = count - 1;
  const max = (tops[last] ?? 0) + (heights[last] ?? 0) - ((tops[origin] ?? 0) + (heights[origin] ?? 0));
  if (deltaY < min) return min || 0;
  if (deltaY > max) return max;
  return deltaY;
}

/**
 * How far a non-dragged row should slide while `from` is hovering over `to`.
 * The dragged row itself follows the finger; callers apply `deltaY` to it.
 */
export function dragShift(index: number, from: number, to: number, draggedHeight: number, gap: number): number {
  if (from === to || index === from) return 0;
  const span = draggedHeight + gap;
  if (to > from && index > from && index <= to) return -span;
  if (to < from && index >= to && index < from) return span;
  return 0;
}
