import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  leftMlHealth,
  leftMlOverrideFor,
  leftMlQuote,
  parseLeftMlPricing,
  priceAtMargin,
  splitBottleStock,
} from "./left-ml-pricing.ts";

const choices = [
  { id: "box", name: "Box", unitCost: 800 },
  { id: "wrap", name: "Bubble Warp", unitCost: 100 },
  { id: "labour", name: "Labour Hrs", unitCost: 1000 },
  { id: "syringe", name: "Syringe", unitCost: 600 },
];

describe("left ml pricing", () => {
  it("defaults to box, bubble wrap, and labour", () => {
    const pricing = parseLeftMlPricing(null, choices);
    assert.deepEqual(pricing.items, { box: 1, wrap: 1, labour: 1 });
    assert.equal(pricing.marginPercent, 25);
  });

  it("builds cost from liquid, extras, and bottle charge", () => {
    const quote = leftMlQuote({
      costPerMl: 2000,
      ml: 15,
      choices,
      items: { box: 1, wrap: 1, labour: 2 },
      bottleCharge: 5000,
      marginPercent: 25,
    });
    assert.equal(quote.cost, 30000 + 2900 + 5000);
    assert.equal(leftMlHealth(quote.suggested, quote.cost), "ok");
  });

  it("keeps suggested prices inside the 20–25% band", () => {
    for (const cost of [5000, 12345, 37900, 150000]) {
      for (const margin of [20, 22, 25]) {
        assert.equal(leftMlHealth(priceAtMargin(cost, margin), cost), "ok");
      }
    }
    assert.equal(priceAtMargin(80000, 20), 100000);
    assert.equal(leftMlHealth(90000, 80000), "low");
    assert.equal(leftMlHealth(120000, 80000), "high");
  });

  it("uses only the opened bottle when several bottles are in stock", () => {
    assert.deepEqual(splitBottleStock(180, 100), { leftMl: 80, fullBottles: 1, bottleMl: 100 });
    assert.deepEqual(splitBottleStock(160, 100), { leftMl: 60, fullBottles: 1, bottleMl: 100 });
    assert.deepEqual(splitBottleStock(200, 100), { leftMl: 100, fullBottles: 1, bottleMl: 100 });
    assert.deepEqual(splitBottleStock(100, 100), { leftMl: 100, fullBottles: 0, bottleMl: 100 });
    assert.deepEqual(splitBottleStock(35.5, 100), { leftMl: 35.5, fullBottles: 0, bottleMl: 100 });
    assert.equal(splitBottleStock(180, 0).leftMl, 180);
    assert.equal(splitBottleStock(0.3, 0.1).leftMl, 0.1);
  });

  it("drops an edited price when stock changes", () => {
    const pricing = parseLeftMlPricing(
      { items: {}, marginPercent: 40, overrides: { a: { ml: 15, price: 50000 } } },
      choices,
    );
    assert.equal(pricing.marginPercent, 25);
    assert.equal(leftMlOverrideFor(pricing, "a", 15), 50000);
    assert.equal(leftMlOverrideFor(pricing, "a", 12), null);
  });
});
