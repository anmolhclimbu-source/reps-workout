"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Dumbbell, Plus, Settings, User } from "lucide-react";
import { Boot } from "@/components/boot";
import { RestHost } from "@/components/rest-host";
import { normalizePath } from "@/lib/paths";
import { useStore } from "@/lib/store";
import { cn } from "cn";

const TABS = [
  { href: "/profile", label: "Profile", icon: User, match: (path: string) => path.startsWith("/profile") },
  { href: "/history", label: "History", icon: Clock, match: (path: string) => path.startsWith("/history") },
  { href: "/", label: "Start Workout", icon: Plus, match: (path: string) => path === "/" },
  { href: "/exercises", label: "Exercises", icon: Dumbbell, match: (path: string) => path.startsWith("/exercise") },
  { href: "/settings", label: "Settings", icon: Settings, match: (path: string) => path.startsWith("/settings") },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { ready, dbError } = useStore();
  const path = normalizePath(usePathname() || "/");
  const hideTabs = path.startsWith("/workout") || path.startsWith("/template");

  if (!ready) return <Boot />;
  if (dbError) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-[480px] place-items-center bg-background px-6 text-center">
        <div>
          <p className="text-2xl font-bold">Storage is blocked</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{dbError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-background text-foreground">
      <div className="safe-area-shield" aria-hidden="true" />
      {children}
      <RestHost />
      {hideTabs ? null : (
        <nav
          className="fixed bottom-0 left-1/2 z-20 flex w-full max-w-[480px] -translate-x-1/2 border-t-[0.5px] border-white/8 bg-[rgba(23,25,29,0.88)] pb-[env(safe-area-inset-bottom)] backdrop-blur-[20px]"
          aria-label="Primary"
        >
          {TABS.map((tab) => {
            const active = tab.match(path);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium tracking-tight",
                  active ? "text-gym" : "text-[#a6acb8]",
                )}
              >
                <Icon className={cn(tab.label === "Start Workout" ? "size-7" : "size-6")} strokeWidth={active ? 2.2 : 1.8} />
                {tab.label}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
