import { MUSCLE_LABELS, type MuscleId } from "@/lib/muscles";

type Side = "front" | "back";

interface Region {
  id: MuscleId;
  d: string;
  mirror?: boolean;
}

/** Head, neck, and the gaps between muscles. Arms and legs are their own shapes so the outline cannot cross itself. */
const HEAD = "M100 16 C118 16 132 30 130 48 C128 64 116 74 108 80 L92 80 C84 74 72 64 70 48 C68 30 82 16 100 16 Z";

const FRONT: Region[] = [
  {
    id: "frontDelts",
    mirror: true,
    d: "M118 86 C136 78 154 90 152 110 C150 124 136 128 122 116 C112 106 110 92 118 86 Z",
  },
  {
    id: "sideDelts",
    mirror: true,
    d: "M146 100 C160 106 168 124 162 142 C156 154 142 150 140 134 C138 118 138 106 146 100 Z",
  },
  {
    id: "chest",
    mirror: true,
    d: "M99 108 C97 98 82 94 70 106 C60 118 60 146 70 164 C80 176 96 172 99 158 Z",
  },
  {
    id: "biceps",
    mirror: true,
    d: "M142 132 C156 140 162 166 154 192 C148 206 134 200 132 182 C130 158 132 140 142 132 Z",
  },
  {
    id: "forearms",
    mirror: true,
    d: "M140 188 C154 198 158 232 148 268 C142 282 128 274 126 252 C124 224 128 198 140 188 Z",
  },
  {
    id: "abs",
    d: "M78 172 H122 C126 172 128 184 126 198 V236 C126 254 116 262 100 262 C84 262 74 254 74 236 V198 C72 184 74 172 78 172 Z",
  },
  {
    id: "quads",
    mirror: true,
    d: "M106 270 C124 262 146 276 144 322 C142 368 132 404 118 398 C104 392 100 346 102 306 C102 286 102 274 106 270 Z",
  },
  {
    id: "calves",
    mirror: true,
    d: "M112 408 C128 400 140 422 134 456 C130 470 116 466 112 446 C108 424 104 414 112 408 Z",
  },
];

const BACK: Region[] = [
  {
    id: "traps",
    d: "M100 84 C74 92 60 112 72 138 C82 156 100 166 118 156 C130 138 140 112 126 92 C118 84 108 82 100 84 Z",
  },
  {
    id: "rearDelts",
    mirror: true,
    d: "M116 90 C136 82 156 96 152 118 C148 134 132 136 120 122 C110 110 108 96 116 90 Z",
  },
  {
    id: "sideDelts",
    mirror: true,
    d: "M148 108 C162 116 168 136 160 154 C152 166 138 156 140 138 C142 122 142 112 148 108 Z",
  },
  {
    id: "triceps",
    mirror: true,
    d: "M140 134 C156 144 162 172 152 200 C146 214 132 206 130 186 C128 160 130 142 140 134 Z",
  },
  {
    id: "forearms",
    mirror: true,
    d: "M136 206 C150 216 154 246 144 276 C138 288 126 280 124 260 C122 236 126 214 136 206 Z",
  },
  {
    id: "lats",
    mirror: true,
    d: "M100 150 C120 146 142 164 146 192 C148 220 136 244 118 252 C108 256 100 244 100 224 Z",
  },
  {
    id: "lowerBack",
    d: "M78 236 H122 C120 260 112 276 100 282 C88 276 80 260 78 236 Z",
  },
  {
    id: "glutes",
    mirror: true,
    d: "M102 278 C104 268 124 264 138 280 C148 296 144 330 126 342 C112 350 100 334 100 312 Z",
  },
  {
    id: "hamstrings",
    mirror: true,
    d: "M108 348 C124 340 142 356 140 398 C138 436 126 458 114 450 C102 442 98 396 104 362 Z",
  },
  {
    id: "calves",
    mirror: true,
    d: "M114 420 C130 410 142 432 134 464 C128 478 114 472 110 452 C106 432 106 424 114 420 Z",
  },
];

const LIMBS = ["M150 108 C164 116 170 150 164 186 C158 210 146 214 140 196 C132 160 136 124 150 108 Z", "M144 204 C158 214 162 248 152 278 C146 290 134 282 132 262 C130 236 134 214 144 204 Z"];

export function BodyFigure({
  side,
  colorFor,
  glowFor,
  selected,
  onSelect,
}: {
  side: Side;
  colorFor: (id: MuscleId) => string;
  glowFor: (id: MuscleId) => boolean;
  selected: MuscleId | null;
  onSelect: (id: MuscleId) => void;
}) {
  const label = side === "front" ? "Front" : "Back";
  const regions = side === "front" ? FRONT : BACK;
  return (
    <svg viewBox="0 0 200 500" className="h-auto w-[220px] max-w-full" role="group" aria-label={`${label} body`}>
      <path d={HEAD} fill="#48484a" />
      <path d="M70 96 C62 130 66 180 74 220 C80 250 70 268 78 286 H122 C130 268 120 250 126 220 C134 180 138 130 130 96 C114 88 86 88 70 96 Z" fill="#2c2c2e" />
      <rect x="90" y="64" width="20" height="40" rx="9" fill="#3a3a3c" />
      {LIMBS.map((d) => (
        <g key={d}>
          <path d={d} fill="#3a3a3c" />
          <path d={d} fill="#3a3a3c" transform="translate(200 0) scale(-1 1)" />
        </g>
      ))}
      <ellipse cx="122" cy="470" rx="16" ry="7" fill="#3a3a3c" />
      <ellipse cx="78" cy="470" rx="16" ry="7" fill="#3a3a3c" />
      <ellipse cx="146" cy="286" rx="9" ry="11" fill="#3a3a3c" />
      <ellipse cx="54" cy="286" rx="9" ry="11" fill="#3a3a3c" />
      {regions.map((region) => {
        const fill = colorFor(region.id);
        const glow = glowFor(region.id);
        const active = selected === region.id;
        return (
          <g
            key={region.id}
            role="button"
            tabIndex={0}
            aria-label={MUSCLE_LABELS[region.id]}
            aria-pressed={active}
            data-muscle={region.id}
            className="cursor-pointer outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            onClick={() => onSelect(region.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(region.id);
              }
            }}
          >
            <MusclePath d={region.d} fill={fill} glow={glow} selected={active} />
            {region.mirror ? <MusclePath d={region.d} fill={fill} glow={glow} selected={active} mirror /> : null}
          </g>
        );
      })}
    </svg>
  );
}

function MusclePath({
  d,
  fill,
  glow,
  selected,
  mirror = false,
}: {
  d: string;
  fill: string;
  glow: boolean;
  selected: boolean;
  mirror?: boolean;
}) {
  return (
    <path
      d={d}
      fill={fill}
      stroke={selected ? "#f5f5f7" : "#1c1c1e"}
      strokeWidth={selected ? 1.8 : 0.9}
      strokeLinejoin="round"
      transform={mirror ? "translate(200 0) scale(-1 1)" : undefined}
      style={glow ? { filter: `drop-shadow(0 0 3px ${fill}66)` } : undefined}
    />
  );
}
