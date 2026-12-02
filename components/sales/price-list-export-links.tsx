import { ExportLink } from "@/components/reports/export-link";
import { btnPrimaryClass } from "@/lib/ui";

type PriceListExportLinksProps = {
  tab: "decant" | "full";
};

export function PriceListExportLinks({ tab }: PriceListExportLinksProps) {
  const excelHref = `/api/export/price-list?${new URLSearchParams({
    tab,
    format: "csv",
  })}`;
  const pdfHref = `/api/export/price-list?${new URLSearchParams({
    tab,
    format: "pdf",
  })}`;

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <a href={excelHref} className={btnPrimaryClass}>
          Download Excel
        </a>
        <ExportLink href={pdfHref} label="Download PDF" />
      </div>
      <p className="text-xs text-[var(--muted)]">
        Customer price list — Women / Unisex / Men, sell prices only (no %)
      </p>
    </div>
  );
}
