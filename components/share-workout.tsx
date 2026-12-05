"use client";

import { useEffect, useState } from "react";
import { copyText, formatWorkoutShare, shareOrCopy, type ShareWorkout } from "@/lib/share";
import { cn } from "cn";

export function ShareWorkoutButton({
  workout,
  nameOf,
  className,
}: {
  workout: ShareWorkout;
  nameOf: (exerciseId: string) => string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <>
      <button
        type="button"
        className={cn("font-semibold text-gym", className)}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const text = formatWorkoutShare(workout, nameOf);
          const nav = navigator;
          void shareOrCopy(text, {
            share: typeof nav.share === "function" ? (data) => nav.share(data) : undefined,
            copy: copyText,
          }).then((result) => {
            if (result === "copied") setCopied(true);
          });
        }}
      >
        Share
      </button>
      {copied ? (
        <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[70] flex w-[min(100%-2rem,28rem)] -translate-x-1/2 items-center justify-center rounded-2xl bg-white px-4 py-3 text-base font-semibold text-deep shadow-lg">
          Copied
        </div>
      ) : null}
    </>
  );
}
