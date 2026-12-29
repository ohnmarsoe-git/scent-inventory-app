import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { parsePageParam } from "@/lib/pagination";
import { asOne } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { formatMmk } from "@/lib/ui";
import { PAYMENT_METHOD_LABELS } from "@/lib/validations/sales";

type PageProps = {
  searchParams: Promise<{ page?: string }>;
};

export default async function PaymentsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const { page, from, to } = parsePageParam(params.page);
  const supabase = await createClient();
  const { data: payments, error, count } = await supabase
    .from("payments")
    .select(
      "id, payment_number, payment_date, amount_mmk, fee_mmk, payment_method, notes, sales(id, sale_number), customers(name)",
      { count: "exact" },
    )
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);
  const total = count ?? 0;

  return (
    <div className="page">
      <PageHeader
        title="Payments"
        description="Customer payments and actual money after KBZ / bank fees."
        backHref="/sales"
        backLabel="Sales"
      />

      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !payments?.length ? (
        <EmptyState
          title="No payments yet"
          description="Record payments from a sale detail page."
        />
      ) : (
        <>
        <div className="rows">
          {payments.map((payment) => {
            const sale = asOne(
              payment.sales as { id?: string; sale_number?: string } | null,
            );
            const customer =
              asOne(payment.customers as { name?: string } | null)?.name ??
              "Walk-in";
            const amount = Number(payment.amount_mmk) || 0;
            const fee = Math.max(
              0,
              Number((payment as { fee_mmk?: number | null }).fee_mmk) || 0,
            );
            const actual = Math.max(0, amount - fee);
            return (
              <div
                key={payment.id}
                className="row block text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-3 font-semibold">
                      {payment.payment_number}
                      {sale?.id ? (
                        <Link
                          href={`/sales/orders/${sale.id}`}
                          className="font-medium text-accent underline"
                        >
                          {sale.sale_number}
                        </Link>
                      ) : null}
                    </p>
                    <p className="meta mt-1 text-muted">
                      <span className="tabular-nums">{payment.payment_date}</span>
                      <span>
                        {PAYMENT_METHOD_LABELS[payment.payment_method] ??
                          payment.payment_method}
                      </span>
                      <span>{customer}</span>
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold">{formatMmk(amount)}</p>
                    {fee > 0 ? (
                      <p className="meta mt-1 justify-end text-muted">
                        <span>fee −{formatMmk(fee)}</span>
                        <span>actual {formatMmk(actual)}</span>
                      </p>
                    ) : null}
                  </div>
                </div>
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
