"use client";

import Link from "next/link";

import { FullSizePriceList, type FullSizePerfume } from "@/components/sales/full-size-price-list";
import {
  PriceListEditor,
  type PriceListPerfume,
} from "@/components/sales/price-list-editor";
import { PriceListExportLinks } from "@/components/sales/price-list-export-links";
import type { LeftMlSetup } from "@/lib/domain/left-ml-pricing";
import type {
  BottleCostSize,
  CapChoice,
  CapExtras,
  ToolChoice,
} from "@/lib/domain/pricing";
import { btnPrimaryClass, btnSecondaryClass } from "@/lib/ui";

type PriceListWorkspaceProps = {
  tab: "decant" | "full";
  perfumes: PriceListPerfume[];
  fullSizePerfumes: FullSizePerfume[];
  initialPrices: Record<string, number>;
  tools: ToolChoice[];
  initialToolIds: string[];
  initialToolSizes: BottleCostSize[];
  initialBottles: Partial<Record<BottleCostSize, number>>;
  stockBottles: Partial<Record<BottleCostSize, number>>;
  caps: CapExtras;
  capItems: CapChoice[];
  leftMl: LeftMlSetup;
};

export function PriceListWorkspace({
  tab,
  perfumes,
  fullSizePerfumes,
  initialPrices,
  tools,
  initialToolIds,
  initialToolSizes,
  initialBottles,
  stockBottles,
  caps,
  capItems,
  leftMl,
}: PriceListWorkspaceProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex w-fit overflow-hidden border border-[var(--stroke)] self-start">
          <Link
            href="/sales/price-list"
            className={
              tab === "decant"
                ? `${btnPrimaryClass} rounded-none`
                : `${btnSecondaryClass} rounded-none border-0`
            }
            aria-current={tab === "decant" ? "page" : undefined}
          >
            Decant pour
          </Link>
          <Link
            href="/sales/price-list?tab=full"
            className={
              tab === "full"
                ? `${btnPrimaryClass} rounded-none`
                : `${btnSecondaryClass} rounded-none border-0 border-l border-[var(--stroke)]`
            }
            aria-current={tab === "full" ? "page" : undefined}
          >
            Sealed / mini
          </Link>
        </div>
        <PriceListExportLinks tab={tab} />
      </div>

      {tab === "full" ? (
        <FullSizePriceList
          perfumes={fullSizePerfumes}
          initialPrices={initialPrices}
        />
      ) : (
        <PriceListEditor
          perfumes={perfumes}
          initialPrices={initialPrices}
          tools={tools}
          initialToolIds={initialToolIds}
          initialToolSizes={initialToolSizes}
          initialBottles={initialBottles}
          stockBottles={stockBottles}
          caps={caps}
          capItems={capItems}
          leftMl={leftMl}
        />
      )}
    </div>
  );
}
