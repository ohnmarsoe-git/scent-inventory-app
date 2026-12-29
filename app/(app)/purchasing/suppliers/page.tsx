import Link from "next/link";
import { Suspense } from "react";

import { ArchiveToggleButton } from "@/components/masters/archive-toggle-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SearchFilter } from "@/components/ui/search-filter";
import { StatusPill } from "@/components/ui/status-pill";
import { setSupplierActive } from "@/lib/actions/suppliers";
import { parsePageParam } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { btnSecondaryClass } from "@/lib/ui";

type PageProps = {
  searchParams: Promise<{ q?: string; archived?: string; page?: string }>;
};

export default async function SuppliersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const showArchived = params.archived === "1";
  const { page, from, to } = parsePageParam(params.page);

  const supabase = await createClient();
  let query = supabase
    .from("suppliers")
    .select("id, name, phone, contact, notes, is_active", { count: "exact" })
    .order("name");

  query = showArchived
    ? query.eq("is_active", false)
    : query.eq("is_active", true);
  if (q) {
    query = query.or(
      `name.ilike.%${q}%,phone.ilike.%${q}%,contact.ilike.%${q}%`,
    );
  }

  const { data: suppliers, error, count } = await query.range(from, to);
  const total = count ?? 0;

  return (
    <div className="page">
      <PageHeader
        title="Suppliers"
        description="Where you buy perfume and packaging."
        actionHref="/purchasing/suppliers/new"
        actionLabel="Add supplier"
        backHref="/purchasing"
        backLabel="Purchasing"
      />

      <Suspense fallback={null}>
        <SearchFilter placeholder="Search suppliers…" />
      </Suspense>

      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !suppliers?.length ? (
        <EmptyState
          title="No suppliers yet"
          description="Add suppliers before creating purchase orders."
        />
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Phone</th>
                  <th className="px-3 py-2 font-semibold">Contact</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => (
                  <tr
                    key={supplier.id}
                    className="border-b border-rule last:border-0"
                  >
                    <td className="px-3 py-3 font-medium">{supplier.name}</td>
                    <td className="px-3 py-3 text-muted">
                      {supplier.phone || "—"}
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {supplier.contact || "—"}
                    </td>
                    <td className="px-3 py-3">
                      <StatusPill active={supplier.is_active} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/purchasing/suppliers/${supplier.id}/edit`}
                          className={btnSecondaryClass}
                        >
                          Edit
                        </Link>
                        <ArchiveToggleButton
                          id={supplier.id}
                          active={supplier.is_active}
                          action={setSupplierActive}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {suppliers.map((supplier) => (
              <div
                key={supplier.id}
                className="row block"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{supplier.name}</p>
                    <p className="mt-1 text-sm text-muted">
                      {[supplier.phone, supplier.contact]
                        .filter(Boolean)
                        .join(", ") || "No contact"}
                    </p>
                  </div>
                  <StatusPill active={supplier.is_active} />
                </div>
                <div className="mt-4 flex gap-2">
                  <Link
                    href={`/purchasing/suppliers/${supplier.id}/edit`}
                    className={btnSecondaryClass}
                  >
                    Edit
                  </Link>
                  <ArchiveToggleButton
                    id={supplier.id}
                    active={supplier.is_active}
                    action={setSupplierActive}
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
