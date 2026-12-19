/** Muscle groups drawn on the body map and used for ranks. */

export const MUSCLE_IDS = [
  "chest",
  "frontDelts",
  "sideDelts",
  "rearDelts",
  "biceps",
  "triceps",
  "forearms",
  "abs",
  "traps",
  "lats",
  "lowerBack",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
] as const;

export type MuscleId = (typeof MUSCLE_IDS)[number];

export const MUSCLE_LABELS: Record<MuscleId, string> = {
  chest: "Chest",
  frontDelts: "Front delts",
  sideDelts: "Side delts",
  rearDelts: "Rear delts",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  abs: "Abs",
  traps: "Upper back",
  lats: "Lats",
  lowerBack: "Lower back",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
};

/** Top to bottom, the order of the list under the map. */
export const MUSCLE_ORDER: readonly MuscleId[] = [
  "traps",
  "frontDelts",
  "sideDelts",
  "rearDelts",
  "chest",
  "lats",
  "lowerBack",
  "biceps",
  "triceps",
  "forearms",
  "abs",
  "glutes",
  "quads",
  "hamstrings",
  "calves",
];

export type MuscleView = "front" | "back" | "both";

export const MUSCLE_VIEW: Record<MuscleId, MuscleView> = {
  chest: "front",
  frontDelts: "front",
  sideDelts: "both",
  rearDelts: "back",
  biceps: "front",
  triceps: "back",
  forearms: "both",
  abs: "front",
  traps: "back",
  lats: "back",
  lowerBack: "back",
  quads: "front",
  hamstrings: "back",
  glutes: "back",
  calves: "both",
};

export const RANK_TIERS = [
  "iron",
  "bronze",
  "silver",
  "gold",
  "emerald",
  "diamond",
  "ruby",
  "champion",
  "symmetric",
] as const;

export type RankTier = (typeof RANK_TIERS)[number];

export const RANK_TIER_LABELS: Record<RankTier, string> = {
  iron: "Iron",
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  emerald: "Emerald",
  diamond: "Diamond",
  ruby: "Ruby",
  champion: "Champion",
  symmetric: "Symmetric",
};

export const SUBTIER_LABELS = ["I", "II", "III"] as const;

export const RANK_COLORS: Record<RankTier, string> = {
  iron: "#8e8e93",
  bronze: "#c4a06a",
  silver: "#d1d1d6",
  gold: "#ffd60a",
  emerald: "#30d158",
  diamond: "#64d2ff",
  ruby: "#ff375f",
  champion: "#bf5af2",
  symmetric: "#0a84ff",
};

export type FocusStatus = "active" | "fresh" | "fading" | "needs-focus";

export const FOCUS_LABELS: Record<FocusStatus, string> = {
  active: "Active",
  fresh: "Fresh",
  fading: "Fading",
  "needs-focus": "Needs focus",
};

/** Fixed swatches for the activity scale. The body uses these hues. */
export const FOCUS_COLORS: Record<FocusStatus, string> = {
  active: "#30d158",
  fresh: "#ff9f0a",
  fading: "#8e8e93",
  "needs-focus": "#636366",
};

const FOCUS_DARK: Record<FocusStatus, string> = {
  active: "#1b7a38",
  fresh: "#8a5608",
  fading: "#48484a",
  "needs-focus": "#636366",
};

export interface StrengthRank {
  tier: RankTier;
  sub: 1 | 2 | 3;
  /** 0 = Iron I … 26 = Symmetric III. */
  index: number;
  label: string;
}

export function rankFromIndex(index: number): StrengthRank {
  const clamped = Math.max(0, Math.min(26, Math.floor(index)));
  const tier = RANK_TIERS[Math.floor(clamped / 3)]!;
  const sub = ((clamped % 3) + 1) as 1 | 2 | 3;
  return { tier, sub, index: clamped, label: `${RANK_TIER_LABELS[tier]} ${SUBTIER_LABELS[sub - 1]}` };
}

/**
 * Map a 0–1 performance fraction onto a sub-tier.
 * Below 0 is unranked. 1 is Symmetric III.
 */
export function rankFromFraction(fraction: number): StrengthRank | null {
  if (!Number.isFinite(fraction) || fraction < 0) return null;
  if (fraction >= 1) return rankFromIndex(26);
  return rankFromIndex(Math.min(26, Math.floor(fraction * 27)));
}

export function nextRank(current: StrengthRank | null): StrengthRank | null {
  if (!current) return rankFromIndex(0);
  if (current.index >= 26) return null;
  return rankFromIndex(current.index + 1);
}

/** Fraction required to enter this sub-tier. Iron I starts at 0. */
export function fractionForIndex(index: number): number {
  return Math.max(0, Math.min(26, index)) / 27;
}

export function mixHex(from: string, to: string, amount: number): string {
  const t = Math.max(0, Math.min(1, amount));
  const parse = (hex: string) => [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
  const a = parse(from);
  const b = parse(to);
  const mixed = a.map((channel, i) => Math.round(channel + (b[i]! - channel) * t));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * 0–1 brightness of a muscle in activity mode.
 * Active stays brighter than fresh, fresh brighter than fading, fading above grey,
 * no matter how many sets are in the window.
 */
export function colorLevel(status: FocusStatus, weightedSets: number): number {
  const volume = Math.max(0, Math.min(1, weightedSets / 12));
  switch (status) {
    case "active":
      return 0.8 + volume * 0.2;
    case "fresh":
      return 0.58 + volume * 0.12;
    case "fading":
      return 0.3 + volume * 0.08;
    default:
      return 0.08;
  }
}

export function focusFill(status: FocusStatus, weightedSets: number): string {
  if (status === "needs-focus") return FOCUS_COLORS["needs-focus"];
  const level = colorLevel(status, weightedSets);
  const span = status === "active" ? 0.2 : status === "fresh" ? 0.12 : 0.08;
  const min = colorLevel(status, 0);
  const volume = (level - min) / span;
  return mixHex(FOCUS_DARK[status], FOCUS_COLORS[status], 0.45 + volume * 0.55);
}

/**
 * Days since the last session that hit this muscle.
 * 0–2 active, 3–6 fresh, 7–13 fading, 14+ or never trained needs focus.
 */
export function focusStatus(daysAgo: number | null): FocusStatus {
  if (daysAgo == null || daysAgo >= 14) return "needs-focus";
  if (daysAgo >= 7) return "fading";
  if (daysAgo >= 3) return "fresh";
  return "active";
}

export function daysAgoLabel(daysAgo: number | null): string {
  if (daysAgo == null) return "Never";
  if (daysAgo <= 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${daysAgo} days ago`;
}
