import {
  buildCustomerDecantRows,
  buildCustomerFullRows,
  customerDecantCsv,
  customerFullCsv,
  formatCustomerPrice,
  groupCustomerRows,
  type CustomerPriceListPerfume,
  type CustomerPriceListTab,
} from "@/lib/domain/customer-price-list";
import { PRICE_LIST_SIZES } from "@/lib/domain/pricing";
import { buildSimpleTablePdf } from "@/lib/pdf-table";

export type CustomerPriceListExportFormat = "csv" | "pdf";

export function exportCustomerPriceList(opts: {
  tab: CustomerPriceListTab;
  perfumes: CustomerPriceListPerfume[];
  savedPrices: Record<string, number>;
  format: CustomerPriceListExportFormat;
  asOf?: Date;
}): { body: string | Uint8Array; filename: string; contentType: string } {
  const stamp = (opts.asOf ?? new Date()).toISOString().slice(0, 10);
  const subtitle = `Customer price list · ${stamp} · Prices in MMK · Women, then Unisex, then Men`;

  if (opts.tab === "full") {
    const rows = buildCustomerFullRows(opts.perfumes, opts.savedPrices);
    if (opts.format === "csv") {
      return {
        body: customerFullCsv(rows),
        filename: `price-list-sealed-${stamp}.csv`,
        contentType: "text/csv; charset=utf-8",
      };
    }
    const sections = groupCustomerRows(rows).map((group) => ({
      label: group.label,
      rows: group.rows.map((row) => [
        row.scent,
        `${row.sizeMl}ml`,
        formatCustomerPrice(row.price),
      ]),
    }));
    const pdf = buildSimpleTablePdf({
      title: "Scent Syntax — Sealed / mini",
      subtitle,
      headers: ["Scent", "Size", "Price (MMK)"],
      colFractions: [0.62, 0.14, 0.24],
      sections,
      borders: true,
    });
    return {
      body: pdf,
      filename: `price-list-sealed-${stamp}.pdf`,
      contentType: "application/pdf",
    };
  }

  const rows = buildCustomerDecantRows(opts.perfumes, opts.savedPrices);
  if (opts.format === "csv") {
    return {
      body: customerDecantCsv(rows),
      filename: `price-list-decant-${stamp}.csv`,
      contentType: "text/csv; charset=utf-8",
    };
  }

  const sections = groupCustomerRows(rows).map((group) => ({
    label: group.label,
    rows: group.rows.map((row) => [
      row.scent,
      ...PRICE_LIST_SIZES.map((size) => formatCustomerPrice(row.prices[size])),
    ]),
  }));
  const pdf = buildSimpleTablePdf({
    title: "Scent Syntax — Decant pour",
    subtitle,
    headers: ["Scent", ...PRICE_LIST_SIZES.map((size) => `${size}ml`)],
    colFractions: [0.4, 0.12, 0.12, 0.12, 0.12, 0.12],
    sections,
    borders: true,
  });
  return {
    body: pdf,
    filename: `price-list-decant-${stamp}.pdf`,
    contentType: "application/pdf",
  };
}
