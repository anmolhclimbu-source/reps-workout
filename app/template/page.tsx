import { Suspense } from "react";
import { Boot } from "@/components/boot";
import { TemplateScreen } from "@/components/screens/template-screen";

export default function Page() {
  return (
    <Suspense fallback={<Boot label="Opening template" />}>
      <TemplateScreen />
    </Suspense>
  );
}
