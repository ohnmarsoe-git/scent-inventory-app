import { Suspense } from "react";

import { ExportLink } from "@/components/reports/export-link";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { getInventoryReport } from "@/lib/domain/reports";
import { pageSlice, parsePageParam } from "@/lib/pagination";
import { formatMmk } from "@/lib/ui";

type PageProps = {
  searchParams: Promise<{ page?: string }>;
};

export default async function InventoryReportPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;
  const { page } = parsePageParam(params.page);
  const report = await getInventoryReport();
  const rows = pageSlice(report.rows, page);
  const totalRows = report.rows.length;

  return (
    <div className="page">
      <PageHeader
        title="Inventory report"
        description="Current on-hand quantity, unit cost, and value."
        backHref="/reports"
        backLabel="Reports"
      >
        <ExportLink href="/api/export/inventory" />
      </PageHeader>

      <div className="summary">
        <span className="text-muted">Total inventory value: </span>
        <span className="font-medium tabular-nums">
          {formatMmk(report.totalValue)}
        </span>
      </div>

      {!report.rows.length ? (
        <EmptyState
          title="No stock on hand"
          description="Receive purchases or import opening liquid stock."
        />
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">Product</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 font-semibold">Qty</th>
                  <th className="px-3 py-2 font-semibold">Unit cost</th>
                  <th className="px-3 py-2 font-semibold">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={`${row.product}-${row.item_type}-${row.size_ml}`}
                    className="border-b border-rule last:border-0"
                  >
                    <td className="px-3 py-3 font-medium">{row.product}</td>
                    <td className="px-3 py-3 text-muted">
                      {row.item_type}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted">
                      {row.quantity} {row.unit}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted">
                      {formatMmk(row.unit_cost)}
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {formatMmk(row.value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {rows.map((row) => (
              <div
                key={`${row.product}-${row.item_type}-${row.size_ml}`}
                className="row block text-sm"
              >
                <p className="font-medium">{row.product}</p>
                <p className="mt-1 text-muted">{row.item_type}</p>
                <p className="mt-2 tabular-nums">
                  {row.quantity} {row.unit}, {formatMmk(row.value)}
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
