import { describe, expect, it } from "vitest";
import type { AdapterUsageCheckpoint } from "@paperclipai/adapter-utils";
import { priceNineRouterReceipt } from "./nine-router-pricing.js";

const receipt: AdapterUsageCheckpoint = {
  complete: true,
  usageBasis: "per_run",
  provider: "9router",
  biller: "9router",
  billingType: "metered_api",
  model: "9router/Employee",
  costUsd: 0,
  costStatus: "unpriced",
  usage: { inputTokens: 1_000_000, cachedInputTokens: 1_000_000, outputTokens: 1_000_000 },
};

describe("complete 9router/Employee receipt pricing", () => {
  it("prices token counters with the AUT-1479 rate card and labels provenance as estimated", () => {
    const priced = priceNineRouterReceipt(receipt);
    expect(priced.costUsdExact).toBe("0.422800000");
    expect(priced.costStatus).toBe("estimated");
    expect(priced.pricingProvenance).toMatchObject({
      source: "rate_card",
      version: "9router-employee-2026-12-20",
      inputCentsPerMillion: "14",
      cachedInputCentsPerMillion: "0.28",
      cacheWriteCentsPerMillion: "14",
      outputCentsPerMillion: "28",
    });
    expect(receipt.costUsdExact).toBeUndefined();
  });
  it("separates cache writes and keeps reasoning inside output", () => {
    const priced = priceNineRouterReceipt({
      ...receipt,
      usage: { inputTokens: 100, cachedInputTokens: 10, cacheWriteTokens: 40, outputTokens: 5 },
    });
    expect(priced.costUsdExact).toBe("0.000015428");
  });
  it.each([
    { complete: false },
    { billingType: "unknown" },
    { billingType: "subscription_included" },
    { provider: "unknown" },
    { biller: "openrouter" },
    { model: "9router/Other" },
    { usageBasis: "session_cumulative" },
    { costUsd: 0.12 },
    { costUsd: null, costUsdExact: "0.12" },
    { cacheAdjustedCostUsd: 0.12 },
    { pricingContext: { serviceTier: "priority" } },
    { usageByModel: [{ model: "9router/Employee", usage: { inputTokens: 1, outputTokens: 1 }, costUsd: 1 }] },
    { usage: undefined },
    { usage: { inputTokens: 1, outputTokens: 1, cacheWriteTokens: 2 } },
  ] as Partial<AdapterUsageCheckpoint>[])("preserves incomplete, incompatible or already priced receipts: %j", (override) => {
    const original = { ...receipt, ...override };
    expect(priceNineRouterReceipt(original)).toBe(original);
  });
});
