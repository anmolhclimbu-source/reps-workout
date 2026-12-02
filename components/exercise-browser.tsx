"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpDown, Search } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatCompactSet } from "@/lib/format";
import { BODY_PARTS, CATEGORIES, type BodyPart, type Category } from "@/lib/types";
import { filterExercises, lastPerformedMap, lastSessionBest, sortExercises } from "@/lib/logic";
import { useStore } from "@/lib/store";
import { cn } from "cn";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function ExerciseBrowser({ onPick }: { onPick?: (id: string) => void }) {
  const { exercises, workouts } = useStore();
  const [query, setQuery] = useState("");
  const [bodyPart, setBodyPart] = useState<BodyPart | "Any">("Any");
  const [category, setCategory] = useState<Category | "Any">("Any");
  const [sort, setSort] = useState<"name" | "recent">("name");
  const [picking, setPicking] = useState<"body" | "category" | null>(null);
  const recent = useMemo(() => lastPerformedMap(workouts), [workouts]);

  const rows = useMemo(() => {
    const filtered = filterExercises(exercises, query, bodyPart, category);
    return sortExercises(filtered, sort, recent);
  }, [bodyPart, category, exercises, query, recent, sort]);

  const grouped = sort === "name";
  const present = new Set(rows.map((row) => row.name[0]?.toUpperCase()));

  function rowBody(id: string, name: string, part: string) {
    const last = lastSessionBest(id, workouts);
    return (
      <>
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-deep text-[11px] font-semibold tracking-wide text-faint">
          {part.slice(0, 3).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-medium">{name}</span>
          <span className="block text-sm text-faint">{part}</span>
        </span>
        {last ? <span className="shrink-0 text-sm text-faint">{formatCompactSet(last.kg, last.reps)}</span> : null}
      </>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl bg-deep px-3">
        <Search className="size-4 text-faint" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search"
          aria-label="Search exercises"
          className="h-11 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
        />
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="h-10 flex-1 truncate rounded-lg bg-deep px-3 text-left text-sm font-medium"
          onClick={() => setPicking("body")}
        >
          {bodyPart === "Any" ? "Any Body Part" : bodyPart}
        </button>
        <button
          type="button"
          className="h-10 flex-1 truncate rounded-lg bg-deep px-3 text-left text-sm font-medium"
          onClick={() => setPicking("category")}
        >
          {category === "Any" ? "Any Category" : category}
        </button>
        <button
          type="button"
          aria-label={sort === "name" ? "Sort by recent" : "Sort by name"}
          className="grid size-10 place-items-center rounded-lg bg-deep"
          onClick={() => setSort((mode) => (mode === "name" ? "recent" : "name"))}
        >
          <ArrowUpDown className="size-4" />
        </button>
      </div>

      <div className="mt-2 flex">
        <div className="min-w-0 flex-1 pr-5">
          {rows.length === 0 ? (
            <p className="px-1 py-10 text-center text-sm text-faint">No exercises match that search.</p>
          ) : grouped ? (
            LETTERS.filter((letter) => present.has(letter)).map((letter) => (
              <section key={letter} id={`letter-${letter}`} className="scroll-mt-24">
                <h2 className="px-1 pb-1 pt-4 text-sm font-medium text-faint">{letter}</h2>
                <ul>
                  {rows
                    .filter((row) => row.name[0]?.toUpperCase() === letter)
                    .map((row) => (
                      <li key={row.id} className="border-b border-border/70">
                        {onPick ? (
                          <button
                            type="button"
                            className="flex w-full items-center gap-3 py-2.5 text-left"
                            onClick={() => onPick(row.id)}
                          >
                            {rowBody(row.id, row.name, row.bodyPart)}
                          </button>
                        ) : (
                          <Link href={`/exercise?id=${row.id}`} className="flex items-center gap-3 py-2.5">
                            {rowBody(row.id, row.name, row.bodyPart)}
                          </Link>
                        )}
                      </li>
                    ))}
                </ul>
              </section>
            ))
          ) : (
            <ul className="pt-3">
              {rows.map((row) => (
                <li key={row.id} className="border-b border-border/70">
                  {onPick ? (
                    <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => onPick(row.id)}>
                      {rowBody(row.id, row.name, row.bodyPart)}
                    </button>
                  ) : (
                    <Link href={`/exercise?id=${row.id}`} className="flex items-center gap-3 py-2.5">
                      {rowBody(row.id, row.name, row.bodyPart)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        {grouped ? (
          <div className="sticky top-24 flex h-fit flex-col items-center pt-4">
            {LETTERS.map((letter) => (
              <button
                key={letter}
                type="button"
                disabled={!present.has(letter)}
                className={cn("px-1 text-[10px] leading-[13px] font-semibold", present.has(letter) ? "text-gym" : "text-faint/40")}
                onClick={() => document.getElementById(`letter-${letter}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                {letter}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <Dialog open={picking !== null} onOpenChange={(open) => !open && setPicking(null)}>
        <DialogContent className="top-auto bottom-0 max-h-[70dvh] translate-y-0 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DialogHeader>
            <DialogTitle>{picking === "body" ? "Body part" : "Category"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1">
            <FilterChoice
              label={picking === "body" ? "Any Body Part" : "Any Category"}
              selected={(picking === "body" ? bodyPart : category) === "Any"}
              onPick={() => {
                if (picking === "body") setBodyPart("Any");
                else setCategory("Any");
                setPicking(null);
              }}
            />
            {(picking === "body" ? BODY_PARTS : CATEGORIES).map((option) => (
              <FilterChoice
                key={option}
                label={option}
                selected={(picking === "body" ? bodyPart : category) === option}
                onPick={() => {
                  if (picking === "body") setBodyPart(option as BodyPart);
                  else setCategory(option as Category);
                  setPicking(null);
                }}
              />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FilterChoice({ label, selected, onPick }: { label: string; selected: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      className={cn("h-11 rounded-lg px-3 text-left text-base", selected && "bg-gym-dim text-white")}
      onClick={onPick}
    >
      {label}
    </button>
  );
}
