import { Suspense } from "react";
import { Boot } from "@/components/boot";
import { WorkoutScreen } from "@/components/screens/workout-screen";

export default function Page() {
  return (
    <Suspense fallback={<Boot label="Opening workout" />}>
      <WorkoutScreen />
    </Suspense>
  );
}
