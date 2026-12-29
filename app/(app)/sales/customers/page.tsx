import Link from "next/link";
import { Suspense } from "react";

import { ArchiveToggleButton } from "@/components/masters/archive-toggle-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SearchFilter } from "@/components/ui/search-filter";
import { StatusPill } from "@/components/ui/status-pill";
import { setCustomerActive } from "@/lib/actions/customers";
import { parsePageParam } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { btnSecondaryClass, formatMmk } from "@/lib/ui";

type PageProps = {
  searchParams: Promise<{ q?: string; archived?: string; page?: string }>;
};

export default async function CustomersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const showArchived = params.archived === "1";
  const { page, from, to } = parsePageParam(params.page);
  const supabase = await createClient();

  let query = supabase
    .from("customers")
    .select("id, name, phone, messenger_contact, notes, is_active", {
      count: "exact",
    })
    .order("name");
  query = showArchived
    ? query.eq("is_active", false)
    : query.eq("is_active", true);
  if (q) {
    query = query.or(
      `name.ilike.%${q}%,phone.ilike.%${q}%,messenger_contact.ilike.%${q}%`,
    );
  }

  const { data: customers, error, count } = await query.range(from, to);
  const total = count ?? 0;

  // Outstanding balances from open sales
  const { data: openSales } = await supabase
    .from("sales")
    .select("customer_id, remaining_amount_mmk, total_mmk, paid_amount_mmk")
    .eq("is_voided", false)
    .gt("remaining_amount_mmk", 0);

  const outstandingByCustomer = new Map<string, number>();
  const paidByCustomer = new Map<string, number>();
  const purchaseByCustomer = new Map<string, number>();

  const { data: allSales } = await supabase
    .from("sales")
    .select("customer_id, total_mmk, paid_amount_mmk")
    .eq("is_voided", false)
    .not("customer_id", "is", null);

  for (const sale of allSales ?? []) {
    if (!sale.customer_id) continue;
    purchaseByCustomer.set(
      sale.customer_id,
      (purchaseByCustomer.get(sale.customer_id) ?? 0) + Number(sale.total_mmk),
    );
    paidByCustomer.set(
      sale.customer_id,
      (paidByCustomer.get(sale.customer_id) ?? 0) + Number(sale.paid_amount_mmk),
    );
  }
  for (const sale of openSales ?? []) {
    if (!sale.customer_id) continue;
    outstandingByCustomer.set(
      sale.customer_id,
      (outstandingByCustomer.get(sale.customer_id) ?? 0) +
        Number(sale.remaining_amount_mmk),
    );
  }

  return (
    <div className="page">
      <PageHeader
        title="Customers"
        description="Optional. Walk-in sales can skip customer."
        actionHref="/sales/customers/new"
        actionLabel="Add customer"
        backHref="/sales"
        backLabel="Sales"
      />
      <Suspense fallback={null}>
        <SearchFilter placeholder="Search customers…" />
      </Suspense>

      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !customers?.length ? (
        <EmptyState
          title="No customers yet"
          description="Add customers when you need balances and history."
        />
      ) : (
        <>
          <div className="rows">
            {customers.map((customer) => (
              <div
                key={customer.id}
                className="row flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="grid flex-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-center">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {customer.name}
                      <StatusPill active={customer.is_active} />
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {[customer.phone, customer.messenger_contact]
                        .filter(Boolean)
                        .join(", ") || "No contact"}
                    </p>
                  </div>
                  <dl className="grid grid-cols-3 gap-3 text-sm tabular-nums">
                    <div>
                      <dt className="stat-label">Purchases</dt>
                      <dd>{formatMmk(purchaseByCustomer.get(customer.id) ?? 0)}</dd>
                    </div>
                    <div>
                      <dt className="stat-label">Paid</dt>
                      <dd>{formatMmk(paidByCustomer.get(customer.id) ?? 0)}</dd>
                    </div>
                    <div>
                      <dt className="stat-label">Due</dt>
                      <dd className="font-semibold">{formatMmk(outstandingByCustomer.get(customer.id) ?? 0)}</dd>
                    </div>
                  </dl>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/sales/customers/${customer.id}/edit`}
                    className={btnSecondaryClass}
                  >
                    Edit
                  </Link>
                  <ArchiveToggleButton
                    id={customer.id}
                    active={customer.is_active}
                    action={setCustomerActive}
                  />
                </div>
              </div>
            ))}
          </div>
          <Suspense fallback={null}>
            <PaginationBar total={total} page={page} />
          </Suspense>
        </>
      )}
    </div>
  );
}
