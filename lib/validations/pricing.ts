import { z } from "zod";

export const priceListCellSchema = z.object({
  perfume_id: z.string().uuid(),
  size_ml: z.coerce.number().positive(),
  sell_price_mmk: z.coerce.number().min(0),
});

export const upsertPriceListSchema = z.object({
  cells: z.array(priceListCellSchema).min(1),
});

export const priceListCostBasisSchema = z.object({
  tool_ids: z.array(z.string().uuid()),
  tool_sizes: z.array(z.coerce.number().positive()),
  bottles: z.object({
    2: z.coerce.number().min(0),
    3: z.coerce.number().min(0),
    5: z.coerce.number().min(0),
    10: z.coerce.number().min(0),
    20: z.coerce.number().min(0),
    30: z.coerce.number().min(0),
  }),
});

export const leftMlPricingSchema = z.object({
  items: z.record(z.string().uuid(), z.coerce.number().positive()),
  bottleCharge: z.coerce.number().min(0),
  marginPercent: z.coerce.number().min(20).max(25),
  overrides: z.record(
    z.string().uuid(),
    z.object({
      ml: z.coerce.number().positive(),
      price: z.coerce.number().positive(),
    }),
  ),
});

export type PriceListCellInput = z.infer<typeof priceListCellSchema>;
