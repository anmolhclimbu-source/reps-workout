"use client";

import { ServiceWorker } from "@/components/service-worker";
import { Shell } from "@/components/shell";
import { StoreProvider } from "@/lib/store";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider>
      <ServiceWorker />
      <Shell>{children}</Shell>
    </StoreProvider>
  );
}
