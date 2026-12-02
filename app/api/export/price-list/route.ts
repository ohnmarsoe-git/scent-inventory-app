import { NextResponse } from "next/server";

import { exportCustomerPriceList } from "@/lib/domain/customer-price-list-export";
import type { CustomerPriceListPerfume } from "@/lib/domain/customer-price-list";
import type { PerfumeSellChannel } from "@/lib/domain/pricing";
import {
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

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab") === "full" ? "full" : "decant";
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";

  let perfumes: PerfumeRow[] | null = null;
  let perfumeError: { message: string } | null = null;

  const [perfumeResult, { data: entries, error }] = await Promise.all([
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
  ]);

  if (isMissingGenderColumn(perfumeResult.error)) {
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

  if (perfumeError || error) {
    return NextResponse.json(
      { error: perfumeError?.message || error?.message || "Load failed" },
      { status: 500 },
    );
  }

  const { data: liquid } = await supabase
    .from("inventory_items")
    .select("perfume_id, quantity_on_hand, avg_unit_cost_mmk")
    .eq("item_type", "PERFUME_LIQUID");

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

  const perfumeRows: CustomerPriceListPerfume[] = (perfumes ?? []).map((p) => {
    const cost = costByPerfume.get(p.id);
    return {
      id: p.id,
      label: perfumeLabel(p),
      costPerMl: cost && cost.weight > 0 ? cost.value / cost.weight : 0,
      quantityMl: stockByPerfume.get(p.id) ?? 0,
      bottleSizeMl: Number(p.default_bottle_size_ml) || 0,
      sellChannel: asSellChannel(p.sell_channel),
      gender: asPerfumeGender(p.gender),
    };
  });

  const savedPrices: Record<string, number> = {};
  for (const entry of entries ?? []) {
    const key = `${entry.perfume_id}:${Number(entry.size_ml)}`;
    savedPrices[key] = Number(entry.sell_price_mmk);
  }

  const exported = exportCustomerPriceList({
    tab,
    perfumes: perfumeRows,
    savedPrices,
    format,
  });

  const body =
    typeof exported.body === "string"
      ? exported.body
      : Buffer.from(exported.body);

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": exported.contentType,
      "Content-Disposition": `attachment; filename="${exported.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
