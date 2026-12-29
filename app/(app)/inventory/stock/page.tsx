import { Suspense } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SearchFilter } from "@/components/ui/search-filter";
import { pageSlice, parsePageParam } from "@/lib/pagination";
import { asOne, perfumeLabel } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { formatMmk } from "@/lib/ui";

type StockRow = {
  id: string;
  item_type: string;
  quantity_on_hand: number | string;
  avg_unit_cost_mmk: number | string;
  unit: string;
  size_ml: number | null;
  perfumes?: unknown;
  consumables?: unknown;
};

function stockLabel(item: {
  item_type: string;
  size_ml: number | null;
  perfumes?: unknown;
  consumables?: unknown;
}) {
  if (item.item_type === "CONSUMABLE") {
    return (
      asOne(item.consumables as { name?: string } | null)?.name ?? "Consumable"
    );
  }
  const base = perfumeLabel(item.perfumes);
  if (item.item_type === "DECANT") {
    return `${base} (${item.size_ml}ml decant)`;
  }
  return `${base} (liquid)`;
}

function matchesQuery(item: StockRow, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  const label = stockLabel(item).toLowerCase();
  if (label.includes(needle)) return true;

  const perfume = asOne(
    item.perfumes as
      | { name?: string; brands?: { name?: string } | { name?: string }[] }
      | null,
  );
  if (perfume?.name?.toLowerCase().includes(needle)) return true;
  const brand = asOne(perfume?.brands)?.name;
  if (brand?.toLowerCase().includes(needle)) return true;

  const consumable = asOne(item.consumables as { name?: string } | null)?.name;
  if (consumable?.toLowerCase().includes(needle)) return true;

  return false;
}

type PageProps = {
  searchParams: Promise<{ q?: string; stock?: string; page?: string }>;
};

export default async function StockPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const showOutOfStock = params.stock === "out";
  const { page } = parsePageParam(params.page);
  const supabase = await createClient();
  let query = supabase
    .from("inventory_items")
    .select(
      "id, item_type, quantity_on_hand, avg_unit_cost_mmk, unit, size_ml, perfumes(name, brands(name)), consumables(name)",
    )
    .order("item_type")
    .order("updated_at", { ascending: false });

  query = showOutOfStock
    ? query.eq("quantity_on_hand", 0)
    : query.gt("quantity_on_hand", 0);

  const { data: items, error } = await query;

  const filtered = ((items ?? []) as StockRow[]).filter((item) =>
    matchesQuery(item, q),
  );
  const total = filtered.length;
  const rows = pageSlice(filtered, page);
  const totalValue = filtered.reduce(
    (sum, item) =>
      sum + Number(item.quantity_on_hand) * Number(item.avg_unit_cost_mmk),
    0,
  );

  return (
    <div className="page">
      <PageHeader
        title="Stock on hand"
        description="Current perfume liquid, decants, and consumable balances."
        backHref="/inventory"
        backLabel="Inventory"
      />

      <Suspense fallback={null}>
        <SearchFilter
          placeholder="Search item name…"
          showArchivedToggle={false}
          showOutOfStockToggle
        />
      </Suspense>

      <div className="summary flex flex-wrap items-center gap-x-6 gap-y-1">
        {showOutOfStock ? (
          <span>
            <span className="text-muted">Out of stock: </span>
            <span className="font-semibold tabular-nums">
              {rows.length} item{rows.length === 1 ? "" : "s"}
            </span>
          </span>
        ) : (
          <span>
            <span className="text-muted">Inventory value: </span>
            <span className="font-semibold tabular-nums">
              {formatMmk(totalValue)}
            </span>
          </span>
        )}
        <a href="/inventory/movements" className="whitespace-nowrap font-medium text-accent underline">
          View movements
        </a>
        {q ? (
          <>
            <span className="text-muted">
              Showing {rows.length} match{rows.length === 1 ? "" : "es"}
            </span>
          </>
        ) : null}
      </div>

      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !rows.length ? (
        <EmptyState
          title={
            q
              ? "No matching stock"
              : showOutOfStock
                ? "Nothing out of stock"
                : "No stock yet"
          }
          description={
            q
              ? "Try another perfume, brand, or consumable name."
              : showOutOfStock
                ? "Items with zero quantity on hand will appear here."
                : "Receive a purchase order to add perfume liquid (ml) to inventory."
          }
        />
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">Item</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 text-right font-semibold">Qty</th>
                  <th className="px-3 py-2 text-right font-semibold">Avg cost</th>
                  <th className="px-3 py-2 text-right font-semibold">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => {
                  const label = stockLabel(item);
                  const qty = Number(item.quantity_on_hand);
                  const avg = Number(item.avg_unit_cost_mmk);
                  const soldOut = qty <= 0;
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-rule last:border-0"
                    >
                      <td className="px-3 py-3 font-medium">
                        {label}
                        {soldOut ? (
                          <span className="ml-2 text-xs font-normal text-muted">
                            Sold out
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-muted">
                        {item.item_type}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted">
                        {qty} {item.unit}
                        {item.size_ml ? ` (${item.size_ml}ml)` : ""}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted">
                        {formatMmk(avg)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatMmk(qty * avg)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {rows.map((item) => {
              const qty = Number(item.quantity_on_hand);
              const avg = Number(item.avg_unit_cost_mmk);
              const soldOut = qty <= 0;
              return (
                <div
                  key={item.id}
                  className="row block"
                >
                  <p className="font-medium">
                    {stockLabel(item)}
                    {soldOut ? (
                      <span className="ml-2 text-xs font-normal text-muted">
                        Sold out
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {item.item_type}, {qty} {item.unit}
                  </p>
                  <p className="mt-1 text-sm tabular-nums">
                    {formatMmk(qty * avg)}{" "}
                    <span className="text-muted">
                      ({formatMmk(avg)}/{item.unit})
                    </span>
                  </p>
                </div>
              );
            })}
          </div>
          <Suspense fallback={null}>
            <PaginationBar total={total} page={page} />
          </Suspense>
        </>
      )}
    </div>
  );
}
