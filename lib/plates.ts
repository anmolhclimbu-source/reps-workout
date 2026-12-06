export const BAR_KG = 20;
export const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export interface PlateLoad {
  totalKg: number;
  barKg: number;
  /** Plates for ONE side, heaviest first. */
  perSide: number[];
  /** What the bar and plates actually add up to. */
  loadedKg: number;
  /** Total minus loaded, when the total cannot be made exactly. */
  shortKg: number;
  /** True when the total is at or below the empty bar. */
  barOnly: boolean;
}

/**
 * Plates per side for a barbell total (kg). Greedy from the heaviest plate,
 * which is exact for this plate set whenever (total − bar) is a multiple of 2.5.
 * Otherwise it loads the nearest lower weight and reports the shortfall.
 */
export function platesFor(totalKg: number, barKg = BAR_KG, plates: readonly number[] = PLATES_KG): PlateLoad {
  const total = Math.max(0, Number.isFinite(totalKg) ? totalKg : 0);
  if (total <= barKg) {
    return { totalKg: total, barKg, perSide: [], loadedKg: barKg, shortKg: 0, barOnly: true };
  }
  // Work in hundredths to dodge float drift (1.25 kg plates).
  let side = Math.round(((total - barKg) / 2) * 100);
  const perSide: number[] = [];
  for (const plate of plates) {
    const p = Math.round(plate * 100);
    while (side >= p) {
      perSide.push(plate);
      side -= p;
    }
  }
  const loadedKg = barKg + 2 * perSide.reduce((sum, p) => sum + p, 0);
  return {
    totalKg: total,
    barKg,
    perSide,
    loadedKg: Math.round(loadedKg * 100) / 100,
    shortKg: Math.round((total - loadedKg) * 100) / 100,
    barOnly: false,
  };
}

/** "25 + 10 + 1.25 per side" or "Empty bar". */
export function formatPlates(load: PlateLoad): string {
  if (load.barOnly) return "Empty bar";
  if (load.perSide.length === 0) return "Empty bar";
  const groups: string[] = [];
  let i = 0;
  while (i < load.perSide.length) {
    const plate = load.perSide[i]!;
    let n = 0;
    while (load.perSide[i] === plate) {
      n += 1;
      i += 1;
    }
    groups.push(n > 1 ? `${n}×${plate}` : String(plate));
  }
  return `${groups.join(" + ")} per side`;
}

export function usesPlates(category: string | undefined): boolean {
  return category === "Barbell";
}
