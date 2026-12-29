import { Suspense } from "react";

import { ExportLink } from "@/components/reports/export-link";
import { PeriodFilter } from "@/components/reports/period-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { resolvePeriod, type PeriodKey } from "@/lib/domain/pnl";
import { getPurchaseReport } from "@/lib/domain/reports";
import { pageSlice, parsePageParam } from "@/lib/pagination";
import { formatMmk } from "@/lib/ui";

type PageProps = {
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
};

export default async function PurchaseReportPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const period = (params.period as PeriodKey) || "this_month";
  const { page } = parsePageParam(params.page);
  const range = resolvePeriod(period, params.from, params.to);
  const report = await getPurchaseReport(range);
  const rows = pageSlice(report.rows, page);
  const totalRows = report.rows.length;
  const exportQs = new URLSearchParams({
    period,
    ...(params.from ? { from: params.from } : {}),
    ...(params.to ? { to: params.to } : {}),
  }).toString();

  return (
    <div className="page">
      <PageHeader
        title="Purchase report"
        description={`${report.range.label}, ${report.outstandingCount} open`}
        backHref="/reports"
        backLabel="Reports"
      >
        <ExportLink href={`/api/export/purchases?${exportQs}`} />
      </PageHeader>

      <PeriodFilter
        basePath="/reports/purchases"
        period={period}
        from={params.from ?? range.from}
        to={params.to ?? range.to}
      />

      <div className="stats">
        <Stat label="Purchase amount" value={formatMmk(report.totalPurchase)} />
        <Stat label="Received (est.)" value={formatMmk(report.totalReceived)} />
        <Stat
          label="Outstanding POs"
          value={String(report.outstandingCount)}
        />
      </div>

      {!report.rows.length ? (
        <EmptyState
          title="No purchases in this period"
          description="Create a purchase order to see it here."
        />
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">PO</th>
                  <th className="px-3 py-2 font-semibold">Supplier</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Purchase</th>
                  <th className="px-3 py-2 font-semibold">Received</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.po_number}
                    className="border-b border-rule last:border-0"
                  >
                    <td className="px-3 py-3">
                      <span className="font-medium">{row.po_number}</span>
                      <span className="ml-2 text-muted">
                        {row.order_date}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {row.supplier}
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {row.status}
                      {row.outstanding ? ", open" : ""}
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {formatMmk(row.purchase_amount)}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted">
                      {formatMmk(row.received_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {rows.map((row) => (
              <div
                key={row.po_number}
                className="row block text-sm"
              >
                <p className="font-medium">
                  {row.po_number}, {row.supplier}
                </p>
                <p className="mt-1 text-muted">
                  {row.order_date}, {row.status}
                </p>
                <p className="mt-2 tabular-nums">
                  {formatMmk(row.purchase_amount)}, recv{" "}
                  {formatMmk(row.received_amount)}
                </p>
              </div>
            ))}
          </div>
          <Suspense fallback={null}>
            <PaginationBar total={totalRows} page={page} />
          </Suspense>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="stat-label">
        {label}
      </p>
      <p className="stat-value mt-1">
        {value}
      </p>
    </div>
  );
}
