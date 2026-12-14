import {
  PRICE_LIST_SIZES,
  SALE_SIZES,
  fullSizeRowSizes,
  resolveFullSizePrice,
  resolveSellPrice,
  showsOnDecantPriceList,
  showsOnSealedPriceList,
  type PerfumeSellChannel,
} from "@/lib/domain/pricing";
import { perfumeLabel } from "@/lib/supabase/relations";

export type SyncProductType = "ORIGINAL_BOTTLE" | "ORIGINAL_MINIATURE" | "DECANT";

export type SyncUnit = {
  externalId: string;
  productType: SyncProductType;
  sizeMl: number;
  quantity: number;
  sellPrice: number | null;
  labelEn: string;
  labelMy: string;
};

export type SyncPerfume = {
  externalId: string;
  brandExternalId: string;
  name: string;
  concentration: string | null;
  gender: string | null;
  bottleSizeMl: number;
  sellChannel: PerfumeSellChannel;
  isActive: boolean;
  liquidMl: number;
  units: SyncUnit[];
};

export type SyncBrand = {
  externalId: string;
  name: string;
  isActive: boolean;
};

export type SyncCatalogPayload = {
  generatedAt: string;
  brands: SyncBrand[];
  perfumes: SyncPerfume[];
};

type BrandRow = {
  id: string;
  name: string;
  is_active: boolean;
};

type PerfumeRow = {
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

type LiquidRow = {
  perfume_id: string | null;
  quantity_on_hand: number | string;
  avg_unit_cost_mmk: number | string;
};

type PriceRow = {
  perfume_id: string;
  size_ml: number | string;
  sell_price_mmk: number | string;
};

function asSellChannel(value: unknown): PerfumeSellChannel {
  if (value === "DECANT" || value === "SEALED" || value === "BOTH") {
    return value;
  }
  return "BOTH";
}

function sealedProductType(sizeMl: number): SyncProductType {
  return sizeMl <= 15 ? "ORIGINAL_MINIATURE" : "ORIGINAL_BOTTLE";
}

function unitExternalId(
  perfumeId: string,
  productType: SyncProductType,
  sizeMl: number,
) {
  return `${perfumeId}:${productType}:${sizeMl}`;
}

function roundSize(size: number) {
  return Math.round(size * 100) / 100;
}

function wholeUnits(liquidMl: number, sizeMl: number) {
  if (!(liquidMl > 0) || !(sizeMl > 0)) return 0;
  return Math.max(0, Math.floor(liquidMl / sizeMl + 1e-9));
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
    next[roundSize(size)] = price;
  }
  return next;
}

export function buildSyncCatalog(input: {
  brands: BrandRow[];
  perfumes: PerfumeRow[];
  liquid: LiquidRow[];
  prices: PriceRow[];
}): SyncCatalogPayload {
  const stockByPerfume = new Map<string, number>();
  const costByPerfume = new Map<string, number>();

  for (const row of input.liquid) {
    if (!row.perfume_id) continue;
    const qty = Number(row.quantity_on_hand);
    const stockQty = Number.isFinite(qty) ? Math.max(qty, 0) : 0;
    stockByPerfume.set(
      row.perfume_id,
      (stockByPerfume.get(row.perfume_id) ?? 0) + stockQty,
    );
    const cost = Number(row.avg_unit_cost_mmk);
    if (Number.isFinite(cost) && cost > 0) {
      costByPerfume.set(row.perfume_id, cost);
    }
  }

  const savedPrices: Record<string, number> = {};
  for (const entry of input.prices) {
    const key = `${entry.perfume_id}:${roundSize(Number(entry.size_ml))}`;
    savedPrices[key] = Number(entry.sell_price_mmk);
  }

  const brands: SyncBrand[] = input.brands.map((brand) => ({
    externalId: brand.id,
    name: brand.name,
    isActive: brand.is_active,
  }));

  const perfumes: SyncPerfume[] = input.perfumes.map((perfume) => {
    const channel = asSellChannel(perfume.sell_channel);
    const liquidMl = stockByPerfume.get(perfume.id) ?? 0;
    const costPerMl = costByPerfume.get(perfume.id) ?? 0;
    const bottleSizeMl = Number(perfume.default_bottle_size_ml) || 0;
    const label = perfumeLabel(perfume);
    const savedBySize = savedBySizeFor(perfume.id, savedPrices);
    const units: SyncUnit[] = [];

    if (showsOnDecantPriceList(channel)) {
      const sizes = new Set<number>([...PRICE_LIST_SIZES, ...SALE_SIZES]);
      for (const size of Object.keys(savedBySize).map(Number)) {
        if (size > 0) sizes.add(roundSize(size));
      }

      for (const sizeMl of [...sizes].sort((a, b) => a - b)) {
        if (
          showsOnSealedPriceList(channel) &&
          bottleSizeMl > 0 &&
          Math.abs(sizeMl - bottleSizeMl) < 0.011 &&
          sizeMl >= 50
        ) {
          continue;
        }

        const resolved = resolveSellPrice({
          label,
          sizeMl,
          costPerMl,
          saved: savedBySize[sizeMl],
        });
        units.push({
          externalId: unitExternalId(perfume.id, "DECANT", sizeMl),
          productType: "DECANT",
          sizeMl,
          quantity: wholeUnits(liquidMl, sizeMl),
          sellPrice: resolved.price > 0 ? resolved.price : null,
          labelEn: `${sizeMl}ml Decant`,
          labelMy: `${sizeMl}ml ဒီကန့်`,
        });
      }
    }

    if (showsOnSealedPriceList(channel)) {
      const sizes = fullSizeRowSizes({
        label,
        bottleSizeMl,
        savedBySize,
      });
      for (const sizeMl of sizes) {
        const productType = sealedProductType(sizeMl);
        const quote = resolveFullSizePrice({
          label,
          costPerMl,
          bottleSizeMl: sizeMl,
          saved: savedBySize[sizeMl],
        });
        units.push({
          externalId: unitExternalId(perfume.id, productType, sizeMl),
          productType,
          sizeMl,
          quantity: wholeUnits(liquidMl, sizeMl),
          sellPrice: quote.price > 0 ? quote.price : null,
          labelEn:
            productType === "ORIGINAL_MINIATURE"
              ? `${sizeMl}ml Original Miniature`
              : `${sizeMl}ml Original Bottle`,
          labelMy:
            productType === "ORIGINAL_MINIATURE"
              ? `${sizeMl}ml မူရင်းမီနီယာချာ`
              : `${sizeMl}ml မူရင်းပုလင်း`,
        });
      }
    }

    return {
      externalId: perfume.id,
      brandExternalId: perfume.brand_id,
      name: perfume.name,
      concentration: perfume.product_type ?? null,
      gender: perfume.gender ?? null,
      bottleSizeMl,
      sellChannel: channel,
      isActive: perfume.is_active,
      liquidMl,
      units,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    brands,
    perfumes,
  };
}
