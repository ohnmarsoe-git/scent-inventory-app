/**
 * Minimal single-font PDF table builder (no extra deps).
 * Helvetica — fine for scent labels and MMK amounts.
 * Supports bordered cells and section/group header rows.
 */

export type PdfTableSection = {
  label: string;
  rows: string[][];
};

type PdfTableOptions = {
  title: string;
  subtitle?: string;
  headers: string[];
  /** Flat rows when sections are not used. */
  rows?: string[][];
  /** Grouped rows (Women / Men / …). Preferred for customer price lists. */
  sections?: PdfTableSection[];
  /** Column widths as fractions of content width; must sum ~1. */
  colFractions?: number[];
  /** Draw a full grid around header + data cells. */
  borders?: boolean;
};

function encodeWinAnsi(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 63;
    if (code === 0x28 || code === 0x29 || code === 0x5c) {
      out += `\\${ch}`;
      continue;
    }
    if (code >= 32 && code <= 126) {
      out += ch;
      continue;
    }
    if (code === 0x2014 || code === 0x2013) {
      out += "-";
      continue;
    }
    if (code === 0x2018 || code === 0x2019) {
      out += "'";
      continue;
    }
    if (code === 0x201c || code === 0x201d) {
      out += '"';
      continue;
    }
    out += "?";
  }
  return out;
}

function pdfString(text: string) {
  return `(${encodeWinAnsi(text)})`;
}

function truncate(text: string, maxChars: number) {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 3))}...`;
}

function drawText(
  lines: string[],
  x: number,
  y: number,
  size: number,
  text: string,
  bold = false,
) {
  lines.push("BT");
  lines.push(`/${bold ? "F2" : "F1"} ${size} Tf`);
  lines.push(`${x.toFixed(2)} ${y.toFixed(2)} Td`);
  lines.push(`${pdfString(text)} Tj`);
  lines.push("ET");
}

function drawRect(
  lines: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  strokeWidth = 0.7,
) {
  lines.push(`${strokeWidth} w`);
  lines.push(
    `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`,
  );
}

function drawLine(
  lines: string[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeWidth = 0.7,
) {
  lines.push(`${strokeWidth} w`);
  lines.push(
    `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
  );
}

type RenderItem =
  | { kind: "section"; label: string }
  | { kind: "header" }
  | { kind: "data"; cells: string[] };

