import { Suspense } from "react";
import { Boot } from "@/components/boot";
import { ExerciseDetailScreen } from "@/components/screens/exercise-detail-screen";

export default function Page() {
  return (
    <Suspense fallback={<Boot label="Opening exercise" />}>
      <ExerciseDetailScreen />
    </Suspense>
  );
}
