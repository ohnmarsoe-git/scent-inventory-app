import { marginRate, roundMarketPrice, type ToolChoice } from "./pricing";

/** Target margin band for selling all liquid left in a bottle. */
export const LEFT_ML_MIN_MARGIN = 20;
export const LEFT_ML_MAX_MARGIN = 25;

export type LeftMlOverride = {
  /** Liquid ml this price was set for. A different stock level drops it. */
  ml: number;
  price: number;
};

export type LeftMlPricing = {
  /** Consumable id → quantity used per All left sale (hours for labour). */
  items: Record<string, number>;
  bottleCharge: number;
  /** Target margin percent, 20–25. */
  marginPercent: number;
  overrides: Record<string, LeftMlOverride>;
};

export type LeftMlSetup = {
  /** Consumables that can be added to an All left sale. */
  choices: ToolChoice[];
  pricing: LeftMlPricing;
  /** False until the left_ml_pricing column exists. */
  available: boolean;
};

export const EMPTY_LEFT_ML_SETUP: LeftMlSetup = {
  choices: [],
  pricing: {
    items: {},
    bottleCharge: 0,
    marginPercent: LEFT_ML_MAX_MARGIN,
    overrides: {},
  },
  available: false,
};

export const LEFT_ML_MIGRATION_HINT =
  "Left ml pricing is not in the database yet. In the Supabase SQL editor, run supabase/migrations/20261229220000_left_ml_pricing.sql, then save again.";

function positive(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function roundMl(ml: number) {
  return Math.round(ml * 100) / 100;
}

/**
 * Split pooled liquid into the bottle in use and the full bottles beside it.
 * 180ml of a 100ml scent is 80ml left plus one full 100ml bottle.
 */
export function splitBottleStock(quantityMl: number, bottleSizeMl?: number | null) {
  const total = roundMl(positive(quantityMl));
  const bottle = roundMl(positive(bottleSizeMl));
  if (!(bottle > 0) || total <= bottle) {
    return { leftMl: total, fullBottles: 0, bottleMl: bottle };
  }
  const whole = Math.floor(total / bottle + 1e-9);
  const rest = roundMl(total - whole * bottle);
  if (rest <= 0) return { leftMl: bottle, fullBottles: whole - 1, bottleMl: bottle };
  return { leftMl: rest, fullBottles: whole, bottleMl: bottle };
}

export function isLabourItem(name: string) {
  return /labou?r/i.test(name);
}

export function clampLeftMlMargin(value: unknown) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return LEFT_ML_MAX_MARGIN;
  return Math.min(LEFT_ML_MAX_MARGIN, Math.max(LEFT_ML_MIN_MARGIN, num));
}

/** Before the first save: box, bubble wrap, and labour. */
export function defaultLeftMlItems(choices: ToolChoice[]) {
  const items: Record<string, number> = {};
  for (const choice of choices) {
    if (/\bbox\b|bubble|labou?r/i.test(choice.name)) items[choice.id] = 1;
  }
  return items;
}

export function parseLeftMlPricing(value: unknown, choices: ToolChoice[]): LeftMlPricing {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return { ...EMPTY_LEFT_ML_SETUP.pricing, items: defaultLeftMlItems(choices) };
  }
  const raw = asRecord(value);
  const known = new Set(choices.map((choice) => choice.id));
  const items: Record<string, number> = {};
  for (const [id, qty] of Object.entries(asRecord(raw.items))) {
    if (known.has(id) && positive(qty)) items[id] = positive(qty);
  }
  const overrides: Record<string, LeftMlOverride> = {};
  for (const [id, entry] of Object.entries(asRecord(raw.overrides))) {
    const row = asRecord(entry);
    const ml = positive(row.ml);
    const price = positive(row.price);
    if (ml && price) overrides[id] = { ml, price };
  }
  return {
    items,
    bottleCharge: positive(raw.bottleCharge),
    marginPercent: clampLeftMlMargin(raw.marginPercent),
    overrides,
  };
}

export function leftMlItems(choices: ToolChoice[], items: Record<string, number>) {
  return choices.flatMap((choice) => {
    const quantity = positive(items[choice.id]);
    return quantity ? [{ ...choice, quantity, total: choice.unitCost * quantity }] : [];
  });
}

/** Sell price that leaves `marginPercent` of the price as profit. */
export function priceAtMargin(cost: number, marginPercent: number) {
  if (!(cost > 0)) return 0;
  const rate = clampLeftMlMargin(marginPercent) / 100;
  const price = roundMarketPrice(cost / (1 - rate));
  const floor = cost / (1 - LEFT_ML_MIN_MARGIN / 100);
  const ceiling = cost / (1 - LEFT_ML_MAX_MARGIN / 100);
  if (price < floor) return Math.ceil(floor / 500) * 500;
  if (price > ceiling && price - 500 >= floor) return price - 500;
  return price;
}

export type LeftMlHealth = "ok" | "low" | "high" | "below_cost" | "unknown";

export function leftMlHealth(price: number, cost: number): LeftMlHealth {
  if (!(price > 0) || !(cost > 0)) return "unknown";
  if (price + 0.001 < cost) return "below_cost";
  const percent = Math.round(((price - cost) / price) * 100);
  if (percent < LEFT_ML_MIN_MARGIN) return "low";
  if (percent > LEFT_ML_MAX_MARGIN) return "high";
  return "ok";
}

export function leftMlOverrideFor(
  pricing: LeftMlPricing,
  perfumeId: string,
  ml: number,
) {
  const saved = pricing.overrides[perfumeId];
  if (!saved || Math.abs(saved.ml - roundMl(ml)) >= 0.011) return null;
  return saved.price;
}

export function leftMlQuote(opts: {
  costPerMl: number;
  ml: number;
  choices: ToolChoice[];
  items: Record<string, number>;
  bottleCharge: number;
  marginPercent: number;
}) {
  const ml = roundMl(opts.ml);
  const liquid = positive(opts.costPerMl) * positive(ml);
  const items = leftMlItems(opts.choices, opts.items);
  const extras = items.reduce((sum, item) => sum + item.total, 0);
  const bottleCharge = positive(opts.bottleCharge);
  const cost = liquid > 0 ? liquid + extras + bottleCharge : 0;
  return {
    ml,
    liquid,
    items,
    extras,
    bottleCharge,
    cost,
    suggested: priceAtMargin(cost, opts.marginPercent),
    low: priceAtMargin(cost, LEFT_ML_MIN_MARGIN),
    high: priceAtMargin(cost, LEFT_ML_MAX_MARGIN),
  };
}

export function leftMlMargin(price: number, cost: number) {
  return cost > 0 ? marginRate(price, cost) : null;
}
