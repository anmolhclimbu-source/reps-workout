/** Width of the revealed Delete control, in CSS pixels. */
export const SWIPE_REVEAL = 96;

/** Ignore the first few pixels so a vertical scroll can win. */
const SLOP = 12;

export type SwipeAxis = "undecided" | "h" | "v";

/** Horizontal only after the finger clearly moves sideways. Vertical stays a scroll. */
export function swipeAxis(dx: number, dy: number): SwipeAxis {
  if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return "undecided";
  return Math.abs(dy) > Math.abs(dx) ? "v" : "h";
}

/** Leftward offset, clamped to the row. Positive movement never opens the action. */
export function swipeOffset(startOffset: number, dx: number, widthPx: number): number {
  const width = widthPx > 0 ? widthPx : 320;
  return Math.max(-width, Math.min(0, startOffset + dx));
}

export type SwipeEnd = "delete" | "open" | "close";

/** A long swipe deletes. A short one reveals Delete. A nudge snaps shut. */
export function swipeEndAction(offsetPx: number, widthPx: number): SwipeEnd {
  const width = widthPx > 0 ? widthPx : 320;
  if (offsetPx <= -width * 0.55) return "delete";
  if (offsetPx < -SWIPE_REVEAL / 2) return "open";
  return "close";
}
