import { TriangleAlert } from "lucide-react";
import { COPY } from "@/lib/copy";

export function DroppedNotice() {
  return (
    <p role="status" className="flex items-start gap-2.5 rounded-md border border-warning-border bg-warning-bg px-3 py-2.5 text-[0.875rem] text-warning-text">
      <TriangleAlert className="mt-0.5 size-[18px] flex-none text-warning-icon" aria-hidden />
      {COPY.dropped}
    </p>
  );
}
