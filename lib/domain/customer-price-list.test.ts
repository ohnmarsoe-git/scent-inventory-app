import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildCustomerDecantRows,
  buildCustomerFullRows,
  customerDecantCsv,
  customerFullCsv,
  inferScentGender,
} from "./customer-price-list.ts";
import { exportCustomerPriceList } from "./customer-price-list-export.ts";

describe("customer price list export", () => {
  it("infers women vs men markers from scent names", () => {
    assert.equal(inferScentGender("Armaf — CDN EDP (W)"), "women");
    assert.equal(inferScentGender("Nautica — Voyage Sport (M)"), "men");
    assert.equal(inferScentGender("CK — Reflection (U)"), "unisex");
    assert.equal(inferScentGender("CK — In 2U For Her EDT"), "women");
    assert.equal(inferScentGender("Brand — Unknown"), "unisex");
  });

  it("prefers stored perfume gender over name markers", () => {
    const rows = buildCustomerDecantRows(
      [
        {
          id: "p1",
          label: "Brand — Looks Women (W)",
          costPerMl: 500,
          quantityMl: 40,
          bottleSizeMl: 100,
          sellChannel: "DECANT",
          gender: "MEN",
        },
      ],
      { "p1:10": 20000 },
    );
    assert.equal(rows[0]?.gender, "men");
  });

  it("orders Women before Unisex before Men", () => {
    const rows = buildCustomerDecantRows(
      [
        {
          id: "m1",
          label: "Versace — Eros Energy (M)",
          costPerMl: 1000,
          quantityMl: 40,
          bottleSizeMl: 100,
          sellChannel: "DECANT",
        },
        {
          id: "w1",
          label: "YSL — Libre (W)",
          costPerMl: 1000,
          quantityMl: 40,
          bottleSizeMl: 90,
          sellChannel: "DECANT",
        },
        {
          id: "u1",
          label: "CK — Reflection (U)",
          costPerMl: 800,
          quantityMl: 40,
          bottleSizeMl: 100,
          sellChannel: "DECANT",
        },
      ],
      {
        "m1:10": 40000,
        "w1:10": 65000,
        "u1:10": 24000,
      },
    );

    assert.deepEqual(
      rows.map((r) => r.gender),
      ["women", "unisex", "men"],
    );

    const csv = customerDecantCsv(rows);
    const womenAt = csv.indexOf("Women");
    const unisexAt = csv.indexOf("Unisex");
    const menAt = csv.indexOf("Men");
    assert.ok(womenAt >= 0 && unisexAt > womenAt && menAt > unisexAt);
    assert.ok(!csv.toLowerCase().includes("margin"));
    assert.ok(!csv.includes("%"));
  });

  it("builds decant rows with sell prices only (no margin %)", () => {
    const rows = buildCustomerDecantRows(
      [
        {
          id: "p1",
          label: "YSL — Libre",
          costPerMl: 1000,
          quantityMl: 50,
          bottleSizeMl: 90,
          sellChannel: "DECANT",
        },
        {
          id: "p2",
          label: "Hidden — Empty Both",
          costPerMl: 800,
          quantityMl: 0,
          bottleSizeMl: 100,
          sellChannel: "BOTH",
        },
      ],
      {
        "p1:10": 25000,
        "p1:5": 15000,
      },
    );

    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.scent, "YSL — Libre");
    assert.equal(rows[0]?.prices[5], 15000);
    assert.equal(rows[0]?.prices[10], 25000);
  });

  it("builds sealed rows without margin columns", () => {
    const rows = buildCustomerFullRows(
      [
        {
          id: "p1",
          label: "Custom — Bottle (W)",
          costPerMl: 2000,
          quantityMl: 100,
          bottleSizeMl: 100,
          sellChannel: "SEALED",
        },
      ],
      { "p1:100": 180000 },
    );

    assert.ok(rows.some((r) => r.sizeMl === 100 && r.price === 180000));
    assert.equal(rows[0]?.gender, "women");
    const csv = customerFullCsv(rows);
    assert.ok(csv.includes("Women"));
    assert.ok(csv.includes("Price (MMK)"));
    assert.ok(!csv.toLowerCase().includes("margin"));
    assert.ok(!csv.includes("%"));
  });

  it("exports pdf bytes with a pdf header", () => {
    const exported = exportCustomerPriceList({
      tab: "decant",
      format: "pdf",
      asOf: new Date(2026, 11, 1),
      savedPrices: {
        "w1:10": 20000,
        "m1:10": 18000,
      },
      perfumes: [
        {
          id: "w1",
          label: "Brand — Floral (W)",
          costPerMl: 500,
          quantityMl: 30,
          bottleSizeMl: 100,
          sellChannel: "DECANT",
        },
        {
          id: "m1",
          label: "Brand — Woody (M)",
          costPerMl: 500,
          quantityMl: 30,
          bottleSizeMl: 100,
          sellChannel: "DECANT",
        },
      ],
    });

    assert.equal(exported.contentType, "application/pdf");
    assert.ok(exported.filename.endsWith(".pdf"));
    const body = exported.body as Uint8Array;
    const head = new TextDecoder().decode(body.slice(0, 8));
    assert.equal(head.startsWith("%PDF"), true);
    const text = new TextDecoder().decode(body);
    assert.ok(text.includes("Women"));
    assert.ok(text.includes("Men"));
    assert.ok(text.includes("Valid 2026-12-01 to 2026-12-08"));
    assert.ok(text.includes("/Im1"));
    assert.ok(text.includes("DCTDecode"));
    assert.ok(text.includes("/GS1 gs"));
    assert.ok(text.includes("/ExtGState"));
  });

  it("exports excel html with logo and 7-day validity", () => {
    const exported = exportCustomerPriceList({
      tab: "decant",
      format: "csv",
      asOf: new Date(2026, 11, 4),
      savedPrices: { "w1:10": 20000 },
      perfumes: [
        {
          id: "w1",
          label: "Brand — Floral (W)",
          costPerMl: 500,
          quantityMl: 30,
          bottleSizeMl: 100,
          sellChannel: "DECANT",
        },
      ],
    });

    assert.equal(
      exported.contentType,
      "application/vnd.ms-excel; charset=utf-8",
    );
    assert.ok(exported.filename.endsWith(".xls"));
    const body = exported.body as string;
    assert.ok(body.includes("Scent Syntax"));
    assert.ok(body.includes("Valid 2026-12-04 to 2026-12-11 (7 days)"));
    assert.ok(body.includes("data:image/png;base64,"));
    assert.ok(body.includes("Brand - Floral (W)"));
    assert.ok(!body.includes("\u2014"));
  });
});
