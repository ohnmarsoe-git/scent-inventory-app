import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { MetricCard } from "@/components/dashboard/metric-card";
import { PaymentStatusPill } from "@/components/sales/payment-status-pill";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SearchFilter } from "@/components/ui/search-filter";
import { parsePageParam } from "@/lib/pagination";
import { asOne, perfumeLabel } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { formatMmk } from "@/lib/ui";

type SaleLine = {
  description?: string | null;
  size_ml?: number | string | null;
  quantity?: number | string | null;
  perfumes?: unknown;
};

function lineLabel(line: SaleLine): string {
  const name = line.description?.trim() || perfumeLabel(line.perfumes);
  const size = Number(line.size_ml);
  const qty = Number(line.quantity);
  const sizePart = Number.isFinite(size) && size > 0 ? `${size} ml` : "";
  const qtyPart = Number.isFinite(qty) && qty > 1 ? `× ${qty}` : "";
  // Description often already includes size; avoid duplicating when present.
  if (line.description?.trim()) {
    return qtyPart ? `${name} ${qtyPart}` : name;
  }
  return [name, sizePart, qtyPart].filter(Boolean).join(" ");
}

function saleItemNames(items: unknown): string {
  const lines = Array.isArray(items) ? (items as SaleLine[]) : [];
  if (!lines.length) return "—";
  return lines.map(lineLabel).join(", ");
}

function saleItemQty(items: unknown): number {
  const lines = Array.isArray(items) ? (items as SaleLine[]) : [];
  return lines.reduce((sum, line) => {
    const qty = Number(line.quantity);
    return sum + (Number.isFinite(qty) ? qty : 0);
  }, 0);
}

function saleItemMl(items: unknown): number {
  const lines = Array.isArray(items) ? (items as SaleLine[]) : [];
  return lines.reduce((sum, line) => {
    const size = Number(line.size_ml);
    const qty = Number(line.quantity);
    if (!Number.isFinite(size) || size <= 0) return sum;
    if (!Number.isFinite(qty) || qty <= 0) return sum;
    return sum + size * qty;
  }, 0);
}

function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value)
    ? String(value)
    : String(Math.round(value * 100) / 100);
}

function statusHref(status: string, q: string) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  const query = params.toString();
  return query ? `/sales/orders?${query}` : "/sales/orders";
}

type PageProps = {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
};

