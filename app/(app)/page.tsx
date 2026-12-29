import { MetricCard } from "@/components/dashboard/metric-card";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { getDashboardMetrics } from "@/lib/domain/pnl";

export default async function DashboardPage() {
  const metrics = await getDashboardMetrics();
  const { month } = metrics;

  const monthMetrics = [
    { label: "Total Sales", value: month.revenue },
    { label: "Customer paid", value: month.collected },
    { label: "Actual money", value: month.collectedNet },
    { label: "Payment fees", value: month.paymentFees },
    { label: "Outstanding", value: month.outstanding },
    { label: "COGS", value: month.cogs },
    { label: "Gross Profit", value: month.grossProfit },
    { label: "Expenses", value: month.expenses },
    { label: "Testers", value: month.samples },
    {
      label: "Net Profit",
      value: month.netProfit,
      emphasize: true,
    },
  ];

  const inventoryMetrics = [
    { label: "Inventory Value", value: metrics.inventoryValue, currency: true },
    { label: "Perfumes", value: metrics.perfumeCount, currency: false },
    { label: "Low Stock", value: metrics.lowStockCount, currency: false },
    {
      label: "Open Purchases",
      value: metrics.pendingPurchases,
      currency: false,
    },
  ];

  const [sales, paid, actual, fees, outstanding, cogs, gross, expenses, testers, net] =
    monthMetrics;

  return (
    <div className="page gap-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h1>Dashboard</h1>
          <p className="mt-1 text-sm text-muted">
            {month.range.label}, live sales, payments, and expenses
          </p>
        </div>
        <section aria-labelledby="quick-actions">
          <h2 id="quick-actions" className="sr-only">
            Quick actions
          </h2>
          <QuickActions />
        </section>
      </header>

      <section aria-labelledby="this-month" className="flex flex-col gap-4">
        <h2 id="this-month" className="section-title">
          This month
        </h2>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-8">
          <div className="border-t border-ink">
            <MetricCard {...sales} variant="row" />
            <MetricCard {...cogs} variant="row" />
            <MetricCard {...gross} variant="row" emphasize />
            <MetricCard {...expenses} variant="row" />
            <MetricCard {...testers} variant="row" />
            <MetricCard {...fees} variant="row" />
            <div className="border-y border-ink bg-paper-2 px-5 py-4">
              <MetricCard {...net} variant="lead" />
            </div>
          </div>
          <div className="border-t border-ink">
            <MetricCard {...paid} variant="row" />
            <MetricCard {...actual} variant="row" />
            <MetricCard {...outstanding} variant="row" />
          </div>
        </div>
      </section>

      <section aria-labelledby="inventory-metrics" className="flex flex-col gap-4">
        <h2 id="inventory-metrics" className="section-title">
          Inventory
        </h2>
        <div className="stats grid-cols-2 lg:grid-cols-4">
          {inventoryMetrics.map((metric) => (
            <MetricCard
              key={metric.label}
              label={metric.label}
              value={metric.value}
              currency={metric.currency}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
