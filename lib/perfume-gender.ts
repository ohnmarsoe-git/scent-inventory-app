import type { PerfumeGenderCode } from "@/lib/domain/customer-price-list";

export function asPerfumeGender(value: unknown): PerfumeGenderCode | null {
  if (value === "WOMEN" || value === "MEN" || value === "UNISEX") {
    return value;
  }
  return null;
}

/** Map free-text search like "women" / "for her" to a gender code. */
export function genderFromSearchText(
  value: string | null | undefined,
): PerfumeGenderCode | null {
  const text = value?.trim().toLowerCase() ?? "";
  if (!text) return null;
  if (
    text === "w" ||
    text === "women" ||
    text === "woman" ||
    text === "female" ||
    text === "for her" ||
    text === "(w)"
  ) {
    return "WOMEN";
  }
  if (
    text === "m" ||
    text === "men" ||
    text === "man" ||
    text === "male" ||
    text === "for him" ||
    text === "(m)"
  ) {
    return "MEN";
  }
  if (
    text === "u" ||
    text === "uni" ||
    text === "unisex" ||
    text === "(u)"
  ) {
    return "UNISEX";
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
