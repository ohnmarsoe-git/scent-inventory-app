import { cn } from "@/lib/ui";
import { PAYMENT_STATUS_LABELS } from "@/lib/validations/sales";

const tone: Record<string, string> = {
  unpaid: "text-error",
  partial: "text-ink",
  paid: "text-success",
  overpaid: "text-ink",
};

export function PaymentStatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "tag",
        tone[status] ?? "text-ink-2",
      )}
    >
      {PAYMENT_STATUS_LABELS[status] ?? status}
    </span>
  );
}
