import { notFound } from "next/navigation";

import { PerfumeForm } from "@/components/masters/perfume-form";
import { PageHeader } from "@/components/ui/page-header";
import { isMissingGenderColumn } from "@/lib/perfume-gender";
import { createClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditPerfumePage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  let [{ data: perfume, error: perfumeError }, { data: brands }] =
    await Promise.all([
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
    perfume = fallback.data;
    perfumeError = fallback.error;
  }

  if (perfumeError || !perfume) notFound();

  const brandOptions = brands ?? [];
  if (
    perfume.brand_id &&
    !brandOptions.some((b) => b.id === perfume.brand_id)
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
      : brandOptions.find((b) => b.id === perfume.brand_id)?.name ?? "";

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
          gender:
            (perfume as { gender?: "WOMEN" | "MEN" | "UNISEX" }).gender ??
            "UNISEX",
          default_bottle_size_ml: Number(perfume.default_bottle_size_ml),
          notes: perfume.notes ?? "",
          is_active: perfume.is_active,
        }}
      />
    </div>
  );
}
