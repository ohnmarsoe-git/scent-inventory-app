import { toCsv } from "@/lib/csv";
import {
  PRICE_LIST_SIZES,
  fullSizeRowSizes,
  isFullSizeListCandidate,
  resolveFullSizePrice,
  resolveSellPrice,
  showsOnDecantPriceList,
  showsOnSealedPriceList,
  type PerfumeSellChannel,
} from "@/lib/domain/pricing";

export type PerfumeGenderCode = "WOMEN" | "MEN" | "UNISEX";

export type CustomerPriceListPerfume = {
  id: string;
  label: string;
  costPerMl: number;
  quantityMl: number;
  bottleSizeMl: number;
  sellChannel: PerfumeSellChannel;
  /** Stored perfume.gender when available. */
  gender?: PerfumeGenderCode | null;
};

export type CustomerPriceListTab = "decant" | "full";

/** Customer-facing gender groups, Women first then Men. */
export type ScentGenderGroup = "women" | "unisex" | "men";

export const SCENT_GENDER_ORDER: ScentGenderGroup[] = [
  "women",
  "unisex",
  "men",
];

export const SCENT_GENDER_LABELS: Record<ScentGenderGroup, string> = {
  women: "Women",
  unisex: "Unisex",
  men: "Men",
};

/** One customer-facing decant row: scent + sell prices only (no margin %). */
export type CustomerDecantPriceRow = {
  scent: string;
  gender: ScentGenderGroup;
  prices: Record<number, number | null>;
};

/** One customer-facing sealed/mini row. */
export type CustomerFullPriceRow = {
  scent: string;
  gender: ScentGenderGroup;
  sizeMl: number;
  price: number;
};

export type CustomerPriceGroup<T> = {
  gender: ScentGenderGroup;
  label: string;
  rows: T[];
};

function cellKey(perfumeId: string, sizeMl: number) {
  return `${perfumeId}:${sizeMl}`;
}

function savedBySizeFor(
  perfumeId: string,
  prices: Record<string, number>,
): Record<number, number> {
  const prefix = `${perfumeId}:`;
  const next: Record<number, number> = {};
  for (const [key, price] of Object.entries(prices)) {
    if (!key.startsWith(prefix) || !(price > 0)) continue;
    const size = Number(key.slice(prefix.length));
    if (!Number.isFinite(size) || size <= 0) continue;
    next[size] = price;
  }
  return next;
}

/**
 * Infer Women / Men / Unisex from scent naming used in stock sheets:
 * (W)/(M)/(U), For Her / For Him, Women / Men / Unisex in the name.
 * Defaults to Unisex when unmarked. Prefer perfume.gender when set.
 */
export function inferScentGender(label: string): ScentGenderGroup {
  const text = label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  if (
    /\(\s*w\s*\)/.test(text) ||
    /\bfor\s+her\b/.test(text) ||
    /\bwomen\b/.test(text) ||
    /\bfemale\b/.test(text) ||
    /\bladie'?s?\b/.test(text)
  ) {
    return "women";
  }

  if (
    /\(\s*m\s*\)/.test(text) ||
    /\bfor\s+him\b/.test(text) ||
    /\bmen\b/.test(text) ||
    /\bmale\b/.test(text) ||
    /\bgentleman\b/.test(text)
  ) {
    return "men";
  }

  if (/\(\s*u\s*\)/.test(text) || /\bunisex\b/.test(text)) {
    return "unisex";
  }

  return "unisex";
}

export function resolveScentGender(opts: {
  gender?: PerfumeGenderCode | null;
  label: string;
}): ScentGenderGroup {
  if (opts.gender === "WOMEN") return "women";
  if (opts.gender === "MEN") return "men";
  if (opts.gender === "UNISEX") return "unisex";
  return inferScentGender(opts.label);
}

function genderRank(gender: ScentGenderGroup) {
  return SCENT_GENDER_ORDER.indexOf(gender);
}

function compareByGenderThenName(
  a: { gender: ScentGenderGroup; scent: string },
  b: { gender: ScentGenderGroup; scent: string },
) {
  const byGender = genderRank(a.gender) - genderRank(b.gender);
  if (byGender !== 0) return byGender;
  return a.scent.localeCompare(b.scent, undefined, { sensitivity: "base" });
}

export function groupCustomerRows<T extends { gender: ScentGenderGroup }>(
  rows: T[],
): CustomerPriceGroup<T>[] {
  const buckets = new Map<ScentGenderGroup, T[]>();
  for (const gender of SCENT_GENDER_ORDER) buckets.set(gender, []);
  for (const row of rows) {
    buckets.get(row.gender)?.push(row);
  }

  const groups: CustomerPriceGroup<T>[] = [];
  for (const gender of SCENT_GENDER_ORDER) {
    const list = buckets.get(gender) ?? [];
    if (!list.length) continue;
    groups.push({
      gender,
      label: SCENT_GENDER_LABELS[gender],
      rows: list,
    });
  }
  return groups;
}

