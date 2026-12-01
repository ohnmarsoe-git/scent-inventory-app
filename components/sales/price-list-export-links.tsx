import { ExportLink } from "@/components/reports/export-link";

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
    <div className="flex flex-wrap items-center gap-2">
      <ExportLink href={excelHref} label="Export Excel" />
      <ExportLink href={pdfHref} label="Export PDF" />
      <p className="text-xs text-[var(--muted)]">
        Customer copy — Women / Unisex / Men, sell prices only
      </p>
    </div>
  );
}
