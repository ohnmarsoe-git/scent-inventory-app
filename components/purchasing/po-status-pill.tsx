import { cn } from "@/lib/ui";
import { PO_STATUS_LABELS } from "@/lib/validations/purchasing";

const tone: Record<string, string> = {
  draft: "text-muted",
  ordered: "text-ink",
  partially_received: "text-ink",
  received: "text-success",
  cancelled: "text-error",
};

export function PoStatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "tag",
        tone[status] ?? "text-ink-2",
      )}
    >
      {PO_STATUS_LABELS[status] ?? status}
    </span>
  );
}
