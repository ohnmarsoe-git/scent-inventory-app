"use client";

import { useMemo, useState, useTransition } from "react";

import { LeftMlMargin, LeftMlSettings } from "@/components/sales/left-ml-pricing";
import { saveLeftMlPricing, savePriceListCosts, upsertPriceList } from "@/lib/actions/pricing";
import {
  EMPTY_LEFT_ML_SETUP,
  LEFT_ML_MIGRATION_HINT,
  leftMlItems,
  leftMlOverrideFor,
  leftMlQuote,
  roundMl,
  splitBottleStock,
  type LeftMlOverride,
  type LeftMlPricing,
  type LeftMlSetup,
} from "@/lib/domain/left-ml-pricing";
import {
  BOTTLE_COST_SIZES,
  PRICE_LIST_SIZES,
  brandFromPerfumeLabel,
  bumpPrice,
  capExtraForSize,
  formatMargin,
  marginHealth,
  marginRate,
  packagingCostForSize,
  packagingFromChoices,
  priceFloorFromCogs,
  quoteCogs,
  resolveSellPrice,
  toolsApplyToSize,
  type BottleCostSize,
  type CapChoice,
  type CapExtras,
  type MarginHealth,
  type PackagingCosts,
  type PriceListSize,
  type PriceSource,
  type ToolChoice,
} from "@/lib/domain/pricing";
import { btnPrimaryClass, btnSecondaryClass, cn, fieldClass, formatMmk } from "@/lib/ui";

export type PriceListPerfume = {
  id: string;
  label: string;
  costPerMl: number;
  /** Liquid ml on hand. 0 = sold out / not in stock. */
  quantityMl: number;
  bottleSizeMl?: number;
  sellChannel?: "DECANT" | "SEALED" | "BOTH";
};

type PriceListEditorProps = {
  perfumes: PriceListPerfume[];
  /** Map key: `${perfumeId}:${sizeMl}` → saved override */
  initialPrices: Record<string, number>;
  tools: ToolChoice[];
  initialToolIds: string[];
  initialToolSizes: BottleCostSize[];
  initialBottles: Partial<Record<BottleCostSize, number>>;
  stockBottles: Partial<Record<BottleCostSize, number>>;
  caps: CapExtras;
  capItems: CapChoice[];
  leftMl?: LeftMlSetup;
};

type ViewMode = "check" | "edit";
type SizeFilter = "all" | "left" | PriceListSize;

function cellKey(perfumeId: string, sizeMl: number) {
  return `${perfumeId}:${sizeMl}`;
}

function bottleFields(
  bottles: Partial<Record<BottleCostSize, number>>,
): Record<BottleCostSize, string> {
  const next = {} as Record<BottleCostSize, string>;
  for (const size of BOTTLE_COST_SIZES) {
    const value = bottles[size];
    next[size] = value && value > 0 ? String(Math.round(value)) : "";
  }
  return next;
}

function cellMarginInfo(
  perfume: PriceListPerfume,
  sizeMl: number,
  raw: string,
  packaging: PackagingCosts,
): {
  label: string;
  health: MarginHealth;
  floor: number;
} {
  const price = Number(raw);
  if (!Number.isFinite(price) || price <= 0) {
    return { label: "", health: "unknown", floor: 0 };
  }
  if (!(perfume.costPerMl > 0)) {
    return { label: "No cost/ml", health: "unknown", floor: 0 };
  }
  const packagingCost = packagingCostForSize(packaging, sizeMl);
  if (packagingCost == null) {
    return { label: "No bottle cost", health: "unknown", floor: 0 };
  }
  const cogs = quoteCogs(perfume.costPerMl, sizeMl, false, packagingCost);
  const floor = priceFloorFromCogs(cogs);
  return {
    label: formatMargin(marginRate(price, cogs)),
    health: marginHealth(price, cogs),
    floor,
  };
}

function stockSplit(perfume: PriceListPerfume) {
  return splitBottleStock(perfume.quantityMl, perfume.bottleSizeMl);
}

function stockLabel(perfume: PriceListPerfume) {
  const split = stockSplit(perfume);
  const total = `${formatMl(perfume.quantityMl)} ml`;
  if (!split.fullBottles) return total;
  return `${total} (${split.leftMl} ml + ${split.fullBottles} × ${split.bottleMl} ml bottle${split.fullBottles === 1 ? "" : "s"})`;
}

function formatMl(ml: number) {
  return Math.round(ml * 100) / 100;
}

