import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  buildCustomerDecantRows,
  buildCustomerFullRows,
  formatCustomerPrice,
  groupCustomerRows,
  type CustomerDecantPriceRow,
  type CustomerFullPriceRow,
  type CustomerPriceListPerfume,
  type CustomerPriceListTab,
} from "@/lib/domain/customer-price-list";
import { CSV_UTF8_BOM, exportSafeText } from "@/lib/csv";
import { PRICE_LIST_SIZES } from "@/lib/domain/pricing";
import {
  buildSimpleTablePdf,
  readJpegSize,
  type PdfJpegLogo,
} from "@/lib/pdf-table";

export type CustomerPriceListExportFormat = "csv" | "pdf";

/** Clean square wordmark — best for documents (not the black-bg badge). */
const LOGO_JPEG_PATH = join("public", "icons", "logo", "logo-scent-syntax.jpeg");
const LOGO_PNG_PATH = join("public", "icons", "logo", "logo-scent-syntax.png");
const PRICE_LIST_VALID_DAYS = 7;

function ymdLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function priceListValidity(asOf: Date = new Date()): {
  from: string;
  until: string;
  line: string;
} {
  const from = ymdLocal(asOf);
  const until = ymdLocal(addLocalDays(asOf, PRICE_LIST_VALID_DAYS));
  return {
    from,
    until,
    line: `Valid ${from} to ${until} (${PRICE_LIST_VALID_DAYS} days)`,
  };
}

function loadLogoJpeg(): Uint8Array | undefined {
  try {
    const jpegBytes = new Uint8Array(
      readFileSync(join(process.cwd(), LOGO_JPEG_PATH)),
    );
    if (jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) return undefined;
    return jpegBytes;
  } catch {
    return undefined;
  }
}

