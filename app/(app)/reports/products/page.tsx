import { Suspense } from "react";

import { ExportLink } from "@/components/reports/export-link";
import { PeriodFilter } from "@/components/reports/period-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SearchFilter } from "@/components/ui/search-filter";
import { resolvePeriod, type PeriodKey } from "@/lib/domain/pnl";
import { getProductProfitReport } from "@/lib/domain/reports";
import { pageSlice, parsePageParam } from "@/lib/pagination";
import { formatMmk } from "@/lib/ui";

type PageProps = {
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
    q?: string;
    page?: string;
  }>;
};

export default async function ProductProfitReportPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;
  const period = (params.period as PeriodKey) || "this_month";
  const q = params.q?.trim() ?? "";
  const { page } = parsePageParam(params.page);
  const range = resolvePeriod(period, params.from, params.to);
  const report = await getProductProfitReport(range);
  const needle = q.toLowerCase();
  const filtered = q
    ? report.rows.filter((row) => row.perfume.toLowerCase().includes(needle))
    : report.rows;
  const rows = pageSlice(filtered, page);
  const totalRows = filtered.length;
  const mlSold = filtered.reduce((sum, row) => sum + row.mlSold, 0);
  const revenue = filtered.reduce((sum, row) => sum + row.revenue, 0);
  const cogs = filtered.reduce((sum, row) => sum + row.cogs, 0);
  const grossProfit = filtered.reduce((sum, row) => sum + row.grossProfit, 0);
  const exportQs = new URLSearchParams({
    period,
    ...(params.from ? { from: params.from } : {}),
    ...(params.to ? { to: params.to } : {}),
    ...(q ? { q } : {}),
  }).toString();

  return (
    <div className="page">
      <PageHeader
        title="Product profit"
        description={
          q
            ? `${report.range.label}, filtered by “${q}”, ${formatMl(mlSold)} sold`
            : `${report.range.label}, ${formatMl(mlSold)} sold, full bottle cost is stock WAC × bottle size`
        }
        backHref="/reports"
        backLabel="Reports"
      >
        <ExportLink href={`/api/export/products?${exportQs}`} />
      </PageHeader>

      <Suspense fallback={null}>
        <SearchFilter
          placeholder="Search item / perfume name…"
          showArchivedToggle={false}
        />
      </Suspense>

      <PeriodFilter
        basePath="/reports/products"
        period={period}
        from={params.from ?? range.from}
        to={params.to ?? range.to}
        keepParams={{ q: q || undefined }}
      />

      {rows.length ? (
        <div className="stats">
          <Stat label="ml sold" value={formatMl(mlSold)} />
          <Stat label="Revenue" value={formatMmk(revenue)} />
          <Stat label="COGS" value={formatMmk(cogs)} />
          <Stat label="Gross profit" value={formatMmk(grossProfit)} />
        </div>
      ) : null}

      {!totalRows ? (
        <EmptyState
          title={q ? "No matching products" : "No product sales in this period"}
          description={
            q
              ? "Try another name, or switch to All time."
              : "Sell a decant or liquid to see profit by perfume."
          }
        />
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">Perfume</th>
                  <th className="px-3 py-2 font-semibold">Full bottle</th>
                  <th className="px-3 py-2 font-semibold">Bottle cost</th>
                  <th className="px-3 py-2 font-semibold">Qty sold</th>
                  <th className="px-3 py-2 font-semibold">ml sold</th>
                  <th className="px-3 py-2 font-semibold">Revenue</th>
                  <th className="px-3 py-2 font-semibold">COGS</th>
                  <th className="px-3 py-2 font-semibold">Gross profit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.perfume}
                    className="border-b border-rule last:border-0"
                  >
                    <td className="px-3 py-3 font-medium">{row.perfume}</td>
                    <td className="px-3 py-3 tabular-nums text-muted">
                      {row.bottleSizeMl ? `${row.bottleSizeMl} ml` : "—"}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted">
                      {row.bottlePurchaseCost != null
                        ? formatMmk(row.bottlePurchaseCost)
                        : "—"}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.quantity}</td>
                    <td className="px-3 py-3 tabular-nums">{formatMl(row.mlSold)}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {formatMmk(row.revenue)}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted">
                      {formatMmk(row.cogs)}
                    </td>
                    <td className="px-3 py-3 tabular-nums font-medium text-success">
                      {formatMmk(row.grossProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {rows.map((row) => (
              <div
                key={row.perfume}
                className="row block text-sm"
              >
                <p className="font-medium">{row.perfume}</p>
                <p className="mt-1 tabular-nums text-muted">
                  Full bottle{" "}
                  {row.bottleSizeMl ? `${row.bottleSizeMl} ml` : "—"}
                  {row.bottlePurchaseCost != null
                    ? `, ${formatMmk(row.bottlePurchaseCost)}`
                    : ""}
                </p>
                <p className="meta mt-2 tabular-nums text-muted">
                  <span>Qty {row.quantity}</span>
                  <span>{formatMl(row.mlSold)}</span>
                  <span>{formatMmk(row.revenue)}</span>
                  <span>COGS {formatMmk(row.cogs)}</span>
                </p>
                <p className="mt-1 tabular-nums font-medium text-success">
                  Profit {formatMmk(row.grossProfit)}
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

function formatMl(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded.toLocaleString("en-US", { maximumFractionDigits: 2 })} ml`;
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
