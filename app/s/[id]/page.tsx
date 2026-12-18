import { Suspense } from "react";
import Sheet from "./sheet";

export default function ReportPage() {
  return (
    <Suspense fallback={<main className="sheet">…</main>}>
      <Sheet />
    </Suspense>
  );
}
