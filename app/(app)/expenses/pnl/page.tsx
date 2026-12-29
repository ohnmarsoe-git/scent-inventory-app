import { MetricCard } from "@/components/dashboard/metric-card";
import { ExportLink } from "@/components/reports/export-link";
import { PeriodFilter } from "@/components/reports/period-filter";
import { PageHeader } from "@/components/ui/page-header";
import {
  getProfitLossSummary,
  resolvePeriod,
  type PeriodKey,
} from "@/lib/domain/pnl";
import { formatMmk } from "@/lib/ui";

type PageProps = {
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
  }>;
};

export default async function ProfitLossPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const period = (params.period as PeriodKey) || "this_month";
  const range = resolvePeriod(period, params.from, params.to);
  const summary = await getProfitLossSummary(range);
  const exportQs = new URLSearchParams({
    period,
    ...(params.from ? { from: params.from } : {}),
    ...(params.to ? { to: params.to } : {}),
  }).toString();

  return (
    <div className="page">
      <PageHeader
        title="Profit & Loss"
        description={`${summary.range.label}: Revenue − COGS − testers − payment fees − operating expenses`}
        backHref="/expenses"
        backLabel="Expenses"
      >
        <ExportLink href={`/api/export/pnl?${exportQs}`} />
      </PageHeader>

      <PeriodFilter
        basePath="/expenses/pnl"
        period={period}
        from={params.from ?? summary.range.from}
        to={params.to ?? summary.range.to}
      />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className="border-t border-ink text-sm">
        <PnlRow label="Revenue (sales)" value={summary.revenue} />
        <PnlRow label="− COGS" value={summary.cogs} />
        <PnlRow label="Gross profit" value={summary.grossProfit} emphasize />
        <PnlRow label="− Operating expenses" value={summary.expenses} />
        <PnlRow label="− Testers" value={summary.samples} />
        <PnlRow label="− Payment fees" value={summary.paymentFees} />
        <PnlRow label="Net profit" value={summary.netProfit} emphasize last />
      </section>

      <section className="border-t border-ink">
        <MetricCard label="Collected (customer paid)" value={summary.collected} variant="row" />
        <MetricCard
          label="Actual money (after fees)"
          value={summary.collectedNet}
          hint={summary.paymentFees > 0 ? `Fees −${formatMmk(summary.paymentFees)}` : undefined}
          variant="row"
        />
        <MetricCard label="Outstanding (all open)" value={summary.outstanding} variant="row" />
      </section>
      </div>

      <section className="space-y-3">
        <h2 className="section-title">
          Expenses by category
        </h2>
        {!summary.expenseByCategory.length ? (
          <p className="text-sm text-muted">No expenses in this period.</p>
        ) : (
          <div className="rows">
            {summary.expenseByCategory.map((row) => (
              <div
                key={row.name}
                className="flex items-center justify-between gap-4 border-b border-rule py-3 text-sm"
              >
                <span>
                  {row.name}{" "}
                  <span className="text-muted">
                    ({row.percent.toFixed(0)}%)
                  </span>
                </span>
                <span className="tabular-nums">{formatMmk(row.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function PnlRow({
  label,
  value,
  emphasize,
  last,
}: {
  label: string;
  value: number;
  emphasize?: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 ${
        last ? "border-y border-ink py-4" : "border-b border-rule py-2.5"
      } ${emphasize ? "bg-paper-2" : ""}`}
    >
      <span className={emphasize ? "font-semibold" : "text-ink-2"}>
        {label}
      </span>
      <span
        className={`ml-auto tabular-nums ${
          last
            ? `text-2xl font-semibold leading-tight tracking-display sm:text-3xl ${value < 0 ? "text-error" : "text-ink"}`
            : emphasize
              ? "font-semibold text-ink"
              : ""
        }`}
      >
        {formatMmk(value)}
      </span>
    </div>
  );
}