function buildPageStreams(opts: PdfTableOptions): string[] {
  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;
  const colCount = opts.headers.length;
  const fractions =
    opts.colFractions && opts.colFractions.length === colCount
      ? opts.colFractions
      : Array.from({ length: colCount }, () => 1 / colCount);
  const colWidths = fractions.map((f) => f * contentWidth);
  const rowHeight = 18;
  const headerHeight = 20;
  const sectionHeight = 22;
  const titleSize = 16;
  const bodySize = 9;
  const headerSize = 9;
  const sectionSize = 11;
  const borders = opts.borders !== false;
  const maxCharsByCol = colWidths.map((w) => Math.max(6, Math.floor(w / 5.1)));
  const cellPadX = 4;

  const items: RenderItem[] = [];
  if (opts.sections?.length) {
    for (const section of opts.sections) {
      items.push({ kind: "section", label: section.label });
      items.push({ kind: "header" });
      for (const row of section.rows) {
        items.push({ kind: "data", cells: row });
      }
    }
  } else {
    items.push({ kind: "header" });
    for (const row of opts.rows ?? []) {
      items.push({ kind: "data", cells: row });
    }
  }

  const pages: string[][] = [];
  let page: string[] = [];
  let y = 0;

  function startPage(withSubtitle: boolean) {
    page = [];
    y = pageHeight - margin;
    drawText(page, margin, y - titleSize, titleSize, opts.title, true);
    y -= titleSize + 8;
    if (withSubtitle && opts.subtitle) {
      drawText(page, margin, y - bodySize, bodySize, opts.subtitle);
      y -= bodySize + 12;
    } else {
      y -= 6;
    }
  }

  function neededHeight(item: RenderItem) {
    if (item.kind === "section") return sectionHeight + 6;
    if (item.kind === "header") return headerHeight;
    return rowHeight;
  }

  function drawHeaderRow() {
    const top = y;
    const bottom = y - headerHeight;
    if (borders) {
      let x = margin;
      for (let i = 0; i < colCount; i++) {
        const w = colWidths[i] ?? 0;
        drawRect(page, x, bottom, w, headerHeight);
        x += w;
      }
    } else {
      drawLine(page, margin, bottom, margin + contentWidth, bottom);
    }

    let x = margin;
    for (let i = 0; i < colCount; i++) {
      drawText(
        page,
        x + cellPadX,
        bottom + 6,
        headerSize,
        truncate(opts.headers[i] ?? "", maxCharsByCol[i] ?? 12),
        true,
      );
      x += colWidths[i] ?? 0;
    }
    y = bottom;
  }

  function drawSectionRow(label: string) {
    const top = y;
    const bottom = y - sectionHeight;
    if (borders) {
      drawRect(page, margin, bottom, contentWidth, sectionHeight, 1);
    }
    drawText(page, margin + cellPadX, bottom + 7, sectionSize, label, true);
    y = bottom - 2;
    void top;
  }

  function drawDataRow(cells: string[]) {
    const bottom = y - rowHeight;
    if (borders) {
      let x = margin;
      for (let i = 0; i < colCount; i++) {
        const w = colWidths[i] ?? 0;
        drawRect(page, x, bottom, w, rowHeight);
        x += w;
      }
    }

    let x = margin;
    for (let i = 0; i < colCount; i++) {
      drawText(
        page,
        x + cellPadX,
        bottom + 5,
        bodySize,
        truncate(cells[i] ?? "", maxCharsByCol[i] ?? 12),
      );
      x += colWidths[i] ?? 0;
    }
    y = bottom;
  }

  startPage(true);

  for (const item of items) {
    if (y < margin + neededHeight(item) + 24) {
      pages.push(page);
      startPage(false);
    }

    if (item.kind === "section") {
      drawSectionRow(item.label);
    } else if (item.kind === "header") {
      drawHeaderRow();
    } else {
      drawDataRow(item.cells);
    }
  }

  pages.push(page);
  return pages.map((lines) => `${lines.join("\n")}\n`);
}

export function buildSimpleTablePdf(opts: PdfTableOptions): Uint8Array {
  const pageWidth = 612;
  const pageHeight = 792;
  const streams = buildPageStreams(opts);

  const objectBodies: string[] = [];
  objectBodies.push("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n");

  const pageObjNums: number[] = [];
  let next = 5;
  for (const stream of streams) {
    const contentNum = next++;
    const pageNum = next++;
    pageObjNums.push(pageNum);
    objectBodies.push(
      `${contentNum} 0 obj<< /Length ${Buffer.byteLength(stream, "utf8")} >>stream\n${stream}endstream\nendobj\n`,
    );
    objectBodies.push(
      `${pageNum} 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${contentNum} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>endobj\n`,
    );
  }

  const kids = pageObjNums.map((n) => `${n} 0 R`).join(" ");
  objectBodies.splice(
    1,
    0,
    `2 0 obj<< /Type /Pages /Kids [${kids}] /Count ${pageObjNums.length} >>endobj\n`,
    "3 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n",
    "4 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>endobj\n",
  );

  const parts = ["%PDF-1.4\n"];
  const offsets = [0];
  let length = Buffer.byteLength(parts[0]!, "utf8");
  for (const body of objectBodies) {
    offsets.push(length);
    parts.push(body);
    length += Buffer.byteLength(body, "utf8");
  }

  const objectCount = objectBodies.length + 1;
  let xref = `xref\n0 ${objectCount}\n`;
  xref += "0000000000 65535 f \n";
  for (let i = 1; i < objectCount; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer<< /Size ${objectCount} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`;
  parts.push(xref);

  return new TextEncoder().encode(parts.join(""));
}
