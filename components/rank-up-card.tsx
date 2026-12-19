import { X } from "lucide-react";
import { RankBadge } from "@/components/rank-badge";
import { RANK_COLORS } from "@/lib/muscles";
import type { SessionCelebration } from "@/lib/ranks";

export function RankUpCard({
  celebration,
  onDismiss,
}: {
  celebration: SessionCelebration;
  onDismiss?: () => void;
}) {
  const hero = celebration.rankUps[0] ?? null;
  const title = hero ? "Rank up" : "New PR";
  const color = hero ? RANK_COLORS[hero.toTier] : "#ffd60a";
  const matchingPr = hero ? celebration.prs.find((pr) => pr.name === hero.name) : celebration.prs[0];
  const extras = celebration.rankUps.slice(1, 4);
  const hidden = Math.max(0, celebration.rankUps.length - 1 - extras.length);
  const otherPrs = celebration.prs.filter((pr) => pr.name !== (hero?.name ?? matchingPr?.name));

  return (
    <section
      role="status"
      aria-live="polite"
      className="relative rounded-3xl border bg-card p-4"
      style={{ borderColor: `${color}55`, boxShadow: `0 12px 32px ${color}22` }}
    >
      {onDismiss ? (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-faint"
        >
          <X className="size-4" />
        </button>
      ) : null}
      <p className="text-xs font-semibold tracking-[0.14em] text-faint uppercase">{title}</p>
      <h2 className="mt-1 pr-8 text-2xl leading-tight font-bold tracking-tight">
        {hero ? hero.name : matchingPr?.name}
      </h2>
      {hero ? (
        <p className="mt-2 text-base text-muted-foreground">
          {hero.fromLabel ? (
            <>
              From {hero.fromLabel} to <span style={{ color }} className="font-semibold">{hero.toLabel}</span>
            </>
          ) : (
            <>
              Reached <span style={{ color }} className="font-semibold">{hero.toLabel}</span>
            </>
          )}
        </p>
      ) : matchingPr ? (
        <p className="mt-2 text-base font-semibold text-gym">{matchingPr.label}</p>
      ) : null}
      {hero && matchingPr ? <p className="mt-1 text-sm text-faint">{matchingPr.label}</p> : null}
      <div className="mt-2 flex justify-center">
        <RankBadge tier={hero?.toTier ?? null} sub={hero?.toSub ?? 1} />
      </div>
      {extras.length || otherPrs.length || hidden ? (
        <ul className="mt-1 grid gap-1 text-sm text-muted-foreground">
          {extras.map((change) => (
            <li key={`${change.kind}-${change.name}`}>
              {change.name}
              {": "}
              {change.fromLabel ?? "Unranked"}
              {" → "}
              <span style={{ color: RANK_COLORS[change.toTier] }} className="font-semibold">
                {change.toLabel}
              </span>
            </li>
          ))}
          {hidden ? <li>and {hidden} more</li> : null}
          {otherPrs.map((pr) => (
            <li key={pr.name}>
              New PR · {pr.name} · {pr.label}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
