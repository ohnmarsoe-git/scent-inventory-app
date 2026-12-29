import { btnSecondaryClass } from "@/lib/ui";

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
    <div className="flex flex-col gap-2 lg:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <a href={excelHref} className={btnSecondaryClass}>
          Download Excel
        </a>
        <a href={pdfHref} className={btnSecondaryClass}>
          Download PDF
        </a>
      </div>
      <p className="max-w-[60ch] text-xs text-muted lg:text-right">
        Customer price list: Women / Unisex / Men, sell prices only (no %).
        Exports include the logo and are valid for 7 days.
      </p>
    </div>
  );
}
