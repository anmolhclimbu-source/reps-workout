"use client";

/** Small dependency-free SVG charts. */

const BLUE = "#2f9bf2";
const GRID = "rgba(255,255,255,0.08)";
const TEXT = "rgba(255,255,255,0.45)";

function niceMax(max: number): number {
  if (!(max > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * pow;
}

export interface LinePoint {
  x: number;
  y: number;
  label: string;
}

export function LineChart({
  points,
  format,
  ariaLabel,
}: {
  points: LinePoint[];
  format: (y: number) => string;
  ariaLabel: string;
}) {
  if (points.length < 2) {
    return <p className="mt-3 text-sm text-faint">The chart appears after two sessions.</p>;
  }
  const W = 340;
  const H = 150;
  const L = 40;
  const R = 10;
  const T = 12;
  const B = 24;
  const ys = points.map((p) => p.y);
  const rawMin = Math.min(...ys);
  const rawMax = Math.max(...ys);
  const pad = (rawMax - rawMin) * 0.15 || rawMax * 0.1 || 1;
  const min = Math.max(0, rawMin - pad);
  const max = rawMax + pad;
  const x0 = points[0]!.x;
  const x1 = points[points.length - 1]!.x;
  const sx = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (y: number) => T + (1 - (y - min) / (max - min || 1)) * (H - T - B);
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
  const ticks = [min, (min + max) / 2, max];
  const last = points[points.length - 1]!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={ariaLabel}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke={GRID} />
          <text x={L - 6} y={sy(t) + 4} fontSize="10" textAnchor="end" fill={TEXT}>
            {format(t)}
          </text>
        </g>
      ))}
      <path d={d} fill="none" stroke={BLUE} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={i === points.length - 1 ? 4 : 2.5} fill={BLUE}>
          <title>{`${p.label}: ${format(p.y)}`}</title>
        </circle>
      ))}
      <text x={L} y={H - 6} fontSize="10" fill={TEXT}>
        {points[0]!.label}
      </text>
      <text x={W - R} y={H - 6} fontSize="10" textAnchor="end" fill={TEXT}>
        {last.label}
      </text>
    </svg>
  );
}

export interface Bar {
  label: string;
  value: number;
}

export function BarChart({
  bars,
  format,
  ariaLabel,
  highlightLast = true,
}: {
  bars: Bar[];
  format: (v: number) => string;
  ariaLabel: string;
  highlightLast?: boolean;
}) {
  const W = 340;
  const H = 140;
  const L = 40;
  const R = 6;
  const T = 10;
  const B = 22;
  const max = niceMax(Math.max(0, ...bars.map((b) => b.value)));
  const slot = (W - L - R) / Math.max(1, bars.length);
  const bw = Math.max(4, slot * 0.62);
  const sy = (v: number) => T + (1 - v / max) * (H - T - B);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={ariaLabel}>
      {[0, max / 2, max].map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke={GRID} />
          <text x={L - 6} y={sy(t) + 4} fontSize="10" textAnchor="end" fill={TEXT}>
            {format(t)}
          </text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = L + i * slot + (slot - bw) / 2;
        const y = sy(b.value);
        const last = highlightLast && i === bars.length - 1;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={Math.max(0, H - B - y)} rx="2" fill={BLUE} opacity={last ? 1 : 0.55}>
              <title>{`${b.label}: ${format(b.value)}`}</title>
            </rect>
            {(bars.length - 1 - i) % 3 === 0 ? (
              <text x={x + bw / 2} y={H - 6} fontSize="9" textAnchor="middle" fill={TEXT}>
                {b.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
