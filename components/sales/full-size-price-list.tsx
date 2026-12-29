"use client";

import { useMemo, useState, useTransition } from "react";

import { upsertPriceList } from "@/lib/actions/pricing";
import {
  formatMargin,
  fullSizeRowSizes,
  isFullSizeListCandidate,
  marginRate,
  resolveFullSizePrice,
} from "@/lib/domain/pricing";
import {
  btnPrimaryClass,
  cn,
  fieldClass,
  formatMmk,
} from "@/lib/ui";

export type FullSizePerfume = {
  id: string;
  label: string;
  costPerMl: number;
  quantityMl: number;
  /** Perfume master default; used as the main full-size column. */
  bottleSizeMl: number;
  sellChannel?: "DECANT" | "SEALED" | "BOTH";
};

type FullSizePriceListProps = {
  perfumes: FullSizePerfume[];
  /** Map key: `${perfumeId}:${sizeMl}` → saved override */
  initialPrices: Record<string, number>;
};

type ViewMode = "check" | "edit";

function cellKey(perfumeId: string, sizeMl: number) {
  return `${perfumeId}:${sizeMl}`;
}

/** All saved list prices for one perfume (any size key). */
function savedBySizeFor(
  perfumeId: string,
  initialPrices: Record<string, number>,
) {
  const prefix = `${perfumeId}:`;
  const next: Record<number, number> = {};
  for (const [key, price] of Object.entries(initialPrices)) {
    if (!key.startsWith(prefix) || !(price > 0)) continue;
    const size = Number(key.slice(prefix.length));
    if (!Number.isFinite(size) || size <= 0) continue;
    next[size] = price;
  }
  return next;
}