function marginTone(health: MarginHealth) {
  if (health === "below_cost" || health === "thin") return "text-error";
  if (health === "ok") return "text-success";
  return "text-muted";
}

function sourceLabel(source: PriceSource) {
  if (source === "market") return "Market";
  if (source === "cost") return "From cost";
  if (source === "saved") return "Saved";
  return "";
}

export function PriceListEditor({
  perfumes,
  initialPrices,
  tools,
  initialToolIds,
  initialToolSizes,
  initialBottles,
  stockBottles,
  caps,
  capItems,
  leftMl = EMPTY_LEFT_ML_SETUP,
}: PriceListEditorProps) {
  const baseline = useMemo(() => {
    const next: Record<string, number> = {};
    for (const perfume of perfumes) {
      for (const size of PRICE_LIST_SIZES) {
        const key = cellKey(perfume.id, size);
        const resolved = resolveSellPrice({
          label: perfume.label,
          sizeMl: size,
          costPerMl: perfume.costPerMl,
          saved: initialPrices[key],
        });
        if (resolved.price > 0) next[key] = resolved.price;
      }
    }
    return next;
  }, [perfumes, initialPrices]);

  const [prices, setPrices] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(baseline)) {
      next[key] = String(value);
    }
    return next;
  });
  const [query, setQuery] = useState("");
  const [showSoldOut, setShowSoldOut] = useState(false);
  const [mode, setMode] = useState<ViewMode>("check");
  const [sizeFilter, setSizeFilter] = useState<SizeFilter>("all");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [toolIds, setToolIds] = useState<string[]>(initialToolIds);
  const [toolSizes, setToolSizes] = useState<BottleCostSize[]>(initialToolSizes);
  const [bottleText, setBottleText] = useState<Record<BottleCostSize, string>>(
    () => bottleFields(initialBottles),
  );
  const [costMessage, setCostMessage] = useState<string | null>(null);
  const [costError, setCostError] = useState<string | null>(null);
  const [costPending, startCostSave] = useTransition();
  const [bumpPercent, setBumpPercent] = useState("10");
  const [bumpBrand, setBumpBrand] = useState("all");
  const [bumpMessage, setBumpMessage] = useState<string | null>(null);
  const [leftPricing, setLeftPricing] = useState<LeftMlPricing>(leftMl.pricing);
  const [leftDrafts, setLeftDrafts] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const perfume of perfumes) {
      const saved = leftMlOverrideFor(leftMl.pricing, perfume.id, stockSplit(perfume).leftMl);
      if (saved) next[perfume.id] = String(saved);
    }
    return next;
  });

  const packaging = useMemo(() => {
    const bottleBySize: Partial<Record<BottleCostSize, number>> = {};
    for (const size of BOTTLE_COST_SIZES) {
      const num = Number(bottleText[size]);
      if (Number.isFinite(num) && num > 0) bottleBySize[size] = num;
    }
    return packagingFromChoices({
      bottleBySize,
      tools,
      selectedToolIds: toolIds,
      toolSizes,
    });
  }, [bottleText, tools, toolIds, toolSizes]);

  const visibleSizes = useMemo(
    () =>
      sizeFilter === "all"
        ? [...PRICE_LIST_SIZES]
        : PRICE_LIST_SIZES.filter((s) => s === sizeFilter),
    [sizeFilter],
  );

  const showLeft = sizeFilter === "all" || sizeFilter === "left";
  const singleColumn = sizeFilter !== "all";

  const soldOutCount = useMemo(
    () => perfumes.filter((p) => !(p.quantityMl > 0)).length,
    [perfumes],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return perfumes.filter((p) => {
      // Explicit Decant pour always lists (even 0 ml / never poured).
      // Both still hides empty bottles unless Sold out is ticked.
      if (
        !showSoldOut &&
        !(p.quantityMl > 0) &&
        p.sellChannel !== "DECANT"
      ) {
        return false;
      }
      if (sizeFilter === "left" && !(p.quantityMl > 0)) return false;
      if (!q) return true;
      return p.label.toLowerCase().includes(q);
    });
  }, [perfumes, query, showSoldOut, sizeFilter]);

  function leftQuoteFor(perfume: PriceListPerfume) {
    const quote = leftMlQuote({
      costPerMl: perfume.costPerMl,
      ml: stockSplit(perfume).leftMl,
      choices: leftMl.choices,
      items: leftPricing.items,
      bottleCharge: leftPricing.bottleCharge,
      marginPercent: leftPricing.marginPercent,
    });
    const draft = Number(leftDrafts[perfume.id] ?? 0);
    const custom = Number.isFinite(draft) && draft > 0;
    return { ...quote, custom, price: custom ? Math.round(draft) : quote.suggested };
  }

  function renderLeftEditor(perfume: PriceListPerfume, inputClass: string) {
    if (!(perfume.quantityMl > 0)) return <span className="text-muted">None</span>;
    const quote = leftQuoteFor(perfume);
    return (
      <>
        <input
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          aria-label={`Left ml price for ${perfume.label}`}
          className={inputClass}
          value={leftDrafts[perfume.id] ?? (quote.suggested || "")}
          placeholder="—"
          onChange={(e) =>
            setLeftDrafts((prev) => ({ ...prev, [perfume.id]: e.target.value }))
          }
        />
        <div className="mt-1 font-medium">
          <LeftMlMargin price={quote.price} cost={quote.cost} />
        </div>
        {quote.cost > 0 ? (
          <p className="text-xs tabular-nums text-muted">
            Cost {formatMmk(quote.cost)}
            <br />
            20 to 25%: {formatMmk(quote.low)} to {formatMmk(quote.high)}
          </p>
        ) : (
          <p className="text-xs text-muted">No cost/ml</p>
        )}
        {quote.custom && quote.suggested > 0 ? (
          <button
            type="button"
            className="text-xs text-accent underline"
            onClick={() =>
              setLeftDrafts((prev) => {
                const next = { ...prev };
                delete next[perfume.id];
                return next;
              })
            }
          >
            Use {formatMmk(quote.suggested)}
          </button>
        ) : null}
      </>
    );
  }

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const perfume of perfumes) {
      const brand = brandFromPerfumeLabel(perfume.label);
      if (brand) set.add(brand);
    }
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }, [perfumes]);

  function setCell(perfumeId: string, sizeMl: number, value: string) {
    const key = cellKey(perfumeId, sizeMl);
    setPrices((prev) => ({ ...prev, [key]: value }));
  }

  function applyBump() {
    setBumpMessage(null);
    setError(null);
    const percent = Number(bumpPercent);
    if (!Number.isFinite(percent) || percent === 0) {
      setError("Enter a bump % (e.g. 10 for +10%).");
      return;
    }
    const targets = filtered.filter((perfume) => {
      if (bumpBrand === "all") return true;
      return brandFromPerfumeLabel(perfume.label) === bumpBrand;
    });
    if (!targets.length) {
      setError("No scents match this bump filter.");
      return;
    }

    const next = { ...prices };
    let changed = 0;
    for (const perfume of targets) {
      for (const size of visibleSizes) {
        const key = cellKey(perfume.id, size);
        const current = Number(next[key] ?? baseline[key] ?? 0);
        if (!(current > 0)) continue;
        const bumped = bumpPrice(current, percent);
        if (bumped > 0 && bumped !== Math.round(current)) {
          next[key] = String(bumped);
          changed += 1;
        }
      }
    }
    setPrices(next);
    setBumpMessage(
      changed > 0
        ? `Bumped ${changed} price${changed === 1 ? "" : "s"} by ${percent}%. Save to keep.`
        : "Nothing to bump for this filter.",
    );
  }

  function cellSource(perfume: PriceListPerfume, sizeMl: number, raw: string) {
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return "";
    const key = cellKey(perfume.id, sizeMl);
    const saved = initialPrices[key];
    if (saved && Math.round(saved) === Math.round(num)) return "Saved";
    const auto = resolveSellPrice({
      label: perfume.label,
      sizeMl,
      costPerMl: perfume.costPerMl,
    });
    if (auto.price === Math.round(num)) return sourceLabel(auto.source);
    return "Custom";
  }

  function onSave() {
    setMessage(null);
    setError(null);
    const cells: Array<{
      perfume_id: string;
      size_ml: number;
      sell_price_mmk: number;
    }> = [];

    for (const perfume of perfumes) {
      for (const size of PRICE_LIST_SIZES) {
        const key = cellKey(perfume.id, size);
        const raw = (prices[key] ?? "").trim();
        const base = baseline[key] ?? 0;
        if (raw === "" && !initialPrices[key]) continue;
        const num = raw === "" ? 0 : Number(raw);
        if (!Number.isFinite(num) || num < 0) {
          setError(`Invalid price for ${perfume.label} ${size}ml`);
          return;
        }
        if (Math.round(num) === base) continue;
        cells.push({
          perfume_id: perfume.id,
          size_ml: size,
          sell_price_mmk: num,
        });
      }
    }

    const overrides: Record<string, LeftMlOverride> = {};
    const savedOverrides: Record<string, LeftMlOverride> = {};
    for (const perfume of perfumes) {
      const saved = leftMlOverrideFor(leftMl.pricing, perfume.id, stockSplit(perfume).leftMl);
      if (saved) savedOverrides[perfume.id] = { ml: roundMl(stockSplit(perfume).leftMl), price: saved };
      const raw = (leftDrafts[perfume.id] ?? "").trim();
      if (!(perfume.quantityMl > 0) || raw === "") continue;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0) {
        setError(`Invalid left ml price for ${perfume.label}`);
        return;
      }
      if (num > 0) {
        overrides[perfume.id] = { ml: roundMl(stockSplit(perfume).leftMl), price: Math.round(num) };
      }
    }
    const items: Record<string, number> = {};
    for (const item of leftMlItems(leftMl.choices, leftPricing.items)) {
      items[item.id] = item.quantity;
    }
    const nextLeft: LeftMlPricing = { ...leftPricing, items, overrides };
    const fingerprint = (value: LeftMlPricing) =>
      JSON.stringify([
        Object.entries(value.items).sort(),
        value.bottleCharge,
        value.marginPercent,
        Object.entries(value.overrides)
          .map(([id, entry]) => [id, entry.ml, entry.price])
          .sort(),
      ]);
    const leftChanged =
      fingerprint(nextLeft) !==
      fingerprint({ ...leftMl.pricing, overrides: savedOverrides });

    if (!cells.length && !leftChanged) {
      setMessage("No changes to save.");
      return;
    }

    startTransition(async () => {
      let saved = "";
      if (cells.length) {
        const result = await upsertPriceList({ cells });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        saved = `Saved ${result.updated ?? cells.length} price(s).`;
      }
      if (leftChanged) {
        const result = await saveLeftMlPricing(nextLeft);
        if (!result.ok) {
          if (saved) setMessage(saved);
          setError(result.error);
          return;
        }
        saved = saved ? `${saved} Saved left ml pricing.` : "Saved left ml pricing.";
      }
      setMessage(saved);
    });
  }

  function toggleTool(id: string) {
    setCostMessage(null);
    setToolIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleToolSize(size: BottleCostSize) {
    setCostMessage(null);
    setToolSizes((prev) =>
      prev.includes(size)
        ? prev.filter((item) => item !== size)
        : [...prev, size].sort((a, b) => a - b),
    );
  }

  function onSaveCosts() {
    setCostMessage(null);
    setCostError(null);
    const bottles = {} as Record<BottleCostSize, number>;
    for (const size of BOTTLE_COST_SIZES) {
      const num = Number(bottleText[size]);
      if (bottleText[size].trim() !== "" && (!Number.isFinite(num) || num < 0)) {
        setCostError(`Invalid bottle price for ${size}ml`);
        return;
      }
      bottles[size] = Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
    }

    startCostSave(async () => {
      const result = await savePriceListCosts({
        tool_ids: toolIds,
        tool_sizes: toolSizes,
        bottles,
      });
      if (!result.ok) {
        setCostError(result.error);
        return;
      }
      setCostMessage("Saved tools and bottle prices.");
    });
  }

  return (
    <div className="space-y-4">
      <div className="z-[var(--z-sticky)] -mx-[var(--gutter)] space-y-3 border-b border-rule bg-paper px-[var(--gutter)] py-3 md:sticky md:top-[var(--header-h)] lg:mx-0 lg:px-0">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="search"
              className={`${fieldClass} sm:max-w-sm`}
              placeholder="Search scent…"
              aria-label="Search scent"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink-2">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={showSoldOut}
                onChange={(e) => setShowSoldOut(e.target.checked)}
              />
              Sold out
              {soldOutCount > 0 ? (
                <span className="text-muted">({soldOutCount})</span>
              ) : null}
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-card bg-paper-2 p-1">
              <button
                type="button"
                className={cn(
                  "chip",
                  mode === "check"
                    ? "chip-on"
                    : "border-transparent bg-transparent",
                )}
                onClick={() => setMode("check")}
              >
                Check
              </button>
              <button
                type="button"
                className={cn(
                  "chip",
                  mode === "edit"
                    ? "chip-on"
                    : "border-transparent bg-transparent",
                )}
                onClick={() => setMode("edit")}
              >
                Edit
              </button>
            </div>
            {mode === "edit" ? (
              <button
                type="button"
                className={btnPrimaryClass}
                disabled={pending}
                onClick={onSave}
              >
                {pending ? "Saving…" : "Save prices"}
              </button>
            ) : null}
          </div>
        </div>

        {mode === "edit" ? (
          <div className="flex flex-col gap-2 rounded-card bg-paper-2 p-3 sm:flex-row sm:flex-wrap sm:items-end">
            <label className="block min-w-[7rem] space-y-1">
              <span className="stat-label">
                Bump %
              </span>
              <input
                type="number"
                step="1"
                className={fieldClass}
                value={bumpPercent}
                onChange={(e) => setBumpPercent(e.target.value)}
                aria-label="Price bump percent"
              />
            </label>
            <label className="block min-w-[10rem] flex-1 space-y-1">
              <span className="stat-label">
                Brand
              </span>
              <select
                className={fieldClass}
                value={bumpBrand}
                onChange={(e) => setBumpBrand(e.target.value)}
                aria-label="Brand to bump"
              >
                <option value="all">All visible brands</option>
                {brands.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={btnSecondaryClass}
              onClick={applyBump}
            >
              Apply bump
            </button>
            <p className="w-full text-xs text-muted sm:w-auto sm:flex-1">
              Uses current filter + size chips. Then Save prices.
            </p>
          </div>
        ) : null}
        {bumpMessage ? (
          <p className="text-sm text-success">{bumpMessage}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <span className="stat-label">
            Size
          </span>
          <button
            type="button"
            className={sizeFilter === "all" ? "chip chip-on" : "chip"}
            onClick={() => setSizeFilter("all")}
          >
            All
          </button>
          {PRICE_LIST_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className={
                sizeFilter === size ? "chip chip-on" : "chip"
              }
              onClick={() => setSizeFilter(size)}
            >
              {size}ml
            </button>
          ))}
          <button
            type="button"
            className={sizeFilter === "left" ? "chip chip-on" : "chip"}
            onClick={() => setSizeFilter("left")}
          >
            Left ml
          </button>
          <span className="ml-auto text-sm text-muted">
            {filtered.length} scent{filtered.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-2 lg:[&>*:only-child]:col-span-2 lg:[&>details[open]]:col-span-2">
      <details
        className="disclosure"
        open={mode === "edit"}
      >
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-ink">
          Bottle + tools cost
          <span className="ml-2 font-normal text-muted">
            {mode === "edit" ? "(edit for margin %)" : "(per ml total)"}
          </span>
        </summary>
        <div className="space-y-4 border-t border-rule p-4">
          <div className="space-y-2">
            <p className="stat-label">
              Total packaging cost (bottle + tools)
            </p>
            <p className="text-xs text-muted">
              Used for margin on the price list. Cap is separate and optional on
              a sale. It does not change these list prices.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {BOTTLE_COST_SIZES.map((size) => {
                const bottle = packaging.bottleBySize[size];
                const toolPart = toolsApplyToSize(packaging, size)
                  ? packaging.shared
                  : 0;
                const total = packagingCostForSize(packaging, size);
                return (
                  <div
                    key={size}
                    className="border-t border-rule-2 pt-2"
                  >
                    <p className="stat-label">
                      {size}ml
                    </p>
                    <p className="mt-1 text-base font-medium tabular-nums text-ink">
                      {total != null ? formatMmk(total) : "—"}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted">
                      {bottle && bottle > 0
                        ? `Bottle ${formatMmk(bottle)}`
                        : "No bottle"}
                      {toolPart > 0 ? ` + tools ${formatMmk(toolPart)}` : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="stat-label">
              Cap / twist bottle (optional on sale)
            </p>
            <p className="text-xs text-muted">
              Does not change the price list. On a sale, tick Cap only when the
              customer wants it. Use category Cap or Twist bottle. Put the extra
              cost here (difference vs normal bottle), not the full purchase
              price.
            </p>
            {capItems.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {capItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-baseline justify-between gap-3 border-b border-rule-2 py-2 text-sm"
                  >
                    <span>
                      {item.name}
                      <span className="ml-2 stat-label">
                        {item.sizeMl != null ? `${item.sizeMl}ml` : "all sizes"}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-ink">
                      +{formatMmk(item.unitCost)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                No Cap / Twist bottle items yet. Add under Consumables.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {PRICE_LIST_SIZES.map((size) => {
                const extra = capExtraForSize(caps, size);
                return (
                  <div
                    key={size}
                    className="border-t border-rule-2 pt-2"
                  >
                    <p className="stat-label">
                      {size}ml add-on
                    </p>
                    <p className="mt-1 text-sm tabular-nums text-ink">
                      {extra > 0 ? `+${formatMmk(extra)}` : "—"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="stat-label">
              Tools cost
            </p>
            {tools.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {tools.map((tool) => (
                  <li key={tool.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={toolIds.includes(tool.id)}
                        onChange={() => toggleTool(tool.id)}
                        disabled={mode !== "edit"}
                      />
                      <span>{tool.name}</span>
                      <span className="tabular-nums text-muted">
                        {formatMmk(tool.unitCost)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                No tool items yet. Add under Consumables, then tick here.
              </p>
            )}
            <p className="text-sm tabular-nums">
              {packaging.shared > 0
                ? `Tools ${formatMmk(packaging.shared)} per vial on selected sizes`
                : "Tools 0, nothing ticked"}
            </p>
            <div className="space-y-2 pt-1">
              <p className="stat-label">
                Apply tools to sizes
              </p>
              {mode === "edit" ? (
                <p className="text-xs text-muted">
                  Leave 2ml unticked for discovery sets: one syringe pours many
                  vials, so do not charge syringe on every 2ml.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                {BOTTLE_COST_SIZES.map((size) => (
                  <label
                    key={size}
                    className="flex min-h-11 items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={toolSizes.includes(size)}
                      onChange={() => toggleToolSize(size)}
                      disabled={mode !== "edit"}
                    />
                    {size}ml
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="stat-label">
              Normal bottle price
            </p>
            <p className="text-xs text-muted">
              Includes 2ml for bundle sets. Enter bottle only. Tools are added
              above in the per-ml total.
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {BOTTLE_COST_SIZES.map((size) => {
                const stock = stockBottles[size];
                const withTools = toolsApplyToSize(packaging, size);
                if (mode !== "edit") {
                  const bottle = packaging.bottleBySize[size];
                  return (
                    <div
                      key={size}
                      className="border-t border-rule-2 pt-2"
                    >
                      <p className="stat-label">
                        {size}ml
                      </p>
                      <p className="mt-1 text-sm tabular-nums text-ink">
                        {bottle && bottle > 0 ? formatMmk(bottle) : "—"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {stock && stock > 0
                          ? `Stock ${formatMmk(stock)}`
                          : "No stock bottle"}
                      </p>
                    </div>
                  );
                }
                return (
                  <label key={size} className="block space-y-1">
                    <span className="stat-label">
                      {size}ml
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      className={fieldClass}
                      value={bottleText[size]}
                      placeholder="—"
                      onChange={(e) => {
                        setCostMessage(null);
                        setBottleText((prev) => ({
                          ...prev,
                          [size]: e.target.value,
                        }));
                      }}
                    />
                    <span className="block text-xs text-muted">
                      {stock && stock > 0
                        ? `Stock cost ${formatMmk(stock)}`
                        : "No stock bottle"}
                      {withTools && packaging.shared > 0
                        ? `, + tools ${formatMmk(packaging.shared)}`
                        : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {mode === "edit" ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={btnPrimaryClass}
                disabled={costPending}
                onClick={onSaveCosts}
              >
                {costPending ? "Saving…" : "Save tools and bottles"}
              </button>
              {costError ? (
                <p className="text-sm text-error" role="alert">
                  {costError}
                </p>
              ) : null}
              {costMessage ? (
                <p className="text-sm text-success" role="status">
                  {costMessage}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted">
              Switch to Edit to change tools and bottle prices.
            </p>
          )}
        </div>
      </details>

      {showLeft ? (
        <details
          className="disclosure"
          open={mode === "edit" || sizeFilter === "left"}
        >
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-ink">
            Left ml pricing
            <span className="ml-2 font-normal text-muted">
              ({leftPricing.marginPercent}% margin)
            </span>
          </summary>
          <div className="space-y-3 border-t border-rule p-4">
            {!leftMl.available ? (
              <p className="text-xs text-error">{LEFT_ML_MIGRATION_HINT}</p>
            ) : null}
            <LeftMlSettings
              choices={leftMl.choices}
              value={leftPricing}
              editable={mode === "edit"}
              onChange={setLeftPricing}
            />
            <p className="text-xs text-muted">
              {mode === "edit"
                ? "Edit any Left ml price below, then Save prices. An edited price lasts until that scent's stock changes."
                : "Switch to Edit to change these costs or a Left ml price."}
            </p>
          </div>
        </details>
      ) : null}

      </div>

      {error ? (
        <p className="text-sm text-error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="text-sm text-success" role="status">
          {message}
        </p>
      ) : null}

      {!filtered.length ? (
        <p className="text-sm text-muted">
          {sizeFilter === "left"
            ? "No scents with liquid left match."
            : showSoldOut
              ? "No perfumes match."
              : "No Decant pour scents match. Set Price list to Decant pour or Both on Inventory → Perfumes, or tick Sold out for empty Both-channel bottles."}
        </p>
      ) : mode === "check" ? (
        <div className="rows border-b border-rule">
          {!singleColumn ? (
            <div aria-hidden="true" className="hidden gap-x-6 border-b border-rule bg-paper-2 px-3 py-2 text-xs font-semibold text-ink-2 lg:grid lg:grid-cols-5">
              {visibleSizes.map((size) => (
                <span key={size}>{size}ml</span>
              ))}
            </div>
          ) : null}
          <ul className="divide-y divide-rule">
            {filtered.map((perfume) => {
              const soldOut = !(perfume.quantityMl > 0);
              const left = leftQuoteFor(perfume);
              return (
                <li
                  key={perfume.id}
                  className="py-4 lg:px-3"
                >
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p
                      className={cn(
                        "text-lg font-semibold leading-tight",
                        soldOut && "text-muted",
                      )}
                    >
                      {perfume.label}
                    </p>
                    {soldOut ? (
                      <span className="tag text-error">
                        Sold out
                      </span>
                    ) : (
                      <span className="text-xs tabular-nums text-muted">
                        {stockLabel(perfume)}
                      </span>
                    )}
                  </div>

                  <div
                    className={cn(
                      "mt-3 grid gap-x-6 gap-y-3",
                      singleColumn
                        ? "grid-cols-1 max-w-xs"
                        : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
                      sizeFilter === "left" && "hidden",
                    )}
                  >
                    {visibleSizes.map((size) => {
                      const key = cellKey(perfume.id, size);
                      const raw = prices[key] ?? "";
                      const amount = Number(raw) || 0;
                      const info = cellMarginInfo(
                        perfume,
                        size,
                        raw,
                        packaging,
                      );
                      return (
                        <div
                          key={size}
                          className={cn(
                            "min-w-0",
                          )}
                        >
                          <p className={cn("stat-label", !singleColumn && "lg:sr-only")}>
                            {size}ml
                          </p>
                          <p
                            className={cn(
                              "mt-1 font-semibold tabular-nums text-ink",
                              visibleSizes.length === 1
                                ? "text-2xl tracking-display"
                                : "text-base lg:mt-0",
                            )}
                          >
                            {amount > 0 ? formatMmk(amount) : "—"}
                          </p>
                          {info.label ? (
                            <p
                              className={cn(
                                "mt-0.5 text-sm tabular-nums",
                                marginTone(info.health),
                              )}
                            >
                              {info.label}
                            </p>
                          ) : null}
                          {info.health === "below_cost" ||
                          info.health === "thin" ? (
                            <p className="mt-0.5 text-xs text-error">
                              {info.health === "below_cost"
                                ? "Below cost"
                                : `Floor ${formatMmk(info.floor)}`}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  {showLeft && !soldOut ? (
                    <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-control bg-paper-2 px-3 py-2">
                      <p className="stat-label">
                        All left {formatMl(left.ml)}ml
                      </p>
                      <p
                        className={cn(
                          "font-semibold tabular-nums tracking-display text-ink",
                          singleColumn ? "text-2xl" : "text-base",
                        )}
                      >
                        {left.price > 0 ? formatMmk(left.price) : "—"}
                      </p>
                      <LeftMlMargin price={left.price} cost={left.cost} />
                      {left.cost > 0 ? (
                        <p className="text-xs tabular-nums text-muted sm:ml-auto">
                          Cost {formatMmk(left.cost)}, 20 to 25%: {formatMmk(left.low)} to{" "}
                          {formatMmk(left.high)}
                          {left.custom ? ", edited" : ""}
                        </p>
                      ) : (
                        <p className="text-xs text-muted">No cost/ml</p>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="sticky top-0">
                <tr>
                  <th className="sticky left-0 bg-paper-2 px-3 py-2 font-semibold">
                    Scent
                  </th>
                  {visibleSizes.map((size) => (
                    <th key={size} className="px-2 py-2 font-semibold">
                      {size}ml
                    </th>
                  ))}
                  {showLeft ? (
                    <th className="px-2 py-2 font-semibold">Left ml</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {filtered.map((perfume) => {
                  const soldOut = !(perfume.quantityMl > 0);
                  return (
                    <tr
                      key={perfume.id}
                      className="border-b border-rule last:border-0"
                    >
                      <td className="sticky left-0 bg-paper px-3 py-2 font-medium">
                        <span
                          className={
                            soldOut ? "text-muted" : undefined
                          }
                        >
                          {perfume.label}
                        </span>
                        {soldOut ? (
                          <span className="ml-2 tag text-error">
                            Sold out
                          </span>
                        ) : (
                          <span className="ml-2 text-xs font-normal tabular-nums text-muted">
                            {stockLabel(perfume)}
                          </span>
                        )}
                      </td>
                      {visibleSizes.map((size) => {
                        const key = cellKey(perfume.id, size);
                        const raw = prices[key] ?? "";
                        const source = cellSource(perfume, size, raw);
                        const info = cellMarginInfo(
                          perfume,
                          size,
                          raw,
                          packaging,
                        );
                        return (
                          <td key={size} className="px-2 py-1.5">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              inputMode="numeric"
                              className="w-full min-w-[5.5rem] field px-2 tabular-nums"
                              value={raw}
                              placeholder="—"
                              onChange={(e) =>
                                setCell(perfume.id, size, e.target.value)
                              }
                            />
                            {info.label ? (
                              <p
                                className={cn(
                                  "mt-1 text-sm font-medium tabular-nums",
                                  marginTone(info.health),
                                )}
                              >
                                {info.label}
                              </p>
                            ) : null}
                            {info.health === "below_cost" ||
                            info.health === "thin" ? (
                              <p className="text-xs text-error">
                                {info.health === "below_cost"
                                  ? "Below cost"
                                  : `Floor ${formatMmk(info.floor)}`}
                              </p>
                            ) : null}
                            {source ? (
                              <p className="text-xs text-muted">
                                {source}
                              </p>
                            ) : null}
                          </td>
                        );
                      })}
                      {showLeft ? (
                        <td className="min-w-[8rem] px-2 py-1.5 align-top">
                          {renderLeftEditor(
                            perfume,
                            "w-full min-w-[5.5rem] field px-2 tabular-nums",
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {filtered.map((perfume) => {
              const soldOut = !(perfume.quantityMl > 0);
              return (
                <div
                  key={perfume.id}
                  className="row block"
                >
                  <p className="font-medium">
                    <span className={soldOut ? "text-muted" : undefined}>
                      {perfume.label}
                    </span>
                    {soldOut ? (
                      <span className="ml-2 tag text-error">
                        Sold out
                      </span>
                    ) : (
                      <span className="ml-2 text-xs font-normal tabular-nums text-muted">
                        {stockLabel(perfume)}
                      </span>
                    )}
                  </p>
                  <div
                    className={cn(
                      "mt-3 grid gap-x-6 gap-y-3",
                      singleColumn
                        ? "grid-cols-1"
                        : "grid-cols-2",
                    )}
                  >
                    {visibleSizes.map((size) => {
                      const key = cellKey(perfume.id, size);
                      const val = prices[key];
                      const info = cellMarginInfo(
                        perfume,
                        size,
                        val ?? "",
                        packaging,
                      );
                      return (
                        <label key={size} className="block space-y-1">
                          <span className="stat-label">
                            {size}ml
                            {info.label ? (
                              <span
                                className={cn(
                                  "ml-1 text-sm font-medium",
                                  marginTone(info.health),
                                )}
                              >
                                {info.label}
                              </span>
                            ) : null}
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            className={fieldClass}
                            value={prices[key] ?? ""}
                            placeholder="—"
                            onChange={(e) =>
                              setCell(perfume.id, size, e.target.value)
                            }
                          />
                          {info.health === "below_cost" ||
                          info.health === "thin" ? (
                            <span className="block text-xs text-error">
                              {info.health === "below_cost"
                                ? "Below cost"
                                : `Floor ${formatMmk(info.floor)}`}
                            </span>
                          ) : null}
                        </label>
                      );
                    })}
                    {showLeft && !soldOut ? (
                      <div className="space-y-1">
                        <p className="stat-label">
                          Left {formatMl(stockSplit(perfume).leftMl)}ml
                        </p>
                        {renderLeftEditor(perfume, fieldClass)}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
