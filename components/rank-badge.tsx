import { RANK_COLORS, SUBTIER_LABELS, type RankTier } from "@/lib/muscles";

export function RankBadge({
  tier,
  sub = 1,
  size = 88,
}: {
  tier: RankTier | null;
  sub?: 1 | 2 | 3;
  size?: number;
}) {
  const color = tier ? RANK_COLORS[tier] : "#8b95a3";
  const crowned = tier === "champion" || tier === "symmetric";
  return (
    <svg width={size} height={size * 0.82} viewBox="0 0 128 104" aria-hidden>
      <path d="M48 48 C30 38 12 44 4 58 C16 54 26 58 34 68 C26 64 16 68 8 76 C24 74 36 78 48 90 C42 74 44 58 48 48 Z" fill={color} opacity="0.95" />
      <path d="M80 48 C98 38 116 44 124 58 C112 54 102 58 94 68 C102 64 112 68 120 76 C104 74 92 78 80 90 C86 74 84 58 80 48 Z" fill={color} opacity="0.95" />
      <path d="M40 46 C28 40 18 46 14 56 C24 52 32 56 40 66 Z" fill="#fff" opacity="0.28" />
      <path d="M88 46 C100 40 110 46 114 56 C104 52 96 56 88 66 Z" fill="#fff" opacity="0.28" />
      {crowned ? (
        <path d="M46 24 L52 12 L58 22 L64 8 L70 22 L76 12 L82 24 L78 28 H50 Z" fill="#f5c542" />
      ) : null}
      <path d="M64 20 L92 34 V58 C92 78 64 96 64 96 C64 96 36 78 36 58 V34 Z" fill={color} />
      <path d="M64 28 L84 38 V58 C84 72 64 86 64 86 C64 86 44 72 44 58 V38 Z" fill="#121820" opacity="0.28" />
      {tier ? (
        <text
          x="64"
          y="62"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="16"
          fontWeight="700"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {SUBTIER_LABELS[sub - 1]}
        </text>
      ) : (
        <path d="M64 46 L67 54 H76 L69 59 L72 68 L64 63 L56 68 L59 59 L52 54 H61 Z" fill="#ffffff" />
      )}
    </svg>
  );
}