/**
 * Decant pour list for customers.
 * Sell prices only — no cost, stock, or margin %.
 * Hides empty Both-channel bottles; Decant-only scents stay even at 0 ml.
 * Ordered Women → Unisex → Men, then A–Z within each group.
 */
export function buildCustomerDecantRows(
  perfumes: CustomerPriceListPerfume[],
  savedPrices: Record<string, number>,
): CustomerDecantPriceRow[] {
  const rows: CustomerDecantPriceRow[] = [];

  for (const perfume of perfumes) {
    if (!showsOnDecantPriceList(perfume.sellChannel)) continue;
    if (
      !(perfume.quantityMl > 0) &&
      perfume.sellChannel !== "DECANT"
    ) {
      continue;
    }

    const prices: Record<number, number | null> = {};
    let hasPrice = false;
    for (const size of PRICE_LIST_SIZES) {
      const key = cellKey(perfume.id, size);
      const resolved = resolveSellPrice({
        label: perfume.label,
        sizeMl: size,
        costPerMl: perfume.costPerMl,
        saved: savedPrices[key],
      });
      const price = resolved.price > 0 ? resolved.price : null;
      prices[size] = price;
      if (price != null) hasPrice = true;
    }
    if (!hasPrice) continue;

    rows.push({
      scent: perfume.label,
      gender: resolveScentGender({
        gender: perfume.gender,
        label: perfume.label,
      }),
      prices,
    });
  }

  return rows.sort(compareByGenderThenName);
}

/**
 * Sealed / mini list for customers.
 * Sell prices only — no cost, stock, or margin %.
 * Ordered Women → Unisex → Men, then A–Z within each group.
 */
export function buildCustomerFullRows(
  perfumes: CustomerPriceListPerfume[],
  savedPrices: Record<string, number>,
): CustomerFullPriceRow[] {
  const rows: CustomerFullPriceRow[] = [];

  for (const perfume of perfumes) {
    if (!showsOnSealedPriceList(perfume.sellChannel)) continue;

    const savedBySize = savedBySizeFor(perfume.id, savedPrices);
    if (
      !isFullSizeListCandidate({
        label: perfume.label,
        bottleSizeMl: perfume.bottleSizeMl,
        quantityMl: perfume.quantityMl,
        savedBySize,
        sellChannel: perfume.sellChannel,
      })
    ) {
      continue;
    }
    // Customer list: skip sold-out unless channel is sealed-only (catalog).
    if (!(perfume.quantityMl > 0) && perfume.sellChannel !== "SEALED") {
      continue;
    }

    const sizes = fullSizeRowSizes({
      label: perfume.label,
      bottleSizeMl: perfume.bottleSizeMl,
      savedBySize,
    });
    const gender = resolveScentGender({
      gender: perfume.gender,
      label: perfume.label,
    });

    for (const size of sizes) {
      const key = cellKey(perfume.id, size);
      const quote = resolveFullSizePrice({
        label: perfume.label,
        costPerMl: perfume.costPerMl,
        bottleSizeMl: size,
        saved: savedPrices[key],
      });
      if (!(quote.price > 0)) continue;
      rows.push({
        scent: perfume.label,
        gender,
        sizeMl: size,
        price: quote.price,
      });
    }
  }

  return rows.sort((a, b) => {
    const byGroup = compareByGenderThenName(a, b);
    if (byGroup !== 0) return byGroup;
    return a.sizeMl - b.sizeMl;
  });
}

export function customerDecantCsv(rows: CustomerDecantPriceRow[]): string {
  const headers = [
    "Group",
    "Scent",
    ...PRICE_LIST_SIZES.map((size) => `${size}ml`),
  ];
  const groups = groupCustomerRows(rows);
  const csvRows: Array<Array<string | number | null | undefined>> = [];

  for (const group of groups) {
    csvRows.push([group.label, "", ...PRICE_LIST_SIZES.map(() => "")]);
    for (const row of group.rows) {
      csvRows.push([
        "",
        row.scent,
        ...PRICE_LIST_SIZES.map((size) => row.prices[size] ?? ""),
      ]);
    }
  }

  return toCsv(headers, csvRows);
}

export function customerFullCsv(rows: CustomerFullPriceRow[]): string {
  const groups = groupCustomerRows(rows);
  const csvRows: Array<Array<string | number | null | undefined>> = [];

  for (const group of groups) {
    csvRows.push([group.label, "", "", ""]);
    for (const row of group.rows) {
      csvRows.push(["", row.scent, row.sizeMl, row.price]);
    }
  }

  // Keep a Group column so Excel shows Women / Men sections clearly.
  return toCsv(["Group", "Scent", "Size (ml)", "Price (MMK)"], csvRows);
}

export function formatCustomerPrice(value: number | null | undefined): string {
  // ASCII hyphen — Excel/Numbers mojibake Unicode em dashes on Mac.
  if (value == null || !(value > 0)) return "-";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(value);
}
