import { BrandMark } from "@/components/layout/brand-logo";
import { PaymentStatusPill } from "@/components/sales/payment-status-pill";
import { formatMmk } from "@/lib/ui";

export type SaleVoucherLine = {
  id: string;
  description: string;
  quantity: number;
  unit_sale_price_mmk: number;
  line_total_mmk: number;
  line_discount_mmk?: number | null;
  cogs_mmk: number;
  profit_mmk: number;
  size_ml: number | null;
};

export type SaleVoucherProps = {
  saleNumber: string;
  saleDate: string;
  customerName: string;
  paymentStatus: string;
  isVoided?: boolean;
  notes?: string | null;
  items: SaleVoucherLine[];
  subtotalMmk: number;
  discountMmk: number;
  totalMmk: number;
  paidMmk: number;
  remainingMmk: number;
  cogsMmk: number;
  grossProfitMmk: number;
};

function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value)
    ? String(value)
    : String(Math.round(value * 100) / 100);
}

export function SaleVoucher({
  saleNumber,
  saleDate,
  customerName,
  paymentStatus,
  isVoided = false,
  notes,
  items,
  subtotalMmk,
  discountMmk,
  totalMmk,
  paidMmk,
  remainingMmk,
  cogsMmk,
  grossProfitMmk,
}: SaleVoucherProps) {
  return (
    <article className="overflow-hidden rounded-card border border-rule-2 bg-field">
      <header className="bg-paper-2 px-5 py-5 sm:px-8 sm:py-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="text-lg font-semibold tracking-display text-ink">
                Scent Syntax
              </p>
              <p className="stat-label">
                Sale voucher
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-semibold text-xl text-ink">
              {saleNumber}
            </p>
            <p className="mt-1 text-sm text-muted">Date {saleDate}</p>
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              <PaymentStatusPill status={paymentStatus} />
              {isVoided ? (
                <span className="tag text-error">
                  Voided
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <section className="grid gap-4 border-b border-rule px-5 py-5 sm:grid-cols-2 sm:px-8">
        <div>
          <p className="stat-label">
            Bill to
          </p>
          <p className="mt-1.5 text-base font-medium text-ink">
            {customerName}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="stat-label">
            Amount due
          </p>
          <p className="mt-1.5 font-semibold text-2xl tabular-nums text-ink">
            {formatMmk(remainingMmk)}
          </p>
        </div>
      </section>

      <section className="px-0 py-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead>
              <tr className="border-b border-rule bg-paper-2 text-xs text-ink-2">
                <th className="px-5 py-2 font-semibold sm:px-8">#</th>
                <th className="px-3 py-2 font-semibold">Description</th>
                <th className="px-3 py-2 font-semibold">Size</th>
                <th className="px-3 py-2 text-right font-semibold">Qty</th>
                <th className="px-3 py-2 text-right font-semibold">Price</th>
                <th className="px-3 py-2 text-right font-semibold">Disc.</th>
                <th className="px-3 py-2 text-right font-semibold">Amount</th>
                <th className="px-3 py-2 text-right font-semibold">COGS</th>
                <th className="px-5 py-2 text-right font-semibold sm:px-8">
                  Profit
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr
                  key={item.id}
                  className="border-b border-rule last:border-0"
                >
                  <td className="px-5 py-3.5 tabular-nums text-muted sm:px-8">
                    {index + 1}
                  </td>
                  <td className="px-3 py-3.5 font-medium text-ink">
                    {item.description}
                  </td>
                  <td className="px-3 py-3.5 tabular-nums text-muted">
                    {item.size_ml ? `${Number(item.size_ml)} ml` : "—"}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums text-muted">
                    {formatQty(Number(item.quantity))}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums text-muted">
                    {formatMmk(Number(item.unit_sale_price_mmk))}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums text-muted">
                    {Number(item.line_discount_mmk) > 0
                      ? `−${formatMmk(Number(item.line_discount_mmk))}`
                      : "—"}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums font-medium">
                    {formatMmk(Number(item.line_total_mmk))}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums text-muted">
                    {formatMmk(Number(item.cogs_mmk))}
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums font-medium text-success sm:px-8">
                    {formatMmk(Number(item.profit_mmk))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border-t border-rule px-5 py-5 sm:px-8">
        <div className="ml-auto w-full max-w-xs space-y-2 text-sm">
          <div className="flex justify-between gap-6">
            <span className="text-muted">Subtotal</span>
            <span className="tabular-nums">{formatMmk(subtotalMmk)}</span>
          </div>
          {discountMmk > 0 ? (
            <div className="flex justify-between gap-6">
              <span className="text-muted">Discount</span>
              <span className="tabular-nums">−{formatMmk(discountMmk)}</span>
            </div>
          ) : null}
          <div className="flex justify-between gap-6 border-t border-rule pt-2">
            <span className="font-medium">Total</span>
            <span className="font-semibold text-xl tabular-nums">
              {formatMmk(totalMmk)}
            </span>
          </div>
          <div className="flex justify-between gap-6">
            <span className="text-muted">Paid</span>
            <span className="tabular-nums">{formatMmk(paidMmk)}</span>
          </div>
          <div className="flex justify-between gap-6 border-t border-rule pt-2">
            <span className="font-medium">Balance</span>
            <span className="tabular-nums font-medium">
              {formatMmk(remainingMmk)}
            </span>
          </div>
        </div>
      </section>

      {notes ? (
        <section className="border-t border-rule px-5 py-4 sm:px-8">
          <p className="stat-label">
            Notes
          </p>
          <p className="mt-1.5 text-sm text-ink-2">{notes}</p>
        </section>
      ) : null}

      <footer className="border-t border-rule bg-paper-2 px-5 py-3 sm:px-8">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
          <span>
            COGS{" "}
            <span className="tabular-nums text-ink-2">
              {formatMmk(cogsMmk)}
            </span>
          </span>
          <span>
            Gross profit{" "}
            <span className="tabular-nums text-ink-2">
              {formatMmk(grossProfitMmk)}
            </span>
          </span>
          <span className="text-muted">Internal, not on customer copy</span>
        </div>
      </footer>
    </article>
  );
}
