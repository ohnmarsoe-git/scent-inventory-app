import type { PerfumeGenderCode } from "@/lib/domain/customer-price-list";

export function asPerfumeGender(value: unknown): PerfumeGenderCode | null {
  if (value === "WOMEN" || value === "MEN" || value === "UNISEX") {
    return value;
  }
  return null;
}

export function isMissingGenderColumn(error: { message?: string } | null | undefined) {
  const message = error?.message ?? "";
  return (
    message.includes("gender") ||
    message.includes("perfume_gender") ||
    /column .*gender.* does not exist/i.test(message)
  );
}

export const PERFUME_GENDER_MIGRATION_HINT =
  "Gender is not in the database yet. In the Supabase SQL editor, run supabase/migrations/20261201140000_perfume_gender.sql, then reload. Until then, customer exports group from name markers like (W)/(M)/(U).";
