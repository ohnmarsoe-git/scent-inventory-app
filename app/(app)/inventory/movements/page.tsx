import { Suspense } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { parsePageParam } from "@/lib/pagination";
import { asOne, perfumeLabel } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { formatMmk } from "@/lib/ui";

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatQty(quantity: number, unit: string) {
  const rounded = Math.round(quantity * 100) / 100;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded} ${unit}`;
}

function movementItemLabel(
  item: {
    item_type?: string;
    size_ml?: number | null;
    perfumes?: unknown;
    consumables?: unknown;
  } | null,
) {
  if (!item) return "Inventory item";
  if (item.item_type === "CONSUMABLE") {
    return (
      asOne(item.consumables as { name?: string } | null)?.name ?? "Consumable"
    );
  }
  const base = perfumeLabel(item.perfumes);
  if (item.item_type === "DECANT") return `${base} (${item.size_ml}ml)`;
  return `${base} (liquid)`;
}

type PageProps = {
  searchParams: Promise<{ page?: string }>;
};

export default async function MovementsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const { page, from, to } = parsePageParam(params.page);
  const supabase = await createClient();
  const { data: movements, error, count } = await supabase
    .from("inventory_movements")
    .select(
      "id, moved_at, movement_type, quantity, unit, unit_cost_mmk, total_cost_mmk, notes, inventory_items(item_type, size_ml, perfumes(name, brands(name)), consumables(name))",
      { count: "exact" },
    )
    .order("moved_at", { ascending: false })
    .range(from, to);
  const total = count ?? 0;

  return (
    <div className="page">
      <PageHeader
        title="Stock movements"
        description="Audit trail of inventory changes."
        backHref="/inventory"
        backLabel="Inventory"
      />

      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !movements?.length ? (
        <EmptyState
          title="No movements yet"
          description="Receiving stock creates PURCHASE_RECEIPT movements."
        />
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">When</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 font-semibold">Item</th>
                  <th className="px-3 py-2 font-semibold">Qty</th>
                  <th className="px-3 py-2 font-semibold">Unit cost</th>
                  <th className="px-3 py-2 font-semibold">Total</th>
                  <th className="px-3 py-2 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((move) => {
                  const item = asOne(
                    move.inventory_items as
                      | {
                          item_type?: string;
                          size_ml?: number | null;
                          perfumes?: unknown;
                          consumables?: unknown;
                        }
                      | null,
                  );
                  return (
                    <tr
                      key={move.id}
                      className="border-b border-rule last:border-0"
                    >
                      <td className="px-3 py-3 text-muted">
                        {formatWhen(move.moved_at)}
                      </td>
                      <td className="px-3 py-3 font-medium">
                        {move.movement_type}
                      </td>
                      <td className="px-3 py-3">{movementItemLabel(item)}</td>
                      <td className="px-3 py-3 tabular-nums text-muted">
                        {formatQty(Number(move.quantity), move.unit)}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-muted">
                        {formatMmk(Number(move.unit_cost_mmk))}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-muted">
                        {formatMmk(Number(move.total_cost_mmk))}
                      </td>
                      <td className="px-3 py-3 text-muted">
                        {move.notes || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {movements.map((move) => {
              const item = asOne(
                move.inventory_items as
                  | {
                      item_type?: string;
                      size_ml?: number | null;
                      perfumes?: unknown;
                      consumables?: unknown;
                    }
                  | null,
              );
              return (
                <div
                  key={move.id}
                  className="row block"
                >
                  <p className="font-medium">{move.movement_type}</p>
                  <p className="mt-1 text-sm text-muted">
                    {formatWhen(move.moved_at)}, {movementItemLabel(item)}
                  </p>
                  <p className="mt-1 text-sm tabular-nums">
                    {formatQty(Number(move.quantity), move.unit)},{" "}
                    {formatMmk(Number(move.total_cost_mmk))}
                  </p>
                  {move.notes ? (
                    <p className="mt-2 text-sm text-muted">
                      {move.notes}
                    </p>
                  ) : null}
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
