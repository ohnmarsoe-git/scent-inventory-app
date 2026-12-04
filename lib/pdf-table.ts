/**
 * Minimal single-font PDF table builder (no extra deps).
 * Helvetica — fine for scent labels and MMK amounts.
 * Supports bordered cells, section/group header rows, and optional JPEG logo.
 */

export type PdfTableSection = {
  label: string;
  rows: string[][];
};

export type PdfJpegLogo = {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
};

type PdfTableOptions = {
  title: string;
  subtitle?: string;
  /** Extra line under subtitle (e.g. validity window). */
  validityLine?: string;
  headers: string[];
  /** Flat rows when sections are not used. */
  rows?: string[][];
  /** Grouped rows (Women / Men / …). Preferred for customer price lists. */
  sections?: PdfTableSection[];
  /** Column widths as fractions of content width; must sum ~1. */
  colFractions?: number[];
  /** Draw a full grid around header + data cells. */
  borders?: boolean;
  /** Optional JPEG logo drawn on the first page header. */
  logo?: PdfJpegLogo;
  /**
   * Faint centered logo watermark on every page (reuses `logo`).
   * Opacity is 0–1; default 0.08 when true.
   */
  watermark?: boolean | { opacity?: number };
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

function drawJpeg(
  lines: string[],
  x: number,
  y: number,
  displayW: number,
  displayH: number,
) {
  lines.push("q");
  lines.push(
    `${displayW.toFixed(2)} 0 0 ${displayH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm`,
  );
  lines.push("/Im1 Do");
  lines.push("Q");
}

function drawWatermarkLogo(
  lines: string[],
  pageWidth: number,
  pageHeight: number,
) {
  const size = 300;
  const x = (pageWidth - size) / 2;
  const y = (pageHeight - size) / 2;
  lines.push("q");
  lines.push("/GS1 gs");
  lines.push(
    `${size.toFixed(2)} 0 0 ${size.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm`,
  );
  lines.push("/Im1 Do");
  lines.push("Q");
}

/** Read width/height from a baseline/progressive JPEG. */
export function readJpegSize(bytes: Uint8Array): {
  width: number;
  height: number;
} {
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = bytes[i + 1]!;
    if (marker === 0xd8 || marker === 0xd9) {
      i += 2;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const segLen = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      const height = (bytes[i + 5]! << 8) | bytes[i + 6]!;
      const width = (bytes[i + 7]! << 8) | bytes[i + 8]!;
      return { width, height };
    }
    i += 2 + segLen;
  }
  throw new Error("JPEG SOF marker not found");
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
  const logoDisplay = 48;
  const borders = opts.borders !== false;
  const maxCharsByCol = colWidths.map((w) => Math.max(6, Math.floor(w / 5.1)));
  const cellPadX = 4;
  const hasLogo = Boolean(opts.logo);
  const hasWatermark = Boolean(opts.watermark) && hasLogo;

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

  function startPage(isFirst: boolean) {
    page = [];
    // Watermark first so table content paints above it.
    if (hasWatermark) {
      drawWatermarkLogo(page, pageWidth, pageHeight);
    }
    y = pageHeight - margin;
    if (isFirst && hasLogo) {
      drawJpeg(page, margin, y - logoDisplay, logoDisplay, logoDisplay);
      const textX = margin + logoDisplay + 10;
      drawText(page, textX, y - 18, titleSize, opts.title, true);
      y -= logoDisplay + 8;
    } else {
      drawText(page, margin, y - titleSize, titleSize, opts.title, true);
      y -= titleSize + 8;
    }
    if (isFirst && opts.subtitle) {
      drawText(page, margin, y - bodySize, bodySize, opts.subtitle);
      y -= bodySize + 6;
    }
    if (isFirst && opts.validityLine) {
      drawText(page, margin, y - bodySize, bodySize, opts.validityLine, true);
      y -= bodySize + 12;
    } else if (isFirst) {
      y -= 6;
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
    const bottom = y - sectionHeight;
    if (borders) {
      drawRect(page, margin, bottom, contentWidth, sectionHeight, 1);
    }
    drawText(page, margin + cellPadX, bottom + 7, sectionSize, label, true);
    y = bottom - 2;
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

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function buildSimpleTablePdf(opts: PdfTableOptions): Uint8Array {
  const pageWidth = 612;
  const pageHeight = 792;
  const streams = buildPageStreams(opts);
  const enc = new TextEncoder();
  const logo = opts.logo;

  type PdfObject = { bytes: Uint8Array };
  const objects: PdfObject[] = [];
  // Placeholder indexes; filled in order matching classic 1..N object numbers.
  objects.push({
    bytes: enc.encode("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"),
  });
  objects.push({ bytes: enc.encode("") }); // Pages — filled later
  objects.push({
    bytes: enc.encode(
      "3 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n",
    ),
  });
  objects.push({
    bytes: enc.encode(
      "4 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>endobj\n",
    ),
  });

  let imageObjNum: number | null = null;
  let extGStateObjNum: number | null = null;
  let next = 5;

  if (logo) {
    imageObjNum = next++;
    const header = enc.encode(
      `${imageObjNum} 0 obj<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.jpegBytes.length} >>stream\n`,
    );
    const footer = enc.encode("\nendstream\nendobj\n");
    objects.push({
      bytes: concatBytes([header, logo.jpegBytes, footer]),
    });
  }

  const watermarkOpt = opts.watermark;
  const watermarkOpacity =
    typeof watermarkOpt === "object" && watermarkOpt?.opacity != null
      ? Math.min(1, Math.max(0.02, watermarkOpt.opacity))
      : 0.08;
  if (logo && watermarkOpt) {
    extGStateObjNum = next++;
    objects.push({
      bytes: enc.encode(
        `${extGStateObjNum} 0 obj<< /Type /ExtGState /ca ${watermarkOpacity.toFixed(3)} /CA ${watermarkOpacity.toFixed(3)} >>endobj\n`,
      ),
    });
  }

  const pageObjNums: number[] = [];
  const xObjectResource =
    imageObjNum != null ? ` /XObject << /Im1 ${imageObjNum} 0 R >>` : "";
  const extGStateResource =
    extGStateObjNum != null
      ? ` /ExtGState << /GS1 ${extGStateObjNum} 0 R >>`
      : "";

  for (const stream of streams) {
    const contentNum = next++;
    const pageNum = next++;
    pageObjNums.push(pageNum);
    const streamBytes = enc.encode(stream);
    objects.push({
      bytes: concatBytes([
        enc.encode(
          `${contentNum} 0 obj<< /Length ${streamBytes.length} >>stream\n`,
        ),
        streamBytes,
        enc.encode("endstream\nendobj\n"),
      ]),
    });
    objects.push({
      bytes: enc.encode(
        `${pageNum} 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${contentNum} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xObjectResource}${extGStateResource} >> >>endobj\n`,
      ),
    });
  }

  const kids = pageObjNums.map((n) => `${n} 0 R`).join(" ");
  objects[1] = {
    bytes: enc.encode(
      `2 0 obj<< /Type /Pages /Kids [${kids}] /Count ${pageObjNums.length} >>endobj\n`,
    ),
  };

  const parts: Uint8Array[] = [enc.encode("%PDF-1.4\n")];
  const offsets = [0];
  let length = parts[0]!.length;
  for (const obj of objects) {
    offsets.push(length);
    parts.push(obj.bytes);
    length += obj.bytes.length;
  }

  const objectCount = objects.length + 1;
  let xref = `xref\n0 ${objectCount}\n`;
  xref += "0000000000 65535 f \n";
  for (let i = 1; i < objectCount; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer<< /Size ${objectCount} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`;
  parts.push(enc.encode(xref));

  return concatBytes(parts);
}
