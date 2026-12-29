import { cn, formatMmk } from "@/lib/utils";

export { cn, formatMmk };

export const fieldClass = "field";

export const labelClass = "label";

export const btnPrimaryClass = "btn-primary";

export const btnSecondaryClass = "btn-secondary";

export const PRODUCT_TYPE_LABELS: Record<string, string> = {
  EDP: "Eau de Parfum",
  EDT: "Eau de Toilette",
  MIST: "Mist",
  DEODORANT: "Deodorant",
  DEODORANT_SPRAY: "Deodorant Spray",
  BODY_SPRAY: "Body Spray",
  OTHER: "Other",
};

export const SELL_CHANNEL_LABELS: Record<string, string> = {
  DECANT: "Decant pour",
  SEALED: "Sealed / mini",
  BOTH: "Both",
};

export const PERFUME_GENDER_LABELS: Record<string, string> = {
  WOMEN: "Women",
  MEN: "Men",
  UNISEX: "Unisex",
};

export const CONSUMABLE_CATEGORIES = [
  "Bottle",
  "Twist bottle",
  "Atomizer",
  "Cap",
  "Sticker",
  "Label",
  "Box",
  "Shopping Bag",
  "Packaging",
  "Other",
] as const;
