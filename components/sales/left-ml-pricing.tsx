"use client";

import {
  LEFT_ML_MAX_MARGIN,
  LEFT_ML_MIN_MARGIN,
  isLabourItem,
  leftMlHealth,
  leftMlItems,
  leftMlMargin,
  type LeftMlPricing,
} from "@/lib/domain/left-ml-pricing";
import { formatMargin, type ToolChoice } from "@/lib/domain/pricing";
import { cn, fieldClass, formatMmk } from "@/lib/ui";

const MARGIN_STEPS = [20, 21, 22, 23, 24, 25];

export function LeftMlMargin({ price, cost }: { price: number; cost: number }) {
  const health = leftMlHealth(price, cost);
  if (health === "unknown") return null;
  const note =
    health === "below_cost"
      ? "Below cost"
      : health === "low"
        ? `Under ${LEFT_ML_MIN_MARGIN}%`
        : health === "high"
          ? `Over ${LEFT_ML_MAX_MARGIN}%`
          : "";
  return (
    <span
      className={cn(
        "block text-sm tabular-nums",
        health === "ok"
          ? "text-[var(--success)]"
          : health === "high"
            ? "text-[var(--ink-soft)]"
            : "text-[var(--danger)]",
      )}
    >
      {formatMargin(leftMlMargin(price, cost))}
      {note ? <span className="ml-1.5 text-[11px]">{note}</span> : null}
    </span>
  );
}

export function LeftMlMarginSelect({
  value,
  onChange,
  label = "Target margin",
}: {
  value: number;
  onChange: (value: number) => void;
  label?: string;
}) {
  const steps = MARGIN_STEPS.includes(value) ? MARGIN_STEPS : [...MARGIN_STEPS, value].sort((a, b) => a - b);
  return (
    <select
      className={fieldClass}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {steps.map((step) => (
        <option key={step} value={step}>
          {step}%
        </option>
      ))}
    </select>
  );
}

export function LeftMlSettings({
  choices,
  value,
  editable,
  onChange,
}: {
  choices: ToolChoice[];
  value: LeftMlPricing;
  editable: boolean;
  onChange: (next: LeftMlPricing) => void;
}) {
  const included = leftMlItems(choices, value.items);
  const extras = included.reduce((sum, item) => sum + item.total, 0);

  function setItem(id: string, quantity: number | null) {
    const items = { ...value.items };
    if (quantity == null) delete items[id];
    else items[id] = quantity;
    onChange({ ...value, items });
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--muted)]">
        Left ml price = (liquid cost + the items below + original bottle charge)
        with a {LEFT_ML_MIN_MARGIN}–{LEFT_ML_MAX_MARGIN}% margin.
      </p>
      {choices.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {(editable ? choices : included).map((choice) => {
            const quantity = value.items[choice.id];
            const checked = quantity != null;
            const unit = isLabourItem(choice.name) ? "hr" : "×";
            return (
              <li
                key={choice.id}
                className="flex min-h-11 items-center gap-2 border border-[var(--stroke)] bg-[var(--canvas)] px-3 py-1.5 text-sm"
              >
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  {editable ? (
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={checked}
                      onChange={(e) => setItem(choice.id, e.target.checked ? 1 : null)}
                    />
                  ) : null}
                  <span className="truncate">{choice.name}</span>
                  <span className="shrink-0 tabular-nums text-[var(--muted)]">
                    {formatMmk(choice.unitCost)}
                    {isLabourItem(choice.name) ? "/hr" : ""}
                  </span>
                </label>
                {checked ? (
                  editable ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        step="0.25"
                        aria-label={`${choice.name} ${isLabourItem(choice.name) ? "hours" : "quantity"}`}
                        className="w-16 border border-[var(--stroke)] bg-[var(--surface)] px-1.5 py-1 tabular-nums outline-none focus:border-[var(--accent)]"
                        value={quantity || ""}
                        onChange={(e) =>
                          setItem(choice.id, Math.max(0, Number(e.target.value) || 0))
                        }
                      />
                      <span className="text-xs text-[var(--muted)]">{unit}</span>
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs tabular-nums text-[var(--muted)]">
                      {quantity} {unit}
                    </span>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-[var(--muted)]">
          Add Box, Bubble wrap, and Labour hours under Consumables to include them.
        </p>
      )}
      <p className="text-sm tabular-nums">
        Packaging + labour {formatMmk(extras)} per All left sale
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
            Original bottle charge
          </span>
          {editable ? (
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              className={fieldClass}
              placeholder="0"
              value={value.bottleCharge || ""}
              onChange={(e) =>
                onChange({ ...value, bottleCharge: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          ) : (
            <span className="block text-sm tabular-nums">{formatMmk(value.bottleCharge)}</span>
          )}
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
            Target margin
          </span>
          {editable ? (
            <LeftMlMarginSelect
              value={value.marginPercent}
              onChange={(marginPercent) => onChange({ ...value, marginPercent })}
            />
          ) : (
            <span className="block text-sm tabular-nums">{value.marginPercent}%</span>
          )}
        </label>
      </div>
    </div>
  );
}
