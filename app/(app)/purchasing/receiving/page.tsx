import Link from "next/link";
import { Suspense } from "react";

import { PoStatusPill } from "@/components/purchasing/po-status-pill";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { parsePageParam } from "@/lib/pagination";
import { asOne, perfumeLabel } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { btnPrimaryClass, btnSecondaryClass, formatMmk } from "@/lib/ui";

function itemNames(items: unknown, qtyKey: "quantity" | "quantity_bottles"): string {
  const lines = Array.isArray(items) ? items : [];
  if (!lines.length) return "—";
  return lines
    .map((line) => {
      const row = line as {
        perfumes?: unknown;
        bottle_size_ml?: number | string | null;
        quantity?: number | string | null;
        quantity_bottles?: number | string | null;
      };
      const name = perfumeLabel(row.perfumes);
      const size = Number(row.bottle_size_ml);
      const qty = Number(row[qtyKey]);
      const sizePart = Number.isFinite(size) && size > 0 ? `${size} ml` : "";
      const qtyPart = Number.isFinite(qty) && qty > 1 ? `× ${qty}` : "";
      return [name, sizePart, qtyPart].filter(Boolean).join(" ");
    })
    .join(", ");
}

function formatReceivedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString("en-GB");
}

type PageProps = {
  searchParams: Promise<{ page?: string }>;
};

export default async function ReceivingHubPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const { page, from, to } = parsePageParam(params.page);
  const supabase = await createClient();

  const [{ data: openOrders }, { data: recentReceipts, count }] =
    await Promise.all([
      supabase
        .from("purchase_orders")
        .select(
          "id, po_number, order_date, status, total_mmk, suppliers(name), purchase_order_items(quantity, bottle_size_ml, perfumes(name, brands(name)))",
        )
        .in("status", ["ordered", "partially_received"])
        .order("order_date", { ascending: true }),
      supabase
        .from("purchase_receipts")
        .select(
          "id, receipt_number, received_at, notes, purchase_orders(po_number), purchase_receipt_items(quantity_bottles, bottle_size_ml, perfumes(name, brands(name)))",
          { count: "exact" },
        )
        .order("received_at", { ascending: false })
        .range(from, to),
    ]);
  const receiptsTotal = count ?? 0;

  return (
    <div className="page">
      <PageHeader
        title="Receiving"
        description="Receive ordered perfume into liquid stock."
        backHref="/purchasing"
        backLabel="Purchasing"
      />

      <section className="space-y-3">
        <h2 className="section-title">
          Ready to receive
        </h2>
        {!openOrders?.length ? (
          <EmptyState
            title="Nothing pending"
            description="Mark a purchase order as Ordered to receive stock."
          />
        ) : (
          <>
            <div className="table-wrap hidden md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="px-3 py-2 font-semibold">PO</th>
                    <th className="px-3 py-2 font-semibold">Item</th>
                    <th className="px-3 py-2 font-semibold">Supplier</th>
                    <th className="px-3 py-2 font-semibold">Date</th>
                    <th className="px-3 py-2 font-semibold">Total</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold" />
                  </tr>
                </thead>
                <tbody>
                  {openOrders.map((order) => {
                    const supplierName =
                      asOne(order.suppliers as { name?: string } | null)
                        ?.name ?? "—";
                    return (
                      <tr
                        key={order.id}
                        className="border-b border-rule last:border-0"
                      >
                        <td className="px-3 py-3 font-medium">
                          {order.po_number}
                        </td>
                        <td className="max-w-[16rem] px-3 py-3">
                          {itemNames(order.purchase_order_items, "quantity")}
                        </td>
                        <td className="px-3 py-3 text-muted">
                          {supplierName}
                        </td>
                        <td className="px-3 py-3 text-muted">
                          {order.order_date}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-muted">
                          {formatMmk(Number(order.total_mmk))}
                        </td>
                        <td className="px-3 py-3">
                          <PoStatusPill status={order.status} />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="flex justify-end gap-2">
                            <Link
                              href={`/purchasing/orders/${order.id}`}
                              className={btnSecondaryClass}
                            >
                              View
                            </Link>
                            <Link
                              href={`/purchasing/orders/${order.id}/receive`}
                              className={btnPrimaryClass}
                            >
                              Receive
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="rows md:hidden">
              {openOrders.map((order) => {
                const supplierName =
                  asOne(order.suppliers as { name?: string } | null)?.name ??
                  "—";
                return (
                  <div
                    key={order.id}
                    className="row block"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{order.po_number}</p>
                        <p className="mt-1 text-sm">
                          {itemNames(order.purchase_order_items, "quantity")}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {supplierName}, {order.order_date},{" "}
                          {formatMmk(Number(order.total_mmk))}
                        </p>
                      </div>
                      <PoStatusPill status={order.status} />
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Link
                        href={`/purchasing/orders/${order.id}`}
                        className={btnSecondaryClass}
                      >
                        View
                      </Link>
                      <Link
                        href={`/purchasing/orders/${order.id}/receive`}
                        className={btnPrimaryClass}
                      >
                        Receive
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="section-title">
          Recent receipts
        </h2>
        {!recentReceipts?.length ? (
          <p className="text-sm text-muted">No receipts yet.</p>
        ) : (
          <>
            <div className="table-wrap hidden md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="px-3 py-2 font-semibold">Receipt</th>
                    <th className="px-3 py-2 font-semibold">PO</th>
                    <th className="px-3 py-2 font-semibold">Item</th>
                    <th className="px-3 py-2 font-semibold">Received</th>
                    <th className="px-3 py-2 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {recentReceipts.map((receipt) => {
                    const poNumber =
                      asOne(
                        receipt.purchase_orders as { po_number?: string } | null,
                      )?.po_number ?? "—";
                    return (
                      <tr
                        key={receipt.id}
                        className="border-b border-rule last:border-0"
                      >
                        <td className="px-3 py-3 font-medium">
                          {receipt.receipt_number}
                        </td>
                        <td className="px-3 py-3 text-muted">
                          {poNumber}
                        </td>
                        <td className="max-w-[16rem] px-3 py-3">
                          {itemNames(
                            receipt.purchase_receipt_items,
                            "quantity_bottles",
                          )}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-muted">
                          {formatReceivedDate(receipt.received_at)}
                        </td>
                        <td className="px-3 py-3 text-muted">
                          {receipt.notes?.trim() || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="rows md:hidden">
              {recentReceipts.map((receipt) => {
                const poNumber =
                  asOne(
                    receipt.purchase_orders as { po_number?: string } | null,
                  )?.po_number ?? "—";
                return (
                  <div
                    key={receipt.id}
                    className="row block text-sm"
                  >
                    <p className="font-medium">
                      {receipt.receipt_number}{" "}
                      <span className="font-normal text-muted">
                        {poNumber}
                      </span>
                    </p>
                    <p className="mt-1">
                      {itemNames(
                        receipt.purchase_receipt_items,
                        "quantity_bottles",
                      )}
                    </p>
                    <p className="mt-1 text-muted">
                      {formatReceivedDate(receipt.received_at)}
                      {receipt.notes?.trim()
                        ? `, ${receipt.notes.trim()}`
                        : ""}
                    </p>
                  </div>
                );
              })}
            </div>
            <Suspense fallback={null}>
              <PaginationBar total={receiptsTotal} page={page} />
            </Suspense>
          </>
        )}
      </section>
    </div>
  );
}
