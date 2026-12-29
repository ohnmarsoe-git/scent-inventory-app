import Link from "next/link";
import { notFound } from "next/navigation";

import { reverseOverpayment } from "@/lib/actions/sales";
import { PaymentForm } from "@/components/sales/payment-form";
import { SaleVoucher } from "@/components/sales/sale-voucher";
import { asOne } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { btnSecondaryClass, formatMmk } from "@/lib/ui";
import { PAYMENT_METHOD_LABELS } from "@/lib/validations/sales";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function SaleDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: sale } = await supabase
    .from("sales")
    .select("*, customers(name), sale_items(*), payments(*)")
    .eq("id", id)
    .maybeSingle();

  if (!sale) notFound();

  let reverseError: string | null = null;
  if (sale.payment_status === "overpaid") {
    const reversed = await reverseOverpayment(id);
    if (!reversed.ok) {
      reverseError = reversed.error;
    } else {
      const { data: refreshed } = await supabase
        .from("sales")
        .select("*, customers(name), sale_items(*), payments(*)")
        .eq("id", id)
        .maybeSingle();
      if (refreshed) Object.assign(sale, refreshed);
    }
  }

  const customer =
    asOne(sale.customers as { name?: string } | null)?.name ?? "Walk-in";
  const items = Array.isArray(sale.sale_items) ? sale.sale_items : [];
  const payments = Array.isArray(sale.payments)
    ? [...sale.payments].sort(
        (a, b) =>
          String(b.payment_date).localeCompare(String(a.payment_date)) ||
          String(b.created_at).localeCompare(String(a.created_at)),
      )
    : [];

  return (
    <div className="page">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/sales/orders"
            className="mb-2 inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-ink sm:min-h-0"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Sales
          </Link>
          <h1 className="text-ink">Sale order</h1>
        </div>
        {!sale.is_voided ? (
          <Link
            href={`/sales/orders/${sale.id}/edit`}
            className={btnSecondaryClass}
          >
            Edit
          </Link>
        ) : null}
      </header>

      {reverseError ? (
        <p className="text-sm text-error" role="alert">
          {reverseError}
        </p>
      ) : null}

      <SaleVoucher
        saleNumber={sale.sale_number}
        saleDate={sale.sale_date}
        customerName={customer}
        paymentStatus={sale.payment_status}
        isVoided={Boolean(sale.is_voided)}
        notes={sale.notes}
        items={items.map(
          (item: {
            id: string;
            description: string;
            quantity: number;
            unit_sale_price_mmk: number;
            line_total_mmk: number;
            line_discount_mmk?: number | null;
            cogs_mmk: number;
            profit_mmk: number;
            size_ml: number | null;
          }) => ({
            id: item.id,
            description: item.description,
            quantity: Number(item.quantity),
            unit_sale_price_mmk: Number(item.unit_sale_price_mmk),
            line_total_mmk: Number(item.line_total_mmk),
            line_discount_mmk: item.line_discount_mmk,
            cogs_mmk: Number(item.cogs_mmk),
            profit_mmk: Number(item.profit_mmk),
            size_ml: item.size_ml == null ? null : Number(item.size_ml),
          }),
        )}
        subtotalMmk={Number(sale.subtotal_mmk)}
        discountMmk={Number(sale.discount_mmk)}
        totalMmk={Number(sale.total_mmk)}
        paidMmk={Number(sale.paid_amount_mmk)}
        remainingMmk={Number(sale.remaining_amount_mmk)}
        cogsMmk={Number(sale.cogs_mmk)}
        grossProfitMmk={Number(sale.gross_profit_mmk)}
      />

      <section className="space-y-3">
        <h2 className="section-title">
          Payment history
        </h2>
        {!payments.length ? (
          <p className="summary text-muted">
            No payments recorded yet.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">Payment</th>
                  <th className="px-3 py-2 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold">Method</th>
                  <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  <th className="px-3 py-2 text-right font-semibold">Fee</th>
                  <th className="px-3 py-2 text-right font-semibold">Actual</th>
                </tr>
              </thead>
              <tbody>
                {payments.map(
                  (payment: {
                    id: string;
                    payment_number: string;
                    payment_date: string;
                    amount_mmk: number;
                    fee_mmk?: number | null;
                    payment_method: string;
                    notes: string | null;
                  }) => {
                    const amount = Number(payment.amount_mmk) || 0;
                    const fee = Math.max(0, Number(payment.fee_mmk) || 0);
                    return (
                    <tr
                      key={payment.id}
                      className="border-b border-rule last:border-0"
                    >
                      <td className="px-3 py-3">
                        <p className="font-medium">{payment.payment_number}</p>
                        {payment.notes ? (
                          <p className="mt-0.5 text-xs text-muted">
                            {payment.notes}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-muted">
                        {payment.payment_date}
                      </td>
                      <td className="px-3 py-3 text-muted">
                        {PAYMENT_METHOD_LABELS[payment.payment_method] ??
                          payment.payment_method}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium">
                        {formatMmk(amount)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted">
                        {fee > 0 ? `−${formatMmk(fee)}` : "—"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium">
                        {formatMmk(Math.max(0, amount - fee))}
                      </td>
                    </tr>
                    );
                  },
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!sale.is_voided && Number(sale.remaining_amount_mmk) > 0 ? (
        <section className="max-w-2xl space-y-3 panel">
          <h2 className="section-title">
            Record payment
          </h2>
          <PaymentForm
            saleId={sale.id}
            remainingAmount={Number(sale.remaining_amount_mmk)}
          />
        </section>
      ) : null}
    </div>
  );
}
