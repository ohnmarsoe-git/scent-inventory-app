import { formatMmk } from "@/lib/utils";

type MetricCardProps = {
  label: string;
  value: number;
  hint?: string;
  currency?: boolean;
  emphasize?: boolean;
  variant?: "stat" | "row" | "lead";
};

export function MetricCard({
  label,
  value,
  hint,
  currency = true,
  emphasize = false,
  variant = "stat",
}: MetricCardProps) {
  const display = currency
    ? formatMmk(Number.isFinite(value) ? value : 0)
    : Number(value || 0).toLocaleString("en-US");

  if (variant === "lead") {
    return (
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold text-ink">{label}</p>
        <p
          className={`ml-auto text-3xl font-semibold leading-tight tracking-display tabular-nums sm:text-4xl ${
            value < 0 ? "text-error" : "text-ink"
          }`}
        >
          {display}
        </p>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </div>
    );
  }

  if (variant === "row") {
    return (
      <div className={`flex flex-wrap items-baseline justify-between gap-x-4 border-b border-rule px-5 py-2.5 ${emphasize ? "bg-paper-2" : ""}`}>
        <p className={`text-sm ${emphasize ? "font-semibold text-ink" : "text-ink-2"}`}>{label}</p>
        <p className="ml-auto text-sm font-semibold tabular-nums text-ink">
          {display}
        </p>
        {hint ? <p className="w-full text-xs text-muted">{hint}</p> : null}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <p className="stat-label">{label}</p>
      <p className={`stat-value mt-1 ${emphasize ? "text-accent-deep" : ""}`}>
        {display}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
