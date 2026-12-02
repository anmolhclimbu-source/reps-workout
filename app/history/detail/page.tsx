import { Suspense } from "react";
import { Boot } from "@/components/boot";
import { HistoryDetailScreen } from "@/components/screens/history-detail-screen";

export default function Page() {
  return (
    <Suspense fallback={<Boot label="Opening workout" />}>
      <HistoryDetailScreen />
    </Suspense>
  );
}
