import { PriceListWorkspace } from "@/components/sales/price-list-workspace";
import { PageHeader } from "@/components/ui/page-header";
import {
  showsOnDecantPriceList,
  showsOnSealedPriceList,
  type PerfumeSellChannel,
} from "@/lib/domain/pricing";
import { loadLeftMlSetup, loadPriceListCostSetup } from "@/lib/packaging-costs";
import {
  PERFUME_GENDER_MIGRATION_HINT,
  asPerfumeGender,
  isMissingGenderColumn,
} from "@/lib/perfume-gender";
import { perfumeLabel } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";

function asSellChannel(value: unknown): PerfumeSellChannel {
  if (value === "DECANT" || value === "SEALED" || value === "BOTH") {
    return value;
  }
  return "BOTH";
}

type PerfumeRow = {
  id: string;
  name: string;
  default_bottle_size_ml: number | null;
  sell_channel?: string | null;
  gender?: string | null;
  brands?: unknown;
};

type PageProps = {
  searchParams: Promise<{ tab?: string }>;
};

export default async function PriceListPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const tab = params.tab === "full" ? "full" : "decant";
  const supabase = await createClient();

  let genderAvailable = true;
  let perfumeError: { message: string } | null = null;
  let perfumes: PerfumeRow[] | null = null;

  const [
    perfumeResult,
    { data: entries, error },
    { data: liquid },
  ] = await Promise.all([
    supabase
      .from("perfumes")
      .select(
        "id, name, default_bottle_size_ml, sell_channel, gender, brands(name)",
      )
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("price_list_entries")
      .select("perfume_id, size_ml, sell_price_mmk")
      .eq("is_active", true),
    supabase
      .from("inventory_items")
      .select("perfume_id, quantity_on_hand, avg_unit_cost_mmk")
      .eq("item_type", "PERFUME_LIQUID"),
  ]);

  if (isMissingGenderColumn(perfumeResult.error)) {
    genderAvailable = false;
    const fallback = await supabase
      .from("perfumes")
      .select("id, name, default_bottle_size_ml, sell_channel, brands(name)")
      .eq("is_active", true)
      .order("name");
    perfumes = (fallback.data as PerfumeRow[] | null) ?? null;
    if (fallback.error) perfumeError = { message: fallback.error.message };
  } else if (perfumeResult.error) {
    perfumeError = { message: perfumeResult.error.message };
  } else {
    perfumes = (perfumeResult.data as PerfumeRow[] | null) ?? null;
  }

  let costSetup: Awaited<ReturnType<typeof loadPriceListCostSetup>> | null =
    null;
  let leftMl: Awaited<ReturnType<typeof loadLeftMlSetup>> | null = null;
  let costError: string | null = null;
  try {
    costSetup = await loadPriceListCostSetup();
    leftMl = await loadLeftMlSetup(costSetup.tools);
  } catch (loadError) {
    const message =
      loadError instanceof Error ? loadError.message : "Could not load costs.";
    costError = message.includes("normal_bottle_mmk")
      ? "Cost settings are not in the database yet. In the Supabase SQL editor, run supabase/migrations/20260920250000_price_list_cost_basis.sql, then reload."
      : message;
  }

  const stockByPerfume = new Map<string, number>();
  const costByPerfume = new Map<string, { weight: number; value: number }>();
  for (const row of liquid ?? []) {
    if (!row.perfume_id) continue;
    const qty = Number(row.quantity_on_hand);
    const stockQty = Number.isFinite(qty) ? Math.max(qty, 0) : 0;
    stockByPerfume.set(
      row.perfume_id,
      (stockByPerfume.get(row.perfume_id) ?? 0) + stockQty,
    );
    const cost = Number(row.avg_unit_cost_mmk);
    if (!Number.isFinite(cost) || cost <= 0) continue;
    const weight = stockQty > 0 ? stockQty : 1;
    const prev = costByPerfume.get(row.perfume_id) ?? { weight: 0, value: 0 };
    costByPerfume.set(row.perfume_id, {
      weight: prev.weight + weight,
      value: prev.value + weight * cost,
    });
  }

  const perfumeRows = (perfumes ?? [])
    .map((p) => {
      const cost = costByPerfume.get(p.id);
      const sellChannel = asSellChannel(p.sell_channel);
      return {
        id: p.id,
        label: perfumeLabel(p),
        costPerMl: cost && cost.weight > 0 ? cost.value / cost.weight : 0,
        quantityMl: stockByPerfume.get(p.id) ?? 0,
        bottleSizeMl: Number(p.default_bottle_size_ml) || 0,
        sellChannel,
        gender: asPerfumeGender(p.gender),
      };
    })
    .filter((p) => showsOnDecantPriceList(p.sellChannel));

  const fullSizeRows = (perfumes ?? [])
    .map((p) => {
      const cost = costByPerfume.get(p.id);
      const sellChannel = asSellChannel(p.sell_channel);
      return {
        id: p.id,
        label: perfumeLabel(p),
        costPerMl: cost && cost.weight > 0 ? cost.value / cost.weight : 0,
        quantityMl: stockByPerfume.get(p.id) ?? 0,
        bottleSizeMl: Number(p.default_bottle_size_ml) || 0,
        sellChannel,
        gender: asPerfumeGender(p.gender),
      };
    })
    .filter((p) => showsOnSealedPriceList(p.sellChannel));

  const initialPrices: Record<string, number> = {};
  for (const entry of entries ?? []) {
    const key = `${entry.perfume_id}:${Number(entry.size_ml)}`;
    initialPrices[key] = Number(entry.sell_price_mmk);
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader
        title="Price list"
        description={
          tab === "full"
            ? "Sealed / mini always lists here; Both needs stock (or Sold out). Set under Inventory → Perfumes."
            : "Decant pour always lists here (even never poured); Both needs stock (or Sold out). Set under Inventory → Perfumes."
        }
        backHref="/sales"
        backLabel="Sales"
        actionHref="/sales/orders/new"
        actionLabel="New sale"
      />

      {!genderAvailable ? (
        <p className="border border-[var(--stroke)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--muted)]">
          {PERFUME_GENDER_MIGRATION_HINT}
        </p>
      ) : null}

      {perfumeError || error || costError || !costSetup || !leftMl ? (
        <p className="text-sm text-[var(--danger)]">
          {perfumeError?.message || error?.message || costError}
        </p>
      ) : (
        <PriceListWorkspace
          tab={tab}
          perfumes={perfumeRows}
          fullSizePerfumes={fullSizeRows}
          initialPrices={initialPrices}
          tools={costSetup.tools}
          initialToolIds={costSetup.selectedToolIds}
          initialToolSizes={costSetup.toolSizes}
          initialBottles={costSetup.bottles}
          stockBottles={costSetup.stockBottles}
          caps={costSetup.caps}
          capItems={costSetup.capItems}
          leftMl={leftMl}
        />
      )}
    </div>
  );
}
