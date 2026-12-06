import { Suspense } from "react";
import { Boot } from "@/components/boot";
import { TemplatePreviewScreen } from "@/components/screens/template-preview-screen";

export default function Page() {
  return (
    <Suspense fallback={<Boot label="Opening template" />}>
      <TemplatePreviewScreen />
    </Suspense>
  );
}
