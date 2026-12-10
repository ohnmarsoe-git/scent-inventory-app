import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CSV_UTF8_BOM, exportSafeText, parseCsv, toCsv } from "./csv.ts";

describe("csv", () => {
  it("round-trips simple rows", () => {
    const csv = toCsv(["name", "qty"], [
      ["Chanel", 2],
      ['Dior, "EDP"', 1],
    ]);
    assert.ok(csv.startsWith(CSV_UTF8_BOM));
    const parsed = parseCsv(csv);
    assert.deepEqual(parsed.headers, ["name", "qty"]);
    assert.equal(parsed.rows.length, 2);
    assert.deepEqual(parsed.rows[0], { name: "Chanel", qty: "2" });
    assert.ok(parsed.rows[1]?.name.includes("Dior"));
  });

  it("writes ASCII dashes so Mac spreadsheets do not mojibake", () => {
    const csv = toCsv(["scent"], [["Armani — Power of You"]]);
    assert.ok(csv.includes("Armani - Power of You"));
    assert.ok(!csv.includes("\u2014"));
  });

  it("exportSafeText flattens fancy punctuation", () => {
    assert.equal(exportSafeText("YSL — Libre"), "YSL - Libre");
    assert.equal(exportSafeText("Idôle"), "Idôle");
  });

  it("skips blank lines", () => {
    const parsed = parseCsv("name\n\nA\n\n");
    assert.deepEqual(parsed.rows, [{ name: "A" }]);
  });
});
