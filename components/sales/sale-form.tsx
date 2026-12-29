"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { LeftMlMargin, LeftMlMarginSelect } from "@/components/sales/left-ml-pricing";
import { findOrCreateCustomerByName } from "@/lib/actions/customers";
import { createSale, updateSale } from "@/lib/actions/sales";
import { allocateBundleUnitPrices } from "@/lib/domain/bundles";
import {
  EMPTY_LEFT_ML_SETUP,
  isLabourItem,
  leftMlHealth,
  leftMlItems,
  leftMlOverrideFor,
  leftMlQuote,
  priceAtMargin,
  splitBottleStock,
  type LeftMlSetup,
} from "@/lib/domain/left-ml-pricing";
import {
  PRESENT_SIZES,
  SALE_SIZES,
  fullSizeRowSizes,
  resolveSellPrice,
  resolveFullSizePrice,
  quoteCogs,
  marginRate,
  formatMargin,
  marginHealth,
  priceFloorFromCogs,
  packagingCostForSize,
  capExtraForSize,
  type CapExtras,
  type PackagingCosts,
} from "@/lib/domain/pricing";
import {
  btnPrimaryClass,
  btnSecondaryClass,
  fieldClass,
  formatMmk,
  labelClass,
} from "@/lib/ui";
import {
  createSaleOrderSchema,
  updateSaleOrderSchema,
  PAYMENT_METHOD_LABELS,
} from "@/lib/validations/sales";

export type CustomerOption = { id: string; name: string };

export type BottleOption = {
  perfume_id: string;
  label: string;
  ml_on_hand: number;
  cost_per_ml: number;
  bottle_size_ml: number;
};

export type BundleOption = {
  id: string;
  name: string;
  size_ml: number;
  sale_price_mmk: number;
  items: Array<{ perfume_id: string; quantity: number }>;
};

export type SaleFormInitialLine = {
  perfume_id: string;
  size_ml: number;
  quantity: number;
  unit_sale_price_mmk: number;
  line_discount_mmk?: number;
  with_cap?: boolean;
  is_present?: boolean;
};

type SaleFormProps = {
  mode?: "create" | "edit";
  saleId?: string;
  customers: CustomerOption[];
  bottles: BottleOption[];
  /** key: perfumeId:sizeMl */
  prices: Record<string, number>;
  packaging: PackagingCosts;
  caps: CapExtras;
  leftMl?: LeftMlSetup;
  bundles?: BundleOption[];
  initialCustomerId?: string | null;
  initialCustomerName?: string;
  initialSaleDate?: string;
  initialDiscountMmk?: number;
  initialNotes?: string | null;
  initialLines?: SaleFormInitialLine[];
};

type LeftLine = {
  items: Record<string, number>;
  bottleCharge: number;
  marginPercent: number;
  /** False once the build-up changes, so the saved price list value is dropped. */
  useSaved: boolean;
};

type Line = {
  perfume_id: string;
  size_ml: number;
  quantity: number;
  unit_sale_price_mmk: number;
  line_discount_mmk: number;
  price_touched: boolean;
  sell_all: boolean;
  /** Cost build-up for All left lines. */
  left?: LeftLine;
  full_bottle: boolean;
  with_cap: boolean;
  is_present: boolean;
  from_bundle?: string | null;
};

const chipBase =
  "inline-flex min-h-9 flex-col items-center justify-center gap-0.5 border px-2.5 py-1.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-45";
const chipIdle =
  `${chipBase} border-[var(--stroke)] bg-[var(--canvas)] text-[var(--ink-soft)] hover:border-[var(--ink)] hover:text-[var(--ink)]`;
