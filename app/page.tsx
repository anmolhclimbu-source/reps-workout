import { Suspense } from "react";
import { Boot } from "@/components/boot";
import { StartScreen } from "@/components/screens/start-screen";

export default function Page() {
  return (
    <Suspense fallback={<Boot label="Opening your log" />}>
      <StartScreen />
    </Suspense>
  );
}
