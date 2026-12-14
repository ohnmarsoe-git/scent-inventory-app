import { NextResponse } from "next/server";

import { isMissingGenderColumn } from "@/lib/perfume-gender";
import { createServiceClient } from "@/lib/supabase/admin";
import { serviceRoleKeyProblem } from "@/lib/supabase/service-role";
import { buildSyncCatalog } from "@/lib/sync/catalog";
import { readSyncToken, syncTokenMatches } from "@/lib/sync/token";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const expected = process.env.INVENTORY_SYNC_TOKEN?.trim() ?? "";
  if (!expected) {
    return NextResponse.json(
      { error: "INVENTORY_SYNC_TOKEN is not configured on the inventory app." },
      { status: 503 },
    );
  }

  if (!syncTokenMatches(readSyncToken(request), expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const keyProblem = serviceRoleKeyProblem(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (keyProblem) {
    return NextResponse.json({ error: keyProblem }, { status: 503 });
  }

  const supabase = createServiceClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is not configured on the inventory app.",
      },
      { status: 503 },
    );
  }

  const [brandResult, perfumeResult, liquidResult, priceResult] =
    await Promise.all([
      supabase.from("brands").select("id, name, is_active").order("name"),
      supabase
        .from("perfumes")
        .select(
          "id, brand_id, name, product_type, default_bottle_size_ml, sell_channel, gender, is_active, brands(name)",
        )
        .order("name"),
      supabase
        .from("inventory_items")
        .select("perfume_id, quantity_on_hand, avg_unit_cost_mmk")
        .eq("item_type", "PERFUME_LIQUID"),
      supabase
        .from("price_list_entries")
        .select("perfume_id, size_ml, sell_price_mmk")
        .eq("is_active", true),
    ]);

  type PerfumeQueryRow = {
    id: string;
    brand_id: string;
    name: string;
    product_type?: string | null;
    default_bottle_size_ml: number | null;
    sell_channel?: string | null;
    gender?: string | null;
    is_active: boolean;
    brands?: { name?: string } | { name?: string }[] | null;
  };

  let perfumes = (perfumeResult.data ?? []) as PerfumeQueryRow[];
  if (isMissingGenderColumn(perfumeResult.error)) {
    const fallback = await supabase
      .from("perfumes")
      .select(
        "id, brand_id, name, product_type, default_bottle_size_ml, sell_channel, is_active, brands(name)",
      )
      .order("name");
    if (fallback.error) {
      return NextResponse.json(
        { error: fallback.error.message },
        { status: 500 },
      );
    }
    perfumes = (fallback.data ?? []) as PerfumeQueryRow[];
  } else if (perfumeResult.error) {
    return NextResponse.json(
      { error: perfumeResult.error.message },
      { status: 500 },
    );
  }

  const firstError =
    brandResult.error || liquidResult.error || priceResult.error;
  if (firstError) {
    return NextResponse.json({ error: firstError.message }, { status: 500 });
  }

  const payload = buildSyncCatalog({
    brands: brandResult.data ?? [],
    perfumes,
    liquid: liquidResult.data ?? [],
    prices: priceResult.data ?? [],
  });

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