export function FullSizePriceList({
  perfumes,
  initialPrices,
}: FullSizePriceListProps) {
  const rowMeta = useMemo(() => {
    return perfumes.map((perfume) => {
      const savedBySize = savedBySizeFor(perfume.id, initialPrices);
      const sizes = fullSizeRowSizes({
        label: perfume.label,
        bottleSizeMl: perfume.bottleSizeMl,
        savedBySize,
      });
      const listed = isFullSizeListCandidate({
        label: perfume.label,
        bottleSizeMl: perfume.bottleSizeMl,
        quantityMl: perfume.quantityMl,
        savedBySize,
        sellChannel: perfume.sellChannel,
      });
      return { perfume, sizes, listed };
    });
  }, [perfumes, initialPrices]);

  const listedPerfumes = useMemo(
    () => rowMeta.filter((row) => row.listed).map((row) => row.perfume),
    [rowMeta],
  );

  const sizesById = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const row of rowMeta) map.set(row.perfume.id, row.sizes);
    return map;
  }, [rowMeta]);

  const baseline = useMemo(() => {
    const next: Record<string, number> = {};
    for (const row of rowMeta) {
      for (const size of row.sizes) {
        const key = cellKey(row.perfume.id, size);
        const resolved = resolveFullSizePrice({
          label: row.perfume.label,
          costPerMl: row.perfume.costPerMl,
          bottleSizeMl: size,
          saved: initialPrices[key],
        });
        if (resolved.price > 0) next[key] = resolved.price;
      }
    }
    return next;
  }, [rowMeta, initialPrices]);

  const [prices, setPrices] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(baseline)) {
      next[key] = String(value);
    }
    return next;
  });
  const [query, setQuery] = useState("");
  const [focusSize, setFocusSize] = useState<number | null>(null);
  const [showSoldOut, setShowSoldOut] = useState(false);
  const [showAllScents, setShowAllScents] = useState(false);
  const [mode, setMode] = useState<ViewMode>("check");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sizeChips = useMemo(() => {
    const source = showAllScents ? rowMeta : rowMeta.filter((row) => row.listed);
    const set = new Set<number>();
    for (const row of source) {
      for (const size of row.sizes) set.add(size);
    }
    return [...set].sort((a, b) => a - b);
  }, [rowMeta, showAllScents]);

  const catalog = showAllScents ? perfumes : listedPerfumes;

  const soldOutCount = useMemo(
    () => catalog.filter((p) => !(p.quantityMl > 0)).length,
    [catalog],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((p) => {
      // Explicit Sealed / mini always lists (even 0 ml).
      // Both still hides empty bottles unless Sold out is ticked.
      if (
        !showSoldOut &&
        !(p.quantityMl > 0) &&
        p.sellChannel !== "SEALED"
      ) {
        return false;
      }
      if (focusSize != null) {
        const sizes = sizesById.get(p.id) ?? [];
        if (!sizes.some((size) => Math.abs(size - focusSize) < 0.011)) {
          return false;
        }
      }
      if (!q) return true;
      return p.label.toLowerCase().includes(q);
    });
  }, [catalog, query, showSoldOut, focusSize, sizesById]);

  function sizesFor(perfume: FullSizePerfume) {
    const sizes = sizesById.get(perfume.id) ?? [];
    if (focusSize == null) return sizes;
    return sizes.filter((size) => Math.abs(size - focusSize) < 0.011);
  }

  function onSave() {
    setMessage(null);
    setError(null);
    const cells: Array<{
      perfume_id: string;
      size_ml: number;
      sell_price_mmk: number;
    }> = [];

    for (const row of rowMeta) {
      for (const size of row.sizes) {
        const key = cellKey(row.perfume.id, size);
        const raw = (prices[key] ?? "").trim();
        const base = baseline[key] ?? 0;
        if (raw === "" && !initialPrices[key]) continue;
        const num = raw === "" ? 0 : Number(raw);
        if (!Number.isFinite(num) || num < 0) {
          setError(`Invalid price for ${row.perfume.label} ${size}ml`);
          return;
        }
        if (Math.round(num) === base) continue;
        cells.push({
          perfume_id: row.perfume.id,
          size_ml: size,
          sell_price_mmk: num,
        });
      }
    }

    if (!cells.length) {
      setMessage("No changes to save.");
      return;
    }

    startTransition(async () => {
      const result = await upsertPriceList({ cells });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMessage(`Saved ${result.updated ?? cells.length} full-size price(s).`);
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
              placeholder="Search full-size scent…"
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
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink-2">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={showAllScents}
                onChange={(e) => setShowAllScents(e.target.checked)}
              />
              All scents
              <span className="text-muted">
                ({listedPerfumes.length}/{perfumes.length})
              </span>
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
            <span className="text-sm text-muted">
              {filtered.length} scent{filtered.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <p className="text-xs text-muted">
          Shows scents with Price list = Sealed / mini or Both (set on the
          perfume). Tick All scents for the full sealed catalog; Decant-only
          scents stay on Decant pour.
        </p>

        {sizeChips.length > 1 ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={cn(
                "chip",
                focusSize == null
                  ? "chip-on"
                  : "",
              )}
              onClick={() => setFocusSize(null)}
            >
              All bottles
            </button>
            {sizeChips.map((size) => (
              <button
                key={size}
                type="button"
                className={cn(
                  "chip tabular-nums",
                  focusSize === size
                    ? "chip-on"
                    : "",
                )}
                onClick={() =>
                  setFocusSize((prev) => (prev === size ? null : size))
                }
              >
                {size}ml
              </button>
            ))}
          </div>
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
          {showAllScents
            ? showSoldOut
              ? "No perfumes match."
              : "No in-stock bottles match. Tick Sold out or clear search."
            : "No sealed / mini scents in stock. Set Price list on the perfume, or tick All scents / Sold out."}
        </p>
      ) : mode === "check" ? (
        <div className="rows border-b border-rule">
          <ul className="divide-y divide-rule">
            {filtered.map((perfume) => {
              const soldOut = !(perfume.quantityMl > 0);
              const rowSizes = sizesFor(perfume);
              return (
                <li
                  key={perfume.id}
                  className="py-5"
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
                        {Math.round(perfume.quantityMl * 100) / 100} ml liquid
                      </span>
                    )}
                  </div>

                  {!rowSizes.length ? (
                    <p className="mt-2 text-xs text-muted">
                      Set a default bottle size on the perfume to price full
                      size.
                    </p>
                  ) : (
                    <div
                      className={cn(
                        "mt-3 grid gap-x-6 gap-y-3",
                        rowSizes.length === 1
                          ? "grid-cols-1 max-w-xs"
                          : "grid-cols-2 sm:grid-cols-3",
                      )}
                    >
                      {rowSizes.map((size) => {
                        const key = cellKey(perfume.id, size);
                        const raw = prices[key] ?? "";
                        const quote = resolveFullSizePrice({
                          label: perfume.label,
                          costPerMl: perfume.costPerMl,
                          bottleSizeMl: size,
                          saved: Number(raw) || initialPrices[key],
                        });
                        const sell = Number(raw) || quote.price;
                        const bottlesLeft =
                          !soldOut && size > 0
                            ? Math.floor(
                                (perfume.quantityMl + 0.0001) / size,
                              )
                            : 0;
                        return (
                          <div
                            key={size}
                            className={cn(
                              "min-w-0",
                            )}
                          >
                            <p className="stat-label">
                              {size}ml bottle
                              {!soldOut && bottlesLeft > 0
                                ? `, ~${bottlesLeft}`
                                : ""}
                            </p>
                            <p
                              className={cn(
                                "mt-1 font-semibold tabular-nums text-ink",
                                rowSizes.length === 1
                                  ? "text-xl tracking-display"
                                  : "text-base",
                              )}
                            >
                              {sell > 0 ? formatMmk(sell) : "—"}
                            </p>
                            {sell > 0 && quote.cogs > 0 ? (
                              <p className="mt-0.5 text-sm tabular-nums text-success">
                                {formatMargin(marginRate(sell, quote.cogs))}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <>
          <div className="table-wrap hidden md:block">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <thead className="sticky top-0">
                <tr>
                  <th className="sticky left-0 bg-paper-2 px-3 py-2 font-semibold">
                    Scent
                  </th>
                  <th className="px-2 py-2 font-semibold">Bottle</th>
                  <th className="px-2 py-2 font-semibold">Sell</th>
                  <th className="px-2 py-2 font-semibold">Margin</th>
                </tr>
              </thead>
              <tbody>
                {filtered.flatMap((perfume) => {
                  const soldOut = !(perfume.quantityMl > 0);
                  const rowSizes = sizesFor(perfume);
                  if (!rowSizes.length) {
                    return [
                      <tr
                        key={perfume.id}
                        className="border-b border-rule last:border-0"
                      >
                        <td className="sticky left-0 bg-paper px-3 py-2 font-medium">
                          {perfume.label}
                        </td>
                        <td
                          colSpan={3}
                          className="px-2 py-2 text-muted"
                        >
                          Set default bottle size on the perfume.
                        </td>
                      </tr>,
                    ];
                  }
                  return rowSizes.map((size) => {
                    const key = cellKey(perfume.id, size);
                    const raw = prices[key] ?? "";
                    const quote = resolveFullSizePrice({
                      label: perfume.label,
                      costPerMl: perfume.costPerMl,
                      bottleSizeMl: size,
                      saved: Number(raw) || initialPrices[key],
                    });
                    const sell = Number(raw) || quote.price;
                    return (
                      <tr
                        key={`${perfume.id}:${size}`}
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
                              {Math.round(perfume.quantityMl * 100) / 100} ml
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 tabular-nums text-muted">
                          {size}ml
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            inputMode="numeric"
                            className="w-full min-w-[6.5rem] field px-2 tabular-nums"
                            value={raw}
                            placeholder="—"
                            onChange={(e) =>
                              setPrices((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }))
                            }
                          />
                          <p className="mt-1 text-xs tabular-nums text-muted">
                            {quote.cogs > 0
                              ? `cost ${formatMmk(quote.cogs)}`
                              : "—"}
                          </p>
                        </td>
                        <td className="px-2 py-2 tabular-nums">
                          {sell > 0 && quote.cogs > 0
                            ? formatMargin(marginRate(sell, quote.cogs))
                            : "—"}
                        </td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>

          <div className="rows md:hidden">
            {filtered.map((perfume) => {
              const soldOut = !(perfume.quantityMl > 0);
              const rowSizes = sizesFor(perfume);
              return (
                <div
                  key={perfume.id}
                  className="row block text-sm"
                >
                  <p className="font-medium">
                    {perfume.label}
                    {soldOut ? (
                      <span className="ml-2 tag text-error">
                        Sold out
                      </span>
                    ) : null}
                  </p>
                  {!rowSizes.length ? (
                    <p className="mt-2 text-xs text-muted">
                      Set a default bottle size on the perfume.
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 gap-3">
                      {rowSizes.map((size) => {
                        const key = cellKey(perfume.id, size);
                        const raw = prices[key] ?? "";
                        const quote = resolveFullSizePrice({
                          label: perfume.label,
                          costPerMl: perfume.costPerMl,
                          bottleSizeMl: size,
                          saved: Number(raw) || initialPrices[key],
                        });
                        const sell = Number(raw) || quote.price;
                        return (
                          <label key={size} className="block space-y-1">
                            <span className="stat-label">
                              {size}ml bottle,{" "}
                              {formatMargin(marginRate(sell, quote.cogs))}
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              inputMode="numeric"
                              className={fieldClass}
                              value={raw}
                              placeholder="—"
                              onChange={(e) =>
                                setPrices((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