function loadLogoPng(): Uint8Array | undefined {
  try {
    const pngBytes = new Uint8Array(
      readFileSync(join(process.cwd(), LOGO_PNG_PATH)),
    );
    if (
      pngBytes[0] !== 0x89 ||
      pngBytes[1] !== 0x50 ||
      pngBytes[2] !== 0x4e ||
      pngBytes[3] !== 0x47
    ) {
      return undefined;
    }
    return pngBytes;
  } catch {
    return undefined;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

/** HTML workbook Excel opens with logo + validity (Download Excel). */
function buildExcelHtml(opts: {
  title: string;
  validity: { from: string; until: string; line: string };
  headers: string[];
  sections: Array<{ label: string; rows: string[][] }>;
  logoPng?: Uint8Array;
}): string {
  const logoImg = opts.logoPng
    ? `<img src="data:image/png;base64,${bytesToBase64(opts.logoPng)}" width="72" height="72" alt="Scent Syntax" />`
    : "";

  const colCount = opts.headers.length;
  const rowsHtml: string[] = [];
  for (const section of opts.sections) {
    rowsHtml.push(
      `<tr><td colspan="${colCount}" style="font-weight:bold;background:#f3f3f3">${escapeHtml(section.label)}</td></tr>`,
    );
    rowsHtml.push(
      `<tr>${opts.headers
        .map(
          (h) =>
            `<th style="font-weight:bold;border:1px solid #333;padding:4px 8px">${escapeHtml(h)}</th>`,
        )
        .join("")}</tr>`,
    );
    for (const row of section.rows) {
      rowsHtml.push(
        `<tr>${row
          .map(
            (cell) =>
              `<td style="border:1px solid #333;padding:4px 8px">${escapeHtml(cell)}</td>`,
          )
          .join("")}</tr>`,
      );
    }
  }

  // BOM helps Excel/Numbers treat the .xls HTML as UTF-8 on Mac.
  return `${CSV_UTF8_BOM}<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
<x:Name>Price list</x:Name>
<x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
<title>${escapeHtml(opts.title)}</title>
</head>
<body>
<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:12px">
<tr>
<td style="vertical-align:middle;padding-right:12px">${logoImg}</td>
<td style="vertical-align:middle">
  <div style="font-size:18px;font-weight:bold">Scent Syntax</div>
  <div>${escapeHtml(opts.title)}</div>
  <div>${escapeHtml(opts.validity.line)}</div>
  <div>Prices in MMK · Women, then Unisex, then Men</div>
</td>
</tr>
</table>
<table cellspacing="0" cellpadding="0" style="border-collapse:collapse">
${rowsHtml.join("\n")}
</table>
</body>
</html>
`;
}

function decantExcelSections(rows: CustomerDecantPriceRow[]) {
  return groupCustomerRows(rows).map((group) => ({
    label: group.label,
    rows: group.rows.map((row) => [
      exportSafeText(row.scent),
      ...PRICE_LIST_SIZES.map((size) => formatCustomerPrice(row.prices[size])),
    ]),
  }));
}

function fullExcelSections(rows: CustomerFullPriceRow[]) {
  return groupCustomerRows(rows).map((group) => ({
    label: group.label,
    rows: group.rows.map((row) => [
      exportSafeText(row.scent),
      `${row.sizeMl}ml`,
      formatCustomerPrice(row.price),
    ]),
  }));
}

export function exportCustomerPriceList(opts: {
  tab: CustomerPriceListTab;
  perfumes: CustomerPriceListPerfume[];
  savedPrices: Record<string, number>;
  format: CustomerPriceListExportFormat;
  asOf?: Date;
}): { body: string | Uint8Array; filename: string; contentType: string } {
  const asOf = opts.asOf ?? new Date();
  const stamp = ymdLocal(asOf);
  const validity = priceListValidity(asOf);
  const subtitle = `Customer price list · ${stamp} · Prices in MMK · Women, then Unisex, then Men`;
  const logoPng = opts.format === "csv" ? loadLogoPng() : undefined;
  const logoJpeg = opts.format === "pdf" ? loadLogoJpeg() : undefined;
  let logo: PdfJpegLogo | undefined;
  if (logoJpeg) {
    try {
      const { width, height } = readJpegSize(logoJpeg);
      logo = { jpegBytes: logoJpeg, width, height };
    } catch {
      logo = undefined;
    }
  }

  if (opts.tab === "full") {
    const rows = buildCustomerFullRows(opts.perfumes, opts.savedPrices);
    if (opts.format === "csv") {
      const body = buildExcelHtml({
        title: "Sealed / mini price list",
        validity,
        headers: ["Scent", "Size", "Price (MMK)"],
        sections: fullExcelSections(rows),
        logoPng,
      });
      return {
        body,
        filename: `price-list-sealed-${stamp}.xls`,
        contentType: "application/vnd.ms-excel; charset=utf-8",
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
      validityLine: validity.line,
      headers: ["Scent", "Size", "Price (MMK)"],
      colFractions: [0.62, 0.14, 0.24],
      sections,
      borders: true,
      logo,
      watermark: true,
    });
    return {
      body: pdf,
      filename: `price-list-sealed-${stamp}.pdf`,
      contentType: "application/pdf",
    };
  }

  const rows = buildCustomerDecantRows(opts.perfumes, opts.savedPrices);
  if (opts.format === "csv") {
    const body = buildExcelHtml({
      title: "Scent Syntax - Decants Price list",
      validity,
      headers: ["Scent", ...PRICE_LIST_SIZES.map((size) => `${size}ml`)],
      sections: decantExcelSections(rows),
      logoPng,
    });
    return {
      body,
      filename: `price-list-decant-${stamp}.xls`,
      contentType: "application/vnd.ms-excel; charset=utf-8",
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
    title: "Scent Syntax - Decants Price list",
    subtitle,
    validityLine: validity.line,
    headers: ["Scent", ...PRICE_LIST_SIZES.map((size) => `${size}ml`)],
    colFractions: [0.4, 0.12, 0.12, 0.12, 0.12, 0.12],
    sections,
    borders: true,
    logo,
    watermark: true,
  });
  return {
    body: pdf,
    filename: `price-list-decant-${stamp}.pdf`,
    contentType: "application/pdf",
  };
}