const chipActive =
  `${chipBase} border-[var(--ink)] bg-[var(--ink)] text-white`;

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatMl(ml: number) {
  const rounded = Math.round(ml * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function priceFor(
  bottle: BottleOption | undefined,
  size: number,
  prices: Record<string, number>,
) {
  if (!bottle) return 0;
  return resolveSellPrice({
    label: bottle.label,
    sizeMl: size,
    costPerMl: bottle.cost_per_ml,
    saved: prices[`${bottle.perfume_id}:${size}`],
  }).price;
}

function fullSizeQuoteFor(
  bottle: BottleOption | undefined,
  prices: Record<string, number>,
  sizeMl?: number,
) {
  if (!bottle) return null;
  const size =
    sizeMl != null && sizeMl > 0
      ? sizeMl
      : bottle.bottle_size_ml > 0
        ? bottle.bottle_size_ml
        : 0;
  if (!(size > 0)) return null;
  return resolveFullSizePrice({
    label: bottle.label,
    costPerMl: bottle.cost_per_ml,
    bottleSizeMl: size,
    saved: prices[`${bottle.perfume_id}:${size}`],
  });
}

function sealedSizesFor(bottle: BottleOption, prices: Record<string, number>) {
  const prefix = `${bottle.perfume_id}:`;
  const savedBySize: Record<number, number> = {};
  for (const [key, price] of Object.entries(prices)) {
    if (key.startsWith(prefix)) savedBySize[Number(key.slice(prefix.length))] = price;
  }
  return fullSizeRowSizes({
    label: bottle.label,
    bottleSizeMl: bottle.bottle_size_ml,
    savedBySize,
  });
}

function isFullBottleLine(
  bottle: BottleOption | undefined,
  sizeMl: number,
  withCap: boolean,
  prices: Record<string, number>,
  isPresent = false,
) {
  if (!bottle || withCap || isPresent || !(sizeMl > 0)) return false;
  return sealedSizesFor(bottle, prices).some(
    (size) => Math.abs(size - sizeMl) < 0.011,
  );
}

function isPresentSize(sizeMl: number) {
  return PRESENT_SIZES.some((size) => Math.abs(size - sizeMl) < 0.011);
}

function fullBottleQuotesFor(
  bottle: BottleOption | undefined,
  prices: Record<string, number>,
) {
  if (!bottle) return [];
  return sealedSizesFor(bottle, prices)
    .map((size) => {
      const quote = fullSizeQuoteFor(bottle, prices, size);
      if (!quote) return null;
      const canSell = bottle.ml_on_hand + 0.01 >= size;
      return { size, quote, canSell };
    })
    .filter((row): row is NonNullable<typeof row> => row != null);
}

function priceWithCap(
  bottle: BottleOption | undefined,
  size: number,
  prices: Record<string, number>,
  withCap: boolean,
  caps: CapExtras,
) {
  const base = priceFor(bottle, size, prices);
  if (!withCap) return base;
  return base + capExtraForSize(caps, size);
}

function openBottleMl(bottle: BottleOption | undefined) {
  return bottle ? splitBottleStock(bottle.ml_on_hand, bottle.bottle_size_ml).leftMl : 0;
}

function defaultLeft(setup: LeftMlSetup): LeftLine {
  return {
    items: { ...setup.pricing.items },
    bottleCharge: setup.pricing.bottleCharge,
    marginPercent: setup.pricing.marginPercent,
    useSaved: true,
  };
}

function leftQuoteFor(
  bottle: BottleOption | undefined,
  size: number,
  setup: LeftMlSetup,
  left: LeftLine,
) {
  return leftMlQuote({
    costPerMl: bottle?.cost_per_ml ?? 0,
    ml: size,
    choices: setup.choices,
    items: left.items,
    bottleCharge: left.bottleCharge,
    marginPercent: left.marginPercent,
  });
}

function allLeftPrice(
  bottle: BottleOption | undefined,
  size: number,
  prices: Record<string, number>,
  setup: LeftMlSetup,
  left: LeftLine,
  capExtra = 0,
) {
  if (!bottle) return 0;
  const quote = leftQuoteFor(bottle, size, setup, left);
  const saved = left.useSaved ? leftMlOverrideFor(setup.pricing, bottle.perfume_id, size) : null;
  if (saved) return saved + capExtra;
  if (quote.cost > 0) return priceAtMargin(quote.cost + capExtra, left.marginPercent);
  return priceFor(bottle, size, prices) + left.bottleCharge + capExtra;
}

function blankLine(
  bottles: BottleOption[],
  prices: Record<string, number>,
  setup: LeftMlSetup,
): Line {
  const bottle = bottles[0];
  const left = openBottleMl(bottle);
  const sellAll = left > 0 && left < 10;
  const size = sellAll ? left : 10;
  const leftLine = defaultLeft(setup);
  return {
    perfume_id: bottle?.perfume_id ?? "",
    size_ml: size,
    quantity: 1,
    unit_sale_price_mmk: sellAll
      ? allLeftPrice(bottle, size, prices, setup, leftLine)
      : priceFor(bottle, size, prices),
    line_discount_mmk: 0,
    price_touched: false,
    sell_all: sellAll,
    left: sellAll ? leftLine : undefined,
    full_bottle: false,
    with_cap: false,
    is_present: false,
    from_bundle: null,
  };
}

function lineGross(line: Pick<Line, "quantity" | "unit_sale_price_mmk">) {
  return (Number(line.quantity) || 0) * (Number(line.unit_sale_price_mmk) || 0);
}

function lineNet(line: Line) {
  return Math.max(
    0,
    Math.round((lineGross(line) - (Number(line.line_discount_mmk) || 0)) * 100) /
      100,
  );
}

export function SaleForm({
  mode = "create",
  saleId,
  customers,
  bottles,
  prices,
  packaging,
  caps,
  leftMl = EMPTY_LEFT_ML_SETUP,
  bundles = [],
  initialCustomerId = null,
  initialCustomerName = "",
  initialSaleDate,
  initialDiscountMmk = 0,
  initialNotes = "",
  initialLines,
}: SaleFormProps) {
  const router = useRouter();
  const isEdit = mode === "edit";
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [customerList, setCustomerList] = useState(customers);
  const [customerQuery, setCustomerQuery] = useState(initialCustomerName);
  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const [openSuggest, setOpenSuggest] = useState(false);
  const [saleDate, setSaleDate] = useState(initialSaleDate || todayIso());
  const [orderDiscount, setOrderDiscount] = useState(Number(initialDiscountMmk) || 0);
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [payNow, setPayNow] = useState(!isEdit);
  const [method, setMethod] = useState<
    "cash" | "bank_transfer" | "mobile_wallet" | "card" | "other"
  >("mobile_wallet");
  const [paymentFee, setPaymentFee] = useState(0);
  const [bundleId, setBundleId] = useState(bundles[0]?.id ?? "");
  const [bundleQty, setBundleQty] = useState(1);
  const [lines, setLines] = useState<Line[]>(() => {
    if (initialLines?.length) {
      return initialLines.map((line) => {
        const bottle = bottles.find((b) => b.perfume_id === line.perfume_id);
        const size = Number(line.size_ml) || 10;
        const left = openBottleMl(bottle);
        const isPresent =
          Boolean(line.is_present) ||
          (Number(line.unit_sale_price_mmk) === 0 && isPresentSize(size));
        const fullBottle = isFullBottleLine(
          bottle,
          size,
          Boolean(line.with_cap),
          prices,
          isPresent,
        );
        const sellAll =
          !line.with_cap &&
          !fullBottle &&
          !isPresent &&
          left > 0 &&
          Math.abs(left - size) < 0.011;
        return {
          perfume_id: line.perfume_id,
          size_ml: size,
          quantity: Number(line.quantity) || 1,
          unit_sale_price_mmk: isPresent
            ? 0
            : Number(line.unit_sale_price_mmk) || 0,
          line_discount_mmk: isPresent
            ? 0
            : Number(line.line_discount_mmk) || 0,
          price_touched: true,
          sell_all: sellAll,
          left: sellAll ? { ...defaultLeft(leftMl), useSaved: false } : undefined,
          full_bottle: fullBottle,
          with_cap: Boolean(line.with_cap) && !isPresent,
          is_present: isPresent,
          from_bundle: null,
        };
      });
    }
    return [blankLine(bottles, prices, leftMl)];
  });
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestions = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    const list = q
      ? customerList.filter((c) => c.name.toLowerCase().includes(q))
      : customerList;
    return list.slice(0, 6);
  }, [customerQuery, customerList]);

  const gross = lines.reduce((sum, line) => sum + lineGross(line), 0);
  const lineDiscountTotal = lines.reduce(
    (sum, line) => sum + (Number(line.line_discount_mmk) || 0),
    0,
  );
  const subtotal = Math.max(
    0,
    Math.round((gross - lineDiscountTotal) * 100) / 100,
  );
  const total = Math.max(
    0,
    Math.round((subtotal - (Number(orderDiscount) || 0)) * 100) / 100,
  );
  const totalMl = lines.reduce(
    (sum, line) => sum + (Number(line.size_ml) || 0) * (Number(line.quantity) || 0),
    0,
  );

  const marginWarnings = useMemo(() => {
    let belowCost = 0;
    let thin = 0;
    for (const line of lines) {
      if (line.is_present) continue;
      const bottle = bottles.find((b) => b.perfume_id === line.perfume_id);
      if (!bottle) continue;
      const pack =
        !line.full_bottle && !line.sell_all
          ? packagingCostForSize(packaging, line.size_ml)
          : null;
      if (!line.full_bottle && !line.sell_all && pack == null) continue;
      const capExtra =
        line.with_cap && !line.full_bottle
          ? capExtraForSize(caps, line.size_ml)
          : 0;
      const fullQuote = line.full_bottle
        ? fullSizeQuoteFor(bottle, prices, line.size_ml)
        : null;
      if (line.sell_all) {
        const leftCost = leftQuoteFor(bottle, line.size_ml, leftMl, line.left ?? defaultLeft(leftMl)).cost;
        if (!(leftCost > 0)) continue;
        const leftHealth = leftMlHealth(lineNet(line), leftCost + capExtra);
        if (leftHealth === "below_cost") belowCost += 1;
        else if (leftHealth === "low") thin += 1;
        continue;
      }
      const cogs = line.full_bottle
        ? (fullQuote?.cogs ?? 0)
          : quoteCogs(bottle.cost_per_ml, line.size_ml, false, pack!) +
            capExtra;
      if (!(cogs > 0)) continue;
      const qty = Math.max(1, Number(line.quantity) || 1);
      const unitNet = Math.round((lineNet(line) / qty) * 100) / 100;
      const health = marginHealth(unitNet, cogs);
      if (health === "below_cost") belowCost += 1;
      else if (health === "thin") thin += 1;
    }
    return { belowCost, thin };
  }, [lines, bottles, packaging, caps, prices, leftMl]);

  function updateLine(index: number, patch: Partial<Line>) {
    setLines((prev) =>
      prev.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );
  }

  function applyBundle() {
    const bundle = bundles.find((b) => b.id === bundleId);
    if (!bundle) {
      setError("Select a bundle set.");
      return;
    }
    if (!bundle.items.length) {
      setError("That bundle has no perfumes yet.");
      return;
    }

    const missing: string[] = [];
    const short: string[] = [];
    for (const item of bundle.items) {
      const bottle = bottles.find((b) => b.perfume_id === item.perfume_id);
      if (!bottle) {
        missing.push(item.perfume_id);
        continue;
      }
      const need =
        Math.round(bundle.size_ml * item.quantity * bundleQty * 100) / 100;
      if (need > Math.round(bottle.ml_on_hand * 100) / 100) {
        short.push(
          `${bottle.label} (need ${need} ml, have ${bottle.ml_on_hand} ml)`,
        );
      }
    }
    if (missing.length) {
      setError(
        "Some scents in this bundle have no liquid on hand. Receive stock first, or edit the bundle.",
      );
      return;
    }
    if (short.length) {
      setError(`Not enough liquid: ${short.join("; ")}`);
      return;
    }

    const weights = bundle.items.map((item) => {
      const bottle = bottles.find((b) => b.perfume_id === item.perfume_id);
      return priceFor(bottle, bundle.size_ml, prices);
    });
    const unitPrices = allocateBundleUnitPrices(
      bundle.sale_price_mmk,
      weights,
    );
    const qty = Math.max(1, Math.trunc(bundleQty) || 1);
    const newLines: Line[] = bundle.items.map((item, index) => ({
      perfume_id: item.perfume_id,
      size_ml: bundle.size_ml,
      quantity: item.quantity * qty,
      unit_sale_price_mmk: unitPrices[index] ?? 0,
      line_discount_mmk: 0,
      price_touched: true,
      sell_all: false,
      full_bottle: false,
      with_cap: false,
      is_present: false,
      from_bundle: bundle.name,
    }));

    setError(null);
    setLines((prev) => {
      const onlyDefault =
        prev.length === 1 &&
        !prev[0]?.price_touched &&
        !prev[0]?.sell_all &&
        !prev[0]?.full_bottle &&
        !prev[0]?.is_present &&
        !prev[0]?.from_bundle &&
        (prev[0]?.quantity ?? 1) === 1;
      return onlyDefault ? newLines : [...prev, ...newLines];
    });
  }

  function changeScent(index: number, perfumeId: string) {
    const bottle = bottles.find((b) => b.perfume_id === perfumeId);
    const line = lines[index];
    const sellAll = Boolean(line?.sell_all);
    const present = Boolean(line?.is_present) && !sellAll;
    const wantedFullSize = Number(line?.size_ml) || 0;
    const fullQuote =
      Boolean(line?.full_bottle) && !sellAll && !present && bottle
        ? fullSizeQuoteFor(
            bottle,
            prices,
            sealedSizesFor(bottle, prices).includes(wantedFullSize)
              ? wantedFullSize
              : sealedSizesFor(bottle, prices)[0],
          )
        : null;
    const full = Boolean(fullQuote) && !sellAll && !present;
    const size = sellAll
      ? openBottleMl(bottle)
      : present
        ? (line?.size_ml ?? 1)
        : full && fullQuote
          ? fullQuote.sizeMl
          : (line?.size_ml ?? 10);
    const autoPrice = present
      ? 0
      : full && fullQuote
        ? fullQuote.price
        : sellAll
          ? allLeftPrice(
              bottle,
              size,
              prices,
              leftMl,
              line?.left ?? defaultLeft(leftMl),
              line?.with_cap ? capExtraForSize(caps, size) : 0,
            )
          : priceWithCap(bottle, size, prices, Boolean(line?.with_cap) && !full, caps);
    updateLine(index, {
      perfume_id: perfumeId,
      sell_all: sellAll,
      full_bottle: full,
      is_present: present,
      with_cap: Boolean(line?.with_cap) && !full && !present,
      size_ml: size,
      quantity: sellAll || full ? 1 : (line?.quantity ?? 1),
      unit_sale_price_mmk: present
        ? 0
        : line?.price_touched
          ? line.unit_sale_price_mmk
          : autoPrice,
      line_discount_mmk: present ? 0 : (line?.line_discount_mmk ?? 0),
      from_bundle: null,
    });
  }

  function changeSize(index: number, size: number) {
    const line = lines[index];
    const bottle = bottles.find((b) => b.perfume_id === line?.perfume_id);
    updateLine(index, {
      sell_all: false,
      full_bottle: false,
      is_present: false,
      size_ml: size,
      unit_sale_price_mmk: line?.price_touched
        ? line.unit_sale_price_mmk
        : priceWithCap(bottle, size, prices, Boolean(line?.with_cap), caps),
      from_bundle: null,
    });
  }

  function setPresent(index: number, size: number) {
    updateLine(index, {
      sell_all: false,
      full_bottle: false,
      with_cap: false,
      is_present: true,
      size_ml: size,
      quantity: 1,
      unit_sale_price_mmk: 0,
      line_discount_mmk: 0,
      price_touched: true,
      from_bundle: null,
    });
  }

  function addPresentLine() {
    const line = blankLine(bottles, prices, leftMl);
    setLines((prev) => [
      ...prev,
      {
        ...line,
        sell_all: false,
        is_present: true,
        size_ml: 1,
        quantity: 1,
        unit_sale_price_mmk: 0,
        line_discount_mmk: 0,
        price_touched: true,
      },
    ]);
  }

  function sellAllLeft(index: number) {
    const line = lines[index];
    const bottle = bottles.find((b) => b.perfume_id === line?.perfume_id);
    if (!bottle || bottle.ml_on_hand <= 0) return;
    const size = openBottleMl(bottle);
    const left = line?.sell_all && line.left ? line.left : defaultLeft(leftMl);
    updateLine(index, {
      sell_all: true,
      left,
      full_bottle: false,
      is_present: false,
      size_ml: size,
      quantity: 1,
      unit_sale_price_mmk: line?.price_touched
        ? line.unit_sale_price_mmk
        : allLeftPrice(
            bottle,
            size,
            prices,
            leftMl,
            left,
            line?.with_cap ? capExtraForSize(caps, size) : 0,
          ),
    });
  }

  function changeLeft(index: number, patch: Partial<LeftLine>) {
    const line = lines[index];
    if (!line?.sell_all) return;
    const before = { ...(line.left ?? defaultLeft(leftMl)), useSaved: false };
    const left = { ...before, ...patch };
    const bottle = bottles.find((b) => b.perfume_id === line.perfume_id);
    const cap = line.with_cap ? capExtraForSize(caps, line.size_ml) : 0;
    const next = allLeftPrice(bottle, line.size_ml, prices, leftMl, left, cap);
    const prev = allLeftPrice(bottle, line.size_ml, prices, leftMl, before, cap);
    updateLine(index, {
      left,
      unit_sale_price_mmk: line.price_touched
        ? Math.max(0, line.unit_sale_price_mmk + next - prev)
        : next,
    });
  }

  function sellFullBottle(index: number, sizeMl: number) {
    const line = lines[index];
    const bottle = bottles.find((b) => b.perfume_id === line?.perfume_id);
    if (!bottle) return;
    const quote = fullSizeQuoteFor(bottle, prices, sizeMl);
    if (!quote || quote.sizeMl <= 0 || bottle.ml_on_hand + 0.01 < quote.sizeMl)
      return;
    updateLine(index, {
      sell_all: false,
      full_bottle: true,
      is_present: false,
      with_cap: false,
      size_ml: quote.sizeMl,
      quantity: 1,
      unit_sale_price_mmk: line?.price_touched
        ? line.unit_sale_price_mmk
        : quote.price,
    });
  }

  function toggleCap(index: number) {
    const line = lines[index];
    if (!line || line.full_bottle || line.is_present) return;
    const extra = capExtraForSize(caps, line.size_ml);
    if (extra <= 0) return;
    const next = !line.with_cap;
    const bottle = bottles.find((b) => b.perfume_id === line.perfume_id);
    updateLine(index, {
      with_cap: next,
      unit_sale_price_mmk: line.price_touched
        ? Math.max(0, line.unit_sale_price_mmk + (next ? extra : -extra))
        : line.sell_all
          ? allLeftPrice(
              bottle,
              line.size_ml,
              prices,
              leftMl,
              line.left ?? defaultLeft(leftMl),
              next ? extra : 0,
            )
          : priceWithCap(bottle, line.size_ml, prices, next, caps),
    });
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    let resolvedCustomer = customerId || null;
    const typed = customerQuery.trim();
    if (typed && !resolvedCustomer) {
      const saved = await findOrCreateCustomerByName(typed);
      if (!saved.ok) {
        setError(saved.error);
        setSaving(false);
        return;
      }
      resolvedCustomer = saved.id ?? null;
      if (saved.id && saved.name) {
        setCustomerList((prev) =>
          prev.some((c) => c.id === saved.id)
            ? prev
            : [...prev, { id: saved.id!, name: saved.name! }],
        );
      }
    }

    for (const line of lines) {
      const bottle = bottles.find((b) => b.perfume_id === line.perfume_id);
      if (!bottle) {
        setError("Select a scent.");
        setSaving(false);
        return;
      }
      const need = Math.round(line.size_ml * line.quantity * 100) / 100;
      const onHand = Math.round(bottle.ml_on_hand * 100) / 100;
      if (need > onHand) {
        setError(
          `${bottle.label} has ${onHand} ml left, this line needs ${need} ml.`,
        );
        setSaving(false);
        return;
      }
      if ((Number(line.line_discount_mmk) || 0) > lineGross(line) + 0.001) {
        setError(`${bottle.label}: line discount cannot exceed the line price.`);
        setSaving(false);
        return;
      }
    }

    if ((Number(orderDiscount) || 0) > subtotal + 0.001) {
      setError("Order discount cannot exceed the subtotal.");
      setSaving(false);
      return;
    }

    const linePayload = lines.map((line) => ({
      perfume_id: line.perfume_id,
      size_ml: Math.round(line.size_ml * 100) / 100,
      quantity: line.quantity,
      unit_sale_price_mmk: line.is_present ? 0 : line.unit_sale_price_mmk,
      line_discount_mmk: line.is_present
        ? 0
        : Number(line.line_discount_mmk) || 0,
      with_cap: line.with_cap && !line.full_bottle && !line.is_present,
      cap_extra_mmk:
        line.with_cap && !line.full_bottle && !line.is_present
          ? capExtraForSize(caps, line.size_ml)
          : 0,
      is_present: Boolean(line.is_present),
    }));

    if (isEdit) {
      if (!saleId) {
        setError("Missing sale id.");
        setSaving(false);
        return;
      }
      const parsed = updateSaleOrderSchema.safeParse({
        sale_id: saleId,
        customer_id: resolvedCustomer,
        sale_date: saleDate,
        discount_mmk: Number(orderDiscount) || 0,
        notes: notes.trim() || null,
        lines: linePayload,
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Check the form");
        setSaving(false);
        return;
      }
      const result = await updateSale(parsed.data);
      if (!result.ok) {
        setError(result.error);
        setSaving(false);
        return;
      }
      router.push(`/sales/orders/${saleId}`);
      router.refresh();
      return;
    }

    const feeNow = payNow ? Math.max(0, Number(paymentFee) || 0) : 0;
    if (payNow && feeNow > total + 0.001) {
      setError("Transaction fee cannot exceed the sale total.");
      setSaving(false);
      return;
    }

    const parsed = createSaleOrderSchema.safeParse({
      customer_id: resolvedCustomer,
      sale_date: saleDate,
      discount_mmk: Number(orderDiscount) || 0,
      notes: notes.trim() || null,
      lines: linePayload,
      pay_now: payNow,
      payment_method: method,
      payment_fee_mmk: feeNow,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      setSaving(false);
      return;
    }

    const result = await createSale(parsed.data);
    if (!result.ok) {
      setError(result.error);
      setSaving(false);
      return;
    }
    router.push(`/sales/orders/${result.id}`);
    router.refresh();
  }

  if (!bottles.length) {
    return (
      <p className="border border-[var(--stroke)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
        No bottle liquid on hand. Receive a purchase first, then sell from that
        bottle. You do not need to decant ahead of time.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5 pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-28">
      <section className="border border-[var(--stroke)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <div className="relative space-y-1.5">
            <span className={labelClass}>Customer</span>
            <input
              className={fieldClass}
              placeholder="Type a name, or leave blank for walk-in"
              autoComplete="off"
              value={customerQuery}
              onChange={(e) => {
                setCustomerQuery(e.target.value);
                setCustomerId("");
                setOpenSuggest(true);
              }}
              onFocus={() => setOpenSuggest(true)}
              onBlur={() => {
                blurTimer.current = setTimeout(() => setOpenSuggest(false), 150);
              }}
            />
            {openSuggest && (suggestions.length > 0 || customerQuery.trim()) ? (
              <div className="absolute z-20 mt-1 w-full border border-[var(--stroke)] bg-[var(--surface)] shadow-[0_12px_28px_rgba(20,22,26,0.08)]">
                {suggestions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="block w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--canvas)]"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setCustomerId(c.id);
                      setCustomerQuery(c.name);
                      setOpenSuggest(false);
                    }}
                  >
                    {c.name}
                  </button>
                ))}
                {customerQuery.trim() &&
                !suggestions.some(
                  (c) =>
                    c.name.toLowerCase() === customerQuery.trim().toLowerCase(),
                ) ? (
                  <p className="border-t border-[var(--stroke)] px-3 py-2 text-xs text-[var(--muted)]">
                    New customer “{customerQuery.trim()}” is saved with the sale.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          <label className="block space-y-1.5">
            <span className={labelClass}>Date</span>
            <input
              type="date"
              className={fieldClass}
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
            />
          </label>
        </div>
      </section>

      {bundles.length > 0 ? (
        <section className="border border-[var(--stroke)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className={labelClass}>Bundle set</span>
              <select
                className={fieldClass}
                value={bundleId}
                onChange={(e) => setBundleId(e.target.value)}
              >
                {bundles.map((bundle) => (
                  <option key={bundle.id} value={bundle.id}>
                    {bundle.name} · {bundle.size_ml}ml × {bundle.items.length} ·{" "}
                    {formatMmk(bundle.sale_price_mmk)}
                  </option>
                ))}
              </select>
            </div>
            <label className="w-24 space-y-1.5">
              <span className={labelClass}>Sets</span>
              <input
                type="number"
                min="1"
                step="1"
                className={fieldClass}
                value={bundleQty}
                onChange={(e) =>
                  setBundleQty(
                    Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                  )
                }
              />
            </label>
            <button
              type="button"
              className={btnSecondaryClass}
              onClick={applyBundle}
            >
              Add set
            </button>
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
            Lines · {lines.length}
          </h2>
          <p className="text-xs tabular-nums text-[var(--muted)]">
            {formatMl(totalMl)} ml poured
          </p>
        </div>

        <div className="space-y-3">
          {lines.map((line, index) => {
            const bottle = bottles.find((b) => b.perfume_id === line.perfume_id);
            const need = line.size_ml * (line.quantity || 0);
            const fullOptions = fullBottleQuotesFor(bottle, prices);
            const activeFullQuote = line.full_bottle
              ? fullSizeQuoteFor(bottle, prices, line.size_ml)
              : null;
            const capExtra =
              line.with_cap && !line.full_bottle
                ? capExtraForSize(caps, line.size_ml)
                : 0;
            const pack =
              bottle && !line.full_bottle && !line.sell_all && !line.is_present
                ? packagingCostForSize(packaging, line.size_ml)
                : null;
            const left = line.left ?? defaultLeft(leftMl);
            const leftQuote = line.sell_all
              ? leftQuoteFor(bottle, line.size_ml, leftMl, left)
              : null;
            const cogs = bottle
              ? line.is_present
                ? quoteCogs(bottle.cost_per_ml, line.size_ml, true)
                : line.full_bottle
                  ? (activeFullQuote?.cogs ?? 0)
                  : line.sell_all
                    ? (leftQuote?.cost ?? 0) + capExtra
                    : pack == null
                      ? capExtra
                      : quoteCogs(
                          bottle.cost_per_ml,
                          line.size_ml,
                          false,
                          pack,
                        ) + capExtra
              : 0;
            const lineTotal = lineNet(line);
            const qty = Math.max(1, Number(line.quantity) || 1);
            const unitNet = line.is_present
              ? 0
              : Math.round((lineTotal / qty) * 100) / 100;
            const canJudgeMargin =
              !line.is_present &&
              cogs > 0 &&
              (line.full_bottle || line.sell_all || pack != null);
            const margin = canJudgeMargin
              ? marginRate(unitNet, cogs)
              : null;
            const health = canJudgeMargin && !line.sell_all
              ? marginHealth(unitNet, cogs)
              : "unknown";
            const floor =
              canJudgeMargin && cogs > 0 ? priceFloorFromCogs(cogs) : 0;
            const shortStock =
              Boolean(bottle) &&
              Math.round(need * 100) / 100 >
                Math.round((bottle?.ml_on_hand ?? 0) * 100) / 100;

            return (
              <article
                key={index}
                className="border border-[var(--stroke)] bg-[var(--surface)]"
              >
                <div className="flex flex-wrap items-center gap-2 border-b border-[var(--stroke)] px-4 py-3">
                  <span className="w-7 shrink-0 text-xs tabular-nums text-[var(--muted)]">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <select
                      className={`${fieldClass} border-0 bg-transparent px-0 py-1`}
                      value={line.perfume_id}
                      onChange={(e) => changeScent(index, e.target.value)}
                      aria-label={`Scent for line ${index + 1}`}
                    >
                      {bottles.map((b) => (
                        <option key={b.perfume_id} value={b.perfume_id}>
                          {b.label} · {b.ml_on_hand} ml
                        </option>
                      ))}
                    </select>
                    {line.from_bundle ? (
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
                        From {line.from_bundle}
                      </p>
                    ) : null}
                    {line.is_present ? (
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--accent)]">
                        Present · free pour
                      </p>
                    ) : line.full_bottle ? (
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--accent)]">
                        Sealed original / mini
                      </p>
                    ) : line.sell_all ? (
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--accent)]">
                        All left
                        {left.bottleCharge > 0 ? " · with original bottle" : ""}
                      </p>
                    ) : (
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
                        Decant pour
                      </p>
                    )}
                  </div>
                  <p className="text-right text-sm font-medium tabular-nums">
                    {line.is_present ? "Free" : formatMmk(lineTotal)}
                  </p>
                  {lines.length > 1 ? (
                    <button
                      type="button"
                      className="text-sm text-[var(--danger)]"
                      onClick={() =>
                        setLines((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      Remove
                    </button>
                  ) : null}
                </div>

                <div className="space-y-3 px-4 py-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">
                      Decant · your pour
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {SALE_SIZES.map((size) => {
                        const active =
                          !line.sell_all &&
                          !line.full_bottle &&
                          !line.is_present &&
                          line.size_ml === size;
                        const quote = priceFor(bottle, size, prices);
                        const tooBig = Boolean(
                          bottle && size > bottle.ml_on_hand,
                        );
                        return (
                          <button
                            key={size}
                            type="button"
                            disabled={tooBig}
                            className={active ? chipActive : chipIdle}
                            onClick={() => changeSize(index, size)}
                          >
                            <span className="font-medium">
                              Decant · {size}ml
                            </span>
                            <span
                              className={`text-[11px] tabular-nums ${
                                active
                                  ? "text-white/80"
                                  : "text-[var(--muted)]"
                              }`}
                            >
                              {tooBig
                                ? "Short"
                                : quote > 0
                                  ? formatMmk(quote)
                                  : "—"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">
                      Sealed · original / mini · present
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                    {PRESENT_SIZES.map((size) => {
                      const active =
                        line.is_present &&
                        Math.abs(line.size_ml - size) < 0.011;
                      const tooBig = Boolean(bottle && size > bottle.ml_on_hand);
                      return (
                        <button
                          key={`present-${size}`}
                          type="button"
                          disabled={tooBig}
                          className={active ? chipActive : chipIdle}
                          onClick={() => setPresent(index, size)}
                        >
                          <span className="font-medium">
                            Present · {formatMl(size)}ml
                          </span>
                          <span
                            className={`text-[11px] tabular-nums ${
                              active ? "text-white/80" : "text-[var(--muted)]"
                            }`}
                          >
                            {tooBig ? "Short" : "Free"}
                          </span>
                        </button>
                      );
                    })}
                    {!line.full_bottle &&
                    !line.is_present &&
                    capExtraForSize(caps, line.size_ml) > 0 ? (
                      <button
                        type="button"
                        className={line.with_cap ? chipActive : chipIdle}
                        onClick={() => toggleCap(index)}
                      >
                        <span className="font-medium">Cap</span>
                        <span
                          className={`text-[11px] tabular-nums ${
                            line.with_cap ? "text-white/80" : "text-[var(--muted)]"
                          }`}
                        >
                          +{formatMmk(capExtraForSize(caps, line.size_ml))}
                        </span>
                      </button>
                    ) : null}
                    {!line.is_present && bottle && bottle.ml_on_hand > 0 ? (
                      <button
                        type="button"
                        className={line.sell_all ? chipActive : chipIdle}
                        onClick={() => sellAllLeft(index)}
                      >
                        <span className="font-medium">
                          All left · {formatMl(openBottleMl(bottle))}ml
                        </span>
                        <span
                          className={`text-[11px] tabular-nums ${
                            line.sell_all ? "text-white/80" : "text-[var(--muted)]"
                          }`}
                        >
                          {formatMmk(
                            allLeftPrice(
                              bottle,
                              openBottleMl(bottle),
                              prices,
                              leftMl,
                              defaultLeft(leftMl),
                            ),
                          ) || "Set price"}
                        </span>
                      </button>
                    ) : null}
                    {(!line.is_present
                      ? fullOptions.filter(({ size, canSell }) => {
                          if (canSell) return true;
                          return (
                            line.full_bottle &&
                            Math.abs(line.size_ml - size) < 0.011
                          );
                        })
                      : []
                    ).map(({ size, quote, canSell }) => {
                      const selected =
                        line.full_bottle &&
                        Math.abs(line.size_ml - size) < 0.011;
                      return (
                        <button
                          key={`full-${size}`}
                          type="button"
                          disabled={!canSell}
                          className={selected ? chipActive : chipIdle}
                          onClick={() => sellFullBottle(index, size)}
                        >
                          <span className="font-medium">
                            Sealed · {formatMl(size)}ml
                          </span>
                          <span
                            className={`text-[11px] tabular-nums ${
                              selected
                                ? "text-white/80"
                                : "text-[var(--muted)]"
                            }`}
                          >
                            {canSell ? formatMmk(quote.price) : "Opened"}
                          </span>
                        </button>
                      );
                    })}
                    </div>
                  </div>

                  {leftQuote && !line.is_present ? (
                    <div className="space-y-3 border border-dashed border-[var(--accent)] bg-[var(--canvas)] p-3">
                      <p className={labelClass}>All left cost</p>
                      {bottle && splitBottleStock(bottle.ml_on_hand, bottle.bottle_size_ml).fullBottles > 0 ? (
                        <p className="text-xs text-[var(--muted)]">
                          Uses the opened bottle only.{" "}
                          {splitBottleStock(bottle.ml_on_hand, bottle.bottle_size_ml).fullBottles} ×{" "}
                          {formatMl(bottle.bottle_size_ml)}ml full stays in stock.
                        </p>
                      ) : null}
                      <ul className="space-y-1 text-sm tabular-nums">
                        <li className="flex justify-between gap-3">
                          <span>Liquid {formatMl(line.size_ml)}ml</span>
                          <span>{leftQuote.liquid > 0 ? formatMmk(leftQuote.liquid) : "No cost/ml"}</span>
                        </li>
                        {leftMlItems(leftMl.choices, leftMl.pricing.items).map((item) => {
                          const on = Boolean(left.items[item.id]);
                          return (
                            <li key={item.id}>
                              <label className="flex items-center justify-between gap-3">
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    className="h-4 w-4"
                                    checked={on}
                                    onChange={(e) => {
                                      const items = { ...left.items };
                                      if (e.target.checked) items[item.id] = item.quantity;
                                      else delete items[item.id];
                                      changeLeft(index, { items });
                                    }}
                                  />
                                  {item.name}
                                  <span className="text-xs text-[var(--muted)]">
                                    {item.quantity}
                                    {isLabourItem(item.name) ? " hr" : "×"}
                                  </span>
                                </span>
                                <span className={on ? undefined : "text-[var(--muted)] line-through"}>
                                  {formatMmk(item.total)}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                        {capExtra > 0 ? (
                          <li className="flex justify-between gap-3">
                            <span>Cap</span>
                            <span>{formatMmk(capExtra)}</span>
                          </li>
                        ) : null}
                      </ul>
                      <div className="grid grid-cols-2 items-end gap-3">
                        <label className="block space-y-1.5">
                          <span className={labelClass}>Original bottle charge</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            className={fieldClass}
                            value={left.bottleCharge || ""}
                            placeholder="0"
                            onChange={(e) =>
                              changeLeft(index, {
                                bottleCharge: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                        <label className="block space-y-1.5">
                          <span className={labelClass}>Target margin</span>
                          <LeftMlMarginSelect
                            value={left.marginPercent}
                            onChange={(marginPercent) => changeLeft(index, { marginPercent })}
                          />
                        </label>
                      </div>
                      {leftQuote.cost > 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--stroke)] pt-2 text-sm tabular-nums">
                          <p>
                            Total cost {formatMmk(cogs)}
                            <span className="ml-2 text-xs text-[var(--muted)]">
                              20–25%: {formatMmk(priceAtMargin(cogs, 20))} –{" "}
                              {formatMmk(priceAtMargin(cogs, 25))}
                            </span>
                          </p>
                          <button
                            type="button"
                            className="text-xs text-[var(--accent)] underline"
                            onClick={() =>
                              updateLine(index, {
                                left: { ...left, useSaved: false },
                                unit_sale_price_mmk: priceAtMargin(cogs, left.marginPercent),
                                price_touched: false,
                              })
                            }
                          >
                            Use {left.marginPercent}% price {formatMmk(priceAtMargin(cogs, left.marginPercent))}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:items-end">
                    <label className="block space-y-1.5">
                      <span className={labelClass}>Qty</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        className={fieldClass}
                        disabled={line.sell_all || line.full_bottle}
                        value={line.quantity}
                        onChange={(e) =>
                          updateLine(index, {
                            quantity: Math.max(
                              1,
                              Math.trunc(Number(e.target.value) || 1),
                            ),
                          })
                        }
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className={labelClass}>Unit price</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={fieldClass}
                        disabled={line.is_present}
                        value={line.is_present ? 0 : line.unit_sale_price_mmk || ""}
                        placeholder="Sell price"
                        onChange={(e) =>
                          updateLine(index, {
                            unit_sale_price_mmk: Number(e.target.value) || 0,
                            price_touched: true,
                          })
                        }
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className={labelClass}>Item discount</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={fieldClass}
                        disabled={line.is_present}
                        value={line.is_present ? "" : line.line_discount_mmk || ""}
                        placeholder="0"
                        onChange={(e) =>
                          updateLine(index, {
                            line_discount_mmk: Math.max(
                              0,
                              Number(e.target.value) || 0,
                            ),
                          })
                        }
                      />
                    </label>
                    <p
                      className={`col-span-2 text-xs tabular-nums sm:col-span-1 sm:pb-2.5 ${
                        health === "below_cost" || health === "thin"
                          ? "text-[var(--danger)]"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      {line.sell_all && cogs > 0 ? (
                        <span className="mb-1 block">
                          <LeftMlMargin price={unitNet} cost={cogs} />
                        </span>
                      ) : null}
                      {line.is_present
                        ? `Present · cost ${cogs > 0 ? formatMmk(cogs) : "—"}`
                        : !line.full_bottle && !line.sell_all && pack == null
                          ? "No bottle cost"
                          : line.sell_all
                            ? `Cost ${cogs > 0 ? formatMmk(cogs) : "—"}`
                            : `Margin ${formatMargin(margin)}${
                              cogs > 0 ? ` · cost ${formatMmk(cogs)}` : ""
                            }`}
                      {!line.is_present && line.line_discount_mmk > 0
                        ? ` · −${formatMmk(line.line_discount_mmk)}`
                        : ""}
                    </p>
                  </div>

                  {health === "below_cost" || health === "thin" ? (
                    <p className="text-xs text-[var(--danger)]">
                      {health === "below_cost"
                        ? `Below cost — selling under ${formatMmk(cogs)} COGS.`
                        : `Thin margin — under ${formatMmk(floor)} floor (cost + 25%).`}
                    </p>
                  ) : null}

                  <p
                    className={`text-xs ${
                      shortStock ? "text-[var(--danger)]" : "text-[var(--muted)]"
                    }`}
                  >
                    Uses {formatMl(need)} ml
                    {bottle ? ` of ${formatMl(bottle.ml_on_hand)} ml on hand` : ""}
                    {line.is_present
                      ? " · present (free pour)"
                      : line.sell_all
                        ? left.bottleCharge > 0
                          ? " · all left with original bottle"
                          : " · all left"
                        : line.full_bottle
                          ? " · sealed original / mini"
                          : line.with_cap
                            ? " · decant with cap"
                            : " · decant pour"}
                    .
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnSecondaryClass}
            onClick={() =>
              setLines((prev) => [...prev, blankLine(bottles, prices, leftMl)])
            }
          >
            Add scent
          </button>
          <button
            type="button"
            className={btnSecondaryClass}
            onClick={addPresentLine}
          >
            Add present
          </button>
        </div>
      </section>

      {error ? (
        <p className="text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}

      <section className="border border-[var(--stroke)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className={labelClass}>Order discount</span>
            <input
              type="number"
              min="0"
              step="1"
              className={fieldClass}
              value={orderDiscount || ""}
              placeholder="0"
              onChange={(e) =>
                setOrderDiscount(Math.max(0, Number(e.target.value) || 0))
              }
            />
          </label>
          <label className="block space-y-1.5">
            <span className={labelClass}>Notes</span>
            <input
              className={fieldClass}
              value={notes}
              placeholder="Optional"
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        </div>
        <div className="mt-3 space-y-1 text-sm">
          <p className="flex justify-between gap-4 tabular-nums text-[var(--muted)]">
            <span>Lines</span>
            <span>{formatMmk(gross)}</span>
          </p>
          {lineDiscountTotal > 0 ? (
            <p className="flex justify-between gap-4 tabular-nums text-[var(--muted)]">
              <span>Item discounts</span>
              <span>−{formatMmk(lineDiscountTotal)}</span>
            </p>
          ) : null}
          <p className="flex justify-between gap-4 tabular-nums text-[var(--muted)]">
            <span>Subtotal</span>
            <span>{formatMmk(subtotal)}</span>
          </p>
          {orderDiscount > 0 ? (
            <p className="flex justify-between gap-4 tabular-nums text-[var(--muted)]">
              <span>Order discount</span>
              <span>−{formatMmk(orderDiscount)}</span>
            </p>
          ) : null}
        </div>
      </section>

      {marginWarnings.belowCost > 0 || marginWarnings.thin > 0 ? (
        <p className="border border-[var(--danger)]/40 bg-[var(--surface)] px-4 py-3 text-sm text-[var(--danger)]">
          {marginWarnings.belowCost > 0
            ? `${marginWarnings.belowCost} line${
                marginWarnings.belowCost === 1 ? "" : "s"
              } below cost`
            : null}
          {marginWarnings.belowCost > 0 && marginWarnings.thin > 0
            ? " · "
            : null}
          {marginWarnings.thin > 0
            ? `${marginWarnings.thin} line${
                marginWarnings.thin === 1 ? "" : "s"
              } under the margin floor`
            : null}
          . You can still confirm — raise price or check the price list.
        </p>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--stroke)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">
                Total
              </p>
              <p className="font-[family-name:var(--font-display)] text-2xl tabular-nums leading-none">
                {formatMmk(total)}
              </p>
            </div>
            {!isEdit ? (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={payNow}
                    onChange={(e) => setPayNow(e.target.checked)}
                  />
                  Paid now
                </label>
                {payNow ? (
                  <>
                    <select
                      className={`${fieldClass} w-auto min-w-[9rem] py-2`}
                      value={method}
                      onChange={(e) =>
                        setMethod(e.target.value as typeof method)
                      }
                      aria-label="Payment method"
                    >
                      {Object.entries(PAYMENT_METHOD_LABELS).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                    <label className="flex items-center gap-2 text-sm">
                      <span className="text-[var(--muted)]">Fee</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        className={`${fieldClass} w-24 py-2`}
                        value={paymentFee || ""}
                        placeholder="0"
                        aria-label="Transaction fee"
                        onChange={(e) =>
                          setPaymentFee(Math.max(0, Number(e.target.value) || 0))
                        }
                      />
                    </label>
                    {paymentFee > 0 ? (
                      <p className="text-xs tabular-nums text-[var(--muted)]">
                        Actual {formatMmk(Math.max(0, total - paymentFee))}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-xs text-[var(--muted)]">Unpaid / COD</p>
                )}
              </>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                Payments stay as recorded. Balance updates after save.
              </p>
            )}
          </div>
          <button
            type="submit"
            className={`${btnPrimaryClass} w-full sm:w-auto`}
            disabled={saving}
          >
            {saving
              ? "Saving…"
              : isEdit
                ? "Save changes"
                : "Confirm order"}
          </button>
        </div>
      </div>
    </form>
  );
}
