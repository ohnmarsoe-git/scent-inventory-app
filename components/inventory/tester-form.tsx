"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { ScentPicker } from "@/components/sales/scent-picker";
import { recordTester } from "@/lib/actions/tester";
import {
  btnPrimaryClass,
  fieldClass,
  formatMmk,
  labelClass,
} from "@/lib/ui";
import { TESTER_SIZES, type RecordTesterInput } from "@/lib/validations/tester";

export type TesterSource = {
  perfume_id: string;
  label: string;
  quantity_ml: number;
  avg_cost_per_ml: number;
};

type TesterFormProps = {
  sources: TesterSource[];
};

function roundMl(value: number) {
  return Math.round(value * 100) / 100;
}

export function TesterForm({ sources }: TesterFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, control, handleSubmit, setValue, formState } =
    useForm<RecordTesterInput>({
      defaultValues: {
        perfume_id: sources[0]?.perfume_id ?? "",
        size_ml: 2,
        quantity: 1,
        notes: "",
      },
    });

  const perfumeId = useWatch({ control, name: "perfume_id" });
  const sizeMl = Number(useWatch({ control, name: "size_ml" })) || 0;
  const quantity = Math.trunc(Number(useWatch({ control, name: "quantity" })) || 0);
  const source = sources.find((item) => item.perfume_id === perfumeId);
  const preview = useMemo(() => {
    const ml = roundMl(sizeMl * Math.max(quantity, 0));
    const cost = ml * (source?.avg_cost_per_ml ?? 0);
    const left = roundMl((source?.quantity_ml ?? 0) - ml);
    return { ml, cost, left };
  }, [quantity, sizeMl, source]);

  const scentOptions = useMemo(
    () =>
      sources
        .map((item) => ({
          perfume_id: item.perfume_id,
          label: item.label,
          ml_on_hand: item.quantity_ml,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" })),
    [sources],
  );

  const isPreset = (TESTER_SIZES as readonly number[]).includes(sizeMl);

  function setSize(ml: number) {
    setValue("size_ml", roundMl(ml), { shouldDirty: true, shouldValidate: true });
  }

  function useAllRemaining() {
    if (!source) return;
    setValue("quantity", 1, { shouldDirty: true });
    setSize(source.quantity_ml);
    setValue("notes", "Leftover as tester", { shouldDirty: true });
  }

  async function onSubmit(values: RecordTesterInput) {
    setServerError(null);
    const result = await recordTester({
      ...values,
      size_ml: Number(values.size_ml),
      quantity: Number(values.quantity),
      notes: values.notes || null,
    });
    if (!result.ok) {
      setServerError(result.error);
      return;
    }
    router.refresh();
  }

  if (!sources.length) {
    return (
      <p className="summary text-muted">
        No perfume liquid in stock. Receive a bottle before pouring a tester.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <label htmlFor="tester-scent" className={labelClass}>Scent</label>
        <input type="hidden" {...register("perfume_id")} />
        <ScentPicker
          inputId="tester-scent"
          options={scentOptions}
          value={perfumeId}
          onChange={(id) =>
            setValue("perfume_id", id, { shouldDirty: true, shouldValidate: true })
          }
          label="Scent"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className={labelClass}>Millilitres</span>
          {source && source.quantity_ml > 0 ? (
            <button
              type="button"
              className="text-xs text-muted underline-offset-2 hover:underline"
              onClick={useAllRemaining}
            >
              Use all left ({roundMl(source.quantity_ml)} ml)
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {TESTER_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              aria-pressed={sizeMl === size}
              className={sizeMl === size ? "chip chip-on" : "chip"}
              onClick={() => setSize(size)}
            >
              {size}ml
            </button>
          ))}
          <button
            type="button"
            aria-pressed={!isPreset && sizeMl > 0}
            className={!isPreset && sizeMl > 0 ? "chip chip-on" : "chip"}
            onClick={() => {
              if (isPreset) setSize(2.5);
            }}
          >
            Custom
          </button>
        </div>
        <input
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          className={fieldClass}
          aria-label="Millilitres"
          placeholder="e.g. 2.5"
          {...register("size_ml", { valueAsNumber: true })}
        />
        <p className="text-xs text-muted">
          Pour size, or leftover millilitres to write off as a tester (e.g. 2.5).
        </p>
      </div>

      <label className="block space-y-1.5">
        <span className={labelClass}>How many</span>
        <input
          type="number"
          min="1"
          step="1"
          className={fieldClass}
          {...register("quantity", { valueAsNumber: true })}
        />
        <p className="text-xs text-muted">
          Usually 1 for a leftover bottle. Use more for several same-size pours.
        </p>
      </label>

      <label className="block space-y-1.5">
        <span className={labelClass}>Note (optional)</span>
        <input
          className={fieldClass}
          placeholder="e.g. leftover bottle, counter tester"
          {...register("notes")}
        />
      </label>

      <div className="summary">
        <p className="tabular-nums">
          Uses {preview.ml} ml, cost {formatMmk(preview.cost)}
        </p>
        <p className="mt-1 text-muted">
          {preview.left >= 0
            ? `${preview.left} ml left in stock after this.`
            : "Not enough millilitres."}
        </p>
      </div>

      {serverError ? (
        <p className="text-sm text-error" role="alert">
          {serverError}
        </p>
      ) : null}

      <button
        type="submit"
        className={btnPrimaryClass}
        disabled={formState.isSubmitting || preview.left < 0 || preview.ml <= 0}
      >
        {formState.isSubmitting ? "Saving…" : "Record tester"}
      </button>
    </form>
  );
}
