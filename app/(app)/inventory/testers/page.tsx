import { Suspense } from "react";

import { TesterForm } from "@/components/inventory/tester-form";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { parsePageParam } from "@/lib/pagination";
import { perfumeLabel } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { formatMmk } from "@/lib/ui";

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString("en-GB");
}

function formatMl(value: number) {
  const rounded = Math.round(Math.abs(value) * 100) / 100;
  return `${rounded.toLocaleString("en-US", { maximumFractionDigits: 2 })} ml`;
}

type PageProps = {
  searchParams: Promise<{ page?: string }>;
};

export default async function TestersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const { page, from, to } = parsePageParam(params.page);
  const supabase = await createClient();
  const [{ data: liquid }, { data: samples, error, count }] = await Promise.all([
    supabase
      .from("inventory_items")
      .select(
        "perfume_id, quantity_on_hand, avg_unit_cost_mmk, perfumes(name, brands(name))",
      )
      .eq("item_type", "PERFUME_LIQUID")
      .gt("quantity_on_hand", 0)
      .order("updated_at", { ascending: false }),
    supabase
      .from("inventory_movements")
      .select("id, moved_at, quantity, total_cost_mmk, notes, unit_cost_mmk", {
        count: "exact",
      })
      .eq("movement_type", "SAMPLE")
      .order("moved_at", { ascending: false })
      .range(from, to),
  ]);
  const total = count ?? 0;

  const sources = (liquid ?? [])
    .filter((item) => item.perfume_id)
    .map((item) => ({
      perfume_id: item.perfume_id as string,
      label: perfumeLabel(item.perfumes),
      quantity_ml: Number(item.quantity_on_hand),
      avg_cost_per_ml: Number(item.avg_unit_cost_mmk),
    }));

  return (
    <div className="page">
      <PageHeader
        title="Testers"
        description="Write off millilitres that are not sold: 2ml/3ml pours or leftover in a bottle (e.g. 2.5ml). Stock goes down and the perfume cost counts as tester expense."
        backHref="/inventory"
        backLabel="Inventory"
      />

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <div className="panel max-w-xl xl:max-w-none">
        <TesterForm sources={sources} />
      </div>

      <section className="space-y-3">
        <h2 className="section-title">
          Recent testers
        </h2>
        {error ? (
          <p className="text-sm text-error">{error.message}</p>
        ) : !samples?.length ? (
          <p className="text-sm text-muted">No testers recorded yet.</p>
        ) : (
          <>
            <div className="table-wrap hidden md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="px-3 py-2 font-semibold">Date</th>
                    <th className="px-3 py-2 font-semibold">Item / note</th>
                    <th className="px-3 py-2 font-semibold">ml</th>
                    <th className="px-3 py-2 font-semibold">Cost / ml</th>
                    <th className="px-3 py-2 font-semibold">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {samples.map((sample) => {
                    const ml = Math.abs(Number(sample.quantity));
                    const cost = Math.abs(Number(sample.total_cost_mmk));
                    const unitCost = Number(sample.unit_cost_mmk);
                    return (
                      <tr
                        key={sample.id}
                        className="border-b border-rule last:border-0"
                      >
                        <td className="px-3 py-3 tabular-nums text-muted">
                          {formatDate(sample.moved_at)}
                        </td>
                        <td className="px-3 py-3 font-medium">
                          {sample.notes || "Tester"}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-muted">
                          {formatMl(ml)}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-muted">
                          {Number.isFinite(unitCost) && unitCost > 0
                            ? formatMmk(unitCost)
                            : "—"}
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          {formatMmk(cost)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="rows md:hidden">
              {samples.map((sample) => {
                const ml = Math.abs(Number(sample.quantity));
                const cost = Math.abs(Number(sample.total_cost_mmk));
                return (
                  <div
                    key={sample.id}
                    className="row block text-sm"
                  >
                    <p className="font-medium">{sample.notes || "Tester"}</p>
                    <p className="mt-1 tabular-nums text-muted">
                      {formatDate(sample.moved_at)}, {formatMl(ml)},{" "}
                      {formatMmk(cost)}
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
      </section>
      </div>
    </div>
  );
}
