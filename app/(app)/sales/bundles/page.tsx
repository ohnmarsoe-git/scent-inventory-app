import Link from "next/link";
import { Suspense } from "react";

import { ArchiveToggleButton } from "@/components/masters/archive-toggle-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SearchFilter } from "@/components/ui/search-filter";
import { StatusPill } from "@/components/ui/status-pill";
import { setBundleSetActive } from "@/lib/actions/bundles";
import { loadBundlePerfumeOptions } from "@/lib/bundle-costs";
import { quoteBundleSet } from "@/lib/domain/bundles";
import { formatMargin } from "@/lib/domain/pricing";
import { parsePageParam } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { btnSecondaryClass, formatMmk } from "@/lib/ui";

type PageProps = {
  searchParams: Promise<{ q?: string; archived?: string; page?: string }>;
};

export default async function BundleSetsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const showArchived = params.archived === "1";
  const { page, from, to } = parsePageParam(params.page);

  const supabase = await createClient();
  let query = supabase
    .from("bundle_sets")
    .select(
      "id, name, size_ml, sale_price_mmk, notes, is_active, bundle_set_items(perfume_id, quantity)",
      { count: "exact" },
    )
    .order("name");

  query = showArchived
    ? query.eq("is_active", false)
    : query.eq("is_active", true);
  if (q) query = query.ilike("name", `%${q}%`);

  const [{ data: bundles, error, count }, { perfumes, packagingCostBySize }] =
    await Promise.all([query.range(from, to), loadBundlePerfumeOptions()]);
  const total = count ?? 0;

  const missingTable =
    error?.message?.includes("bundle_sets") ||
    error?.message?.includes("schema cache");

  const costByPerfume = new Map(
    perfumes.map((p) => [p.id, p.cost_per_ml] as const),
  );

  function economics(bundle: {
    size_ml: number;
    sale_price_mmk: number;
    bundle_set_items: unknown;
  }) {
    const items = (
      Array.isArray(bundle.bundle_set_items) ? bundle.bundle_set_items : []
    ).map((item) => ({
      quantity: Number(
        (item as { quantity?: number }).quantity,
      ) || 1,
      costPerMl:
        costByPerfume.get(
          (item as { perfume_id?: string }).perfume_id as string,
        ) ?? null,
    }));
    return quoteBundleSet({
      sizeMl: Number(bundle.size_ml),
      salePriceMmk: Number(bundle.sale_price_mmk),
      packagingCostPerUnit: packagingCostBySize[Number(bundle.size_ml)],
      items,
    });
  }

  return (
    <div className="page">
      <PageHeader
        title="Bundle sets"
        description="Discovery kits (2ml / 3ml / …). Sell/ml and margin use current liquid cost."
        actionHref="/sales/bundles/new"
        actionLabel="Add bundle"
        backHref="/sales"
        backLabel="Sales"
      />

      <Suspense fallback={null}>
        <SearchFilter placeholder="Search bundles…" />
      </Suspense>

      {missingTable ? (
        <p className="panel text-sm text-muted">
          Bundle tables are not in the database yet. In Supabase SQL Editor, run{" "}
          <code className="text-ink">
            supabase/migrations/20261031150000_bundle_sets.sql
          </code>
          , then refresh.
        </p>
      ) : error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !bundles?.length ? (
        <EmptyState
          title="No bundle sets yet"
          description="Create a set with a size (e.g. 2ml), included perfumes, and one sale price."
        />
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-semibold">Bundle</th>
                  <th className="px-3 py-2 font-semibold">Size</th>
                  <th className="px-3 py-2 font-semibold">Scents</th>
                  <th className="px-3 py-2 font-semibold">Sale price</th>
                  <th className="px-3 py-2 font-semibold">Sell / ml</th>
                  <th className="px-3 py-2 font-semibold">Margin</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {bundles.map((bundle) => {
                  const scentCount = Array.isArray(bundle.bundle_set_items)
                    ? bundle.bundle_set_items.length
                    : 0;
                  const quote = economics(bundle);
                  return (
                    <tr
                      key={bundle.id}
                      className="border-b border-rule last:border-0"
                    >
                      <td className="px-3 py-3 font-medium">{bundle.name}</td>
                      <td className="px-3 py-3 tabular-nums text-muted">
                        {Number(bundle.size_ml)} ml
                      </td>
                      <td className="px-3 py-3 tabular-nums text-muted">
                        {scentCount}
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {formatMmk(Number(bundle.sale_price_mmk))}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-muted">
                        {quote.pricePerMl != null
                          ? `${formatMmk(Math.round(quote.pricePerMl))}/ml`
                          : "—"}
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {formatMargin(quote.margin)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusPill active={bundle.is_active} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          <Link
                            href={`/sales/bundles/${bundle.id}/edit`}
                            className={btnSecondaryClass}
                          >
                            Edit
                          </Link>
                          <ArchiveToggleButton
                            id={bundle.id}
                            active={bundle.is_active}
                            action={setBundleSetActive}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {bundles.map((bundle) => {
              const scentCount = Array.isArray(bundle.bundle_set_items)
                ? bundle.bundle_set_items.length
                : 0;
              const quote = economics(bundle);
              return (
                <div
                  key={bundle.id}
                  className="row block"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{bundle.name}</p>
                      <p className="mt-1 text-sm text-muted">
                        {Number(bundle.size_ml)} ml, {scentCount} scents,{" "}
                        {formatMmk(Number(bundle.sale_price_mmk))}
                      </p>
                      <p className="mt-1 text-sm tabular-nums">
                        {quote.pricePerMl != null
                          ? `${formatMmk(Math.round(quote.pricePerMl))}/ml`
                          : "—"}
                        {", "}
                        Margin {formatMargin(quote.margin)}
                      </p>
                    </div>
                    <StatusPill active={bundle.is_active} />
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Link
                      href={`/sales/bundles/${bundle.id}/edit`}
                      className={btnSecondaryClass}
                    >
                      Edit
                    </Link>
                    <ArchiveToggleButton
                      id={bundle.id}
                      active={bundle.is_active}
                      action={setBundleSetActive}
                    />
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