export default async function SalesOrdersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = params.status?.trim() ?? "";
  const { page, from, to } = parsePageParam(params.page);
  const supabase = await createClient();

  let matchedIds: string[] | null = null;
  if (q) {
    const pattern = `%${q}%`;
    const [byNumber, byDescription, byCustomer, byPerfume] = await Promise.all([
      supabase
        .from("sales")
        .select("id")
        .eq("is_voided", false)
        .ilike("sale_number", pattern),
      supabase.from("sale_items").select("sale_id").ilike("description", pattern),
      supabase
        .from("sales")
        .select("id, customers!inner(name)")
        .eq("is_voided", false)
        .ilike("customers.name", pattern),
      supabase
        .from("sale_items")
        .select("sale_id, perfumes!inner(name)")
        .ilike("perfumes.name", pattern),
    ]);

    matchedIds = [
      ...new Set(
        [
          ...(byNumber.data ?? []).map((row) => row.id),
          ...(byDescription.data ?? []).map((row) => row.sale_id),
          ...(byCustomer.data ?? []).map((row) => row.id),
          ...(byPerfume.data ?? []).map((row) => row.sale_id),
        ].filter((id): id is string => Boolean(id)),
      ),
    ];
  }

  let query = supabase
    .from("sales")
    .select(
      "id, sale_number, sale_date, payment_status, total_mmk, paid_amount_mmk, remaining_amount_mmk, gross_profit_mmk, customers(name), sale_items(description, size_ml, quantity, perfumes(name, brands(name)))",
      { count: "exact" },
    )
    .eq("is_voided", false)
    .order("sale_date", { ascending: false })
    .order("created_at", { ascending: false });

  let metricsQuery = supabase
    .from("sales")
    .select("total_mmk, sale_items(size_ml, quantity)")
    .eq("is_voided", false);

  if (status) {
    query = query.eq("payment_status", status);
    metricsQuery = metricsQuery.eq("payment_status", status);
  }
  if (matchedIds) {
    if (!matchedIds.length) {
      return (
        <SalesOrdersShell q={q} status={status}>
          <EmptyState
            title="No matching sales"
            description="Try another sale number, customer, or item name."
          />
        </SalesOrdersShell>
      );
    }
    query = query.in("id", matchedIds);
    metricsQuery = metricsQuery.in("id", matchedIds);
  }

  const [{ data: sales, error, count }, { data: metricRows }] =
    await Promise.all([query.range(from, to), metricsQuery]);
  const total = count ?? 0;

  const totalSaleQty = (metricRows ?? []).reduce(
    (sum, sale) => sum + saleItemQty(sale.sale_items),
    0,
  );
  const totalSaleMl = (metricRows ?? []).reduce(
    (sum, sale) => sum + saleItemMl(sale.sale_items),
    0,
  );
  const totalSaleAmount = (metricRows ?? []).reduce(
    (sum, sale) => sum + (Number(sale.total_mmk) || 0),
    0,
  );
  const filterHint =
    q || status
      ? "For the current search and status filter."
      : "All non-voided sales.";

  return (
    <SalesOrdersShell q={q} status={status}>
      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !sales?.length ? (
        <EmptyState
          title="No sales yet"
          description="Create a sale from decant or liquid stock."
        />
      ) : (
        <>
          <div className="stats">
            <MetricCard
              label="Total sale qty"
              value={totalSaleQty}
              currency={false}
              hint={filterHint}
            />
            <MetricCard
              label="Total ml qty"
              value={totalSaleMl}
              currency={false}
              hint={`ml sold. ${filterHint}`}
            />
            <MetricCard
              label="Total sale amount"
              value={totalSaleAmount}
              emphasize
              hint={filterHint}
            />
          </div>

          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-2 py-2 font-semibold">Sale</th>
                  <th className="px-2 py-2 font-semibold">Item</th>
                  <th className="px-2 py-2 text-right font-semibold">Qty</th>
                  <th className="px-2 py-2 font-semibold">Customer</th>
                  <th className="px-2 py-2 font-semibold">Date</th>
                  <th className="px-2 py-2 text-right font-semibold">Total</th>
                  <th className="px-2 py-2 text-right font-semibold">Paid</th>
                  <th className="px-2 py-2 text-right font-semibold">Profit</th>
                  <th className="px-2 py-2 font-semibold">Status</th>
                  <th className="px-2 py-2 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => {
                  const customer =
                    asOne(sale.customers as { name?: string } | null)?.name ??
                    "Walk-in";
                  const qty = saleItemQty(sale.sale_items);
                  return (
                    <tr
                      key={sale.id}
                      className="border-b border-rule last:border-0"
                    >
                      <td className="whitespace-nowrap px-2 py-3 font-medium">
                        {sale.sale_number}
                      </td>
                      <td className="min-w-40 max-w-[16rem] px-2 py-3">
                        {saleItemNames(sale.sale_items)}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums text-muted">
                        {formatQty(qty)}
                      </td>
                      <td className="min-w-32 px-2 py-3 text-muted">
                        {customer}
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 tabular-nums text-muted">
                        {sale.sale_date}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums text-muted">
                        {formatMmk(Number(sale.total_mmk))}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        {formatMmk(Number(sale.paid_amount_mmk))}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        {formatMmk(Number(sale.gross_profit_mmk))}
                      </td>
                      <td className="px-2 py-3">
                        <PaymentStatusPill status={sale.payment_status} />
                      </td>
                      <td className="px-2 py-3 text-right">
                        <Link
                          href={`/sales/orders/${sale.id}`}
                          className="inline-flex min-h-8 items-center whitespace-nowrap font-medium text-accent underline underline-offset-2 hover:text-accent-deep"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {sales.map((sale) => {
              const customer =
                asOne(sale.customers as { name?: string } | null)?.name ??
                "Walk-in";
              const qty = saleItemQty(sale.sale_items);
              return (
                <Link
                  key={sale.id}
                  href={`/sales/orders/${sale.id}`}
                  className="row block"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{sale.sale_number}</p>
                      <p className="mt-1 text-sm">
                        {saleItemNames(sale.sale_items)}
                      </p>
                      <p className="meta mt-1 text-sm text-muted">
                        <span>{customer}</span>
                        <span className="tabular-nums">{sale.sale_date}</span>
                        <span>qty {formatQty(qty)}</span>
                      </p>
                      <p className="meta mt-1 text-sm tabular-nums">
                        <span className="font-semibold">{formatMmk(Number(sale.total_mmk))}</span>
                        <span>paid {formatMmk(Number(sale.paid_amount_mmk))}</span>
                        <span>profit {formatMmk(Number(sale.gross_profit_mmk))}</span>
                      </p>
                    </div>
                    <PaymentStatusPill status={sale.payment_status} />
                  </div>
                </Link>
              );
            })}
          </div>
          <Suspense fallback={null}>
            <PaginationBar total={total} page={page} />
          </Suspense>
        </>
      )}
    </SalesOrdersShell>
  );
}

function SalesOrdersShell({
  q,
  status,
  children,
}: {
  q: string;
  status: string;
  children: ReactNode;
}) {
  const filters = [
    { status: "", label: "All" },
    { status: "unpaid", label: "Unpaid" },
    { status: "partial", label: "Partial" },
    { status: "paid", label: "Paid" },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Sales"
        description="Revenue, COGS, and collections."
        actionHref="/sales/orders/new"
        actionLabel="New sale"
        backHref="/sales"
        backLabel="Sales"
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Suspense fallback={null}>
          <SearchFilter
            placeholder="Search sale number, customer, or item…"
            showArchivedToggle={false}
          />
        </Suspense>

        <div className="flex flex-wrap gap-2">
          {filters.map((item) => {
            const active =
              status === item.status || (!status && !item.status);
            return (
              <Link
                key={item.label}
                href={statusHref(item.status, q)}
                className={active ? "chip chip-on" : "chip"}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      {children}
    </div>
  );
}
