import Link from "next/link";
import { notFound } from "next/navigation";

import { DepositForm } from "@/components/purchasing/deposit-form";
import { PoStatusButton } from "@/components/purchasing/po-status-button";
import { PoStatusPill } from "@/components/purchasing/po-status-pill";
import { PageHeader } from "@/components/ui/page-header";
import {
  cancelPurchaseOrder,
  deleteDraftPurchaseOrder,
  markPurchaseOrderOrdered,
} from "@/lib/actions/purchasing";
import { createClient } from "@/lib/supabase/server";
import { btnPrimaryClass, btnSecondaryClass, formatMmk } from "@/lib/ui";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function PurchaseOrderDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: order } = await supabase
    .from("purchase_orders")
    .select(
      "*, suppliers(name), purchase_order_items(*, perfumes(name, brands(name)))",
    )
    .eq("id", id)
    .maybeSingle();

  if (!order) notFound();

  const { data: receipts } = await supabase
    .from("purchase_receipts")
    .select("id, receipt_number, received_at, notes")
    .eq("purchase_order_id", id)
    .order("received_at", { ascending: false });

  const supplierName =
    order.suppliers &&
    typeof order.suppliers === "object" &&
    "name" in order.suppliers
      ? String(order.suppliers.name)
      : "—";

  const items = Array.isArray(order.purchase_order_items)
    ? order.purchase_order_items
    : [];

  const canReceive =
    order.status === "ordered" || order.status === "partially_received";

  return (
    <div className="page">
      <PageHeader
        title={order.po_number}
        description={`${supplierName}, ${order.order_date}`}
        backHref="/purchasing/orders"
        backLabel="Purchase orders"
      />

      <div className="flex flex-wrap items-center gap-3">
        <PoStatusPill status={order.status} />
        {order.status === "draft" ? (
          <>
            <Link
              href={`/purchasing/orders/${order.id}/edit`}
              className={btnSecondaryClass}
            >
              Edit draft
            </Link>
            <PoStatusButton
              id={order.id}
              action={markPurchaseOrderOrdered}
              label="Mark ordered"
              variant="primary"
              confirmMessage="Mark this PO as ordered? You can receive stock after this."
            />
            <PoStatusButton
              id={order.id}
              action={cancelPurchaseOrder}
              label="Cancel"
              confirmMessage="Cancel this draft purchase order?"
            />
            <PoStatusButton
              id={order.id}
              action={deleteDraftPurchaseOrder}
              label="Delete"
              confirmMessage="Delete this draft purchase order permanently? This cannot be undone."
              redirectTo="/purchasing/orders"
            />
          </>
        ) : null}
        {order.status === "ordered" ? (
          <PoStatusButton
            id={order.id}
            action={cancelPurchaseOrder}
            label="Cancel"
            confirmMessage="Cancel this ordered PO? Only if nothing has been received."
          />
        ) : null}
        {canReceive ? (
          <Link
            href={`/purchasing/orders/${order.id}/receive`}
            className={btnPrimaryClass}
          >
            Receive stock
          </Link>
        ) : null}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className="grid gap-4 panel text-sm sm:grid-cols-3">
        <div className="flex justify-between gap-3 sm:block">
          <p className="text-muted">Currency</p>
          <p>
            {order.currency} @ {Number(order.exchange_rate)}
          </p>
        </div>
        <div className="flex justify-between gap-3 sm:block">
          <p className="text-muted">Expected arrival</p>
          <p>{order.expected_arrival_date || "—"}</p>
        </div>
        <div className="flex justify-between gap-3 sm:block">
          <p className="text-muted">Shipping (MMK)</p>
          <p className="tabular-nums">
            {formatMmk(Number(order.shipping_cost_mmk))}
          </p>
        </div>
        <div className="flex justify-between gap-3 sm:block">
          <p className="text-muted">Other costs (MMK)</p>
          <p className="tabular-nums">{formatMmk(Number(order.other_cost_mmk))}</p>
        </div>
        <div className="flex justify-between gap-3 sm:block">
          <p className="text-muted">Subtotal (MMK)</p>
          <p className="tabular-nums">{formatMmk(Number(order.subtotal_mmk))}</p>
        </div>
        <div className="flex justify-between gap-3 sm:block">
          <p className="text-muted">Total (MMK)</p>
          <p className="font-medium tabular-nums">
            {formatMmk(Number(order.total_mmk))}
          </p>
        </div>
        {order.notes ? (
          <div className="sm:col-span-3">
            <p className="text-muted">Notes</p>
            <p className="mt-1">{order.notes}</p>
          </div>
        ) : null}
      </section>

      {order.status !== "cancelled" ? (
        <section className="space-y-3 panel text-sm">
          <h2 className="section-title">
            Deposit
          </h2>
          <DepositForm
            orderId={order.id}
            totalMmk={Number(order.total_mmk)}
            paidMmk={Number(order.deposit_paid_mmk ?? 0)}
          />
        </section>
      ) : null}
      </div>

      <section className="space-y-3">
        <h2 className="section-title">
          Lines
        </h2>
        <div className="rows">
          {items.map(
            (item: {
              id: string;
              quantity: number;
              received_quantity: number;
              bottle_size_ml: number;
              unit_cost_mmk: number;
              line_total_mmk: number;
              perfumes?: { name?: string; brands?: { name?: string } } | null;
            }) => {
              const brand = item.perfumes?.brands?.name;
              const perfumeName = item.perfumes?.name ?? "Perfume";
              const label = brand ? `${brand} — ${perfumeName}` : perfumeName;
              return (
                <div
                  key={item.id}
                  className="row block text-sm"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="font-semibold">{label}</p>
                    <p className="font-semibold tabular-nums">
                      {formatMmk(Number(item.line_total_mmk))}
                    </p>
                  </div>
                  <p className="meta mt-1 tabular-nums text-muted">
                    <span>
                      {Number(item.bottle_size_ml)} ml × {Number(item.quantity)}{" "}
                      bottles
                    </span>
                    <span>unit {formatMmk(Number(item.unit_cost_mmk))}</span>
                    <span>
                      Received {Number(item.received_quantity)} /{" "}
                      {Number(item.quantity)}
                    </span>
                  </p>
                </div>
              );
            },
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">
          Receipts
        </h2>
        {!receipts?.length ? (
          <p className="text-sm text-muted">No receipts yet.</p>
        ) : (
          <div className="rows">
            {receipts.map((receipt) => (
              <div
                key={receipt.id}
                className="row block text-sm"
              >
                <p className="font-medium">{receipt.receipt_number}</p>
                <p className="text-muted">
                  {new Date(receipt.received_at).toLocaleDateString()}
                  {receipt.notes ? `, ${receipt.notes}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
