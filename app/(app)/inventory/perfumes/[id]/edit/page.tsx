import { notFound } from "next/navigation";

import { PerfumeForm } from "@/components/masters/perfume-form";
import { PageHeader } from "@/components/ui/page-header";
import { isMissingGenderColumn } from "@/lib/perfume-gender";
import { createClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ id: string }>;
};

type PerfumeEditRow = {
  id: string;
  brand_id: string;
  name: string;
  product_type:
    | "EDP"
    | "EDT"
    | "MIST"
    | "DEODORANT"
    | "DEODORANT_SPRAY"
    | "BODY_SPRAY"
    | "OTHER";
  sell_channel?: "DECANT" | "SEALED" | "BOTH" | null;
  gender?: "WOMEN" | "MEN" | "UNISEX" | null;
  default_bottle_size_ml: number;
  notes: string | null;
  is_active: boolean;
  brands?: unknown;
};

export default async function EditPerfumePage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  let perfume: PerfumeEditRow | null = null;

  const [{ data, error: perfumeError }, { data: brands }] = await Promise.all([
    supabase
      .from("perfumes")
      .select(
        "id, brand_id, name, product_type, sell_channel, gender, default_bottle_size_ml, notes, is_active, brands(name)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("brands")
      .select("id, name, is_active")
      .eq("is_active", true)
      .order("name"),
  ]);

  if (isMissingGenderColumn(perfumeError)) {
    const fallback = await supabase
      .from("perfumes")
      .select(
        "id, brand_id, name, product_type, sell_channel, default_bottle_size_ml, notes, is_active, brands(name)",
      )
      .eq("id", id)
      .maybeSingle();
    if (fallback.error || !fallback.data) notFound();
    perfume = fallback.data as PerfumeEditRow;
  } else if (perfumeError || !data) {
    notFound();
  } else {
    perfume = data as PerfumeEditRow;
  }

  const brandOptions = brands ?? [];
  if (
    perfume.brand_id &&
    !brandOptions.some((b) => b.id === perfume!.brand_id)
  ) {
    const { data: currentBrand } = await supabase
      .from("brands")
      .select("id, name, is_active")
      .eq("id", perfume.brand_id)
      .maybeSingle();
    if (currentBrand) brandOptions.unshift(currentBrand);
  }

  const brandName =
    perfume.brands &&
    typeof perfume.brands === "object" &&
    "name" in perfume.brands
      ? String(perfume.brands.name)
      : brandOptions.find((b) => b.id === perfume!.brand_id)?.name ?? "";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader
        title="Edit perfume"
        description={perfume.name}
        backHref="/inventory/perfumes"
        backLabel="Perfumes"
      />
      <PerfumeForm
        mode="edit"
        perfumeId={perfume.id}
        brands={brandOptions}
        defaultValues={{
          brand_id: perfume.brand_id,
          brand_name: brandName,
          name: perfume.name,
          product_type: perfume.product_type,
          sell_channel: perfume.sell_channel ?? "BOTH",
          gender: perfume.gender ?? "UNISEX",
          default_bottle_size_ml: Number(perfume.default_bottle_size_ml),
          notes: perfume.notes ?? "",
          is_active: perfume.is_active,
        }}
      />
    </div>
  );
}
