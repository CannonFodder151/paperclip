import { centsToUsd, unitsToCents, usdToUnits } from "@paperclipai/shared";
import type { AdapterUsageCheckpoint } from "@paperclipai/adapter-utils";

// CFO rate card from AUT-1479. 9router/Employee routes through
// Master-Combo-Paid to ds/deepseek-v4.1-flash; OpenCode reports cost 0 for it.
// Rates are USD per million tokens: input, cached input, cache write, output.
// OpenCode reports reasoning inside outputTokens and cache writes inside
// inputTokens, so reasoning bills as output and cache writes at input rate.
const VERSION = "9router-employee-2026-12-20";
const RATES = ["0.14", "0.0028", "0.14", "0.28"] as const;

/** A complete token receipt receives an explicit estimate, never an invoice claim. */
export function priceNineRouterReceipt(receipt: AdapterUsageCheckpoint): AdapterUsageCheckpoint {
  if (
    !receipt.complete ||
    receipt.usageBasis !== "per_run" ||
    receipt.provider !== "9router" ||
    receipt.biller !== "9router" ||
    !["api", "metered_api"].includes(receipt.billingType ?? "") ||
    receipt.model !== "9router/Employee" ||
    receipt.usageByModel?.length ||
    (receipt.costUsd != null && receipt.costUsd !== 0) ||
    receipt.costUsdExact != null ||
    receipt.cacheAdjustedCostUsd != null ||
    (receipt.pricingContext?.serviceTier && !["standard", "default"].includes(receipt.pricingContext.serviceTier))
  )
    return receipt;
  const usage = receipt.usage;
  if (!usage) return receipt;
  const counts = [
    usage.inputTokens - (usage.cacheWriteTokens ?? 0),
    usage.cachedInputTokens ?? 0,
    usage.cacheWriteTokens ?? 0,
    usage.outputTokens,
  ];
  if (counts.some((count) => !Number.isSafeInteger(count) || count < 0)) return receipt;
  const numerator = counts.reduce(
    (total, count, index) => total + BigInt(count) * usdToUnits(RATES[index]),
    0n,
  );
  const costCents = unitsToCents((numerator + 500_000n) / 1_000_000n);
  return {
    ...receipt,
    costUsdExact: centsToUsd(costCents),
    costStatus: "estimated",
    pricingProvenance: {
      source: "rate_card",
      version: VERSION,
      evidence:
        "CFO AUT-1479 rate card: 9router/Employee -> Master-Combo-Paid -> ds/deepseek-v4.1-flash; reasoning billed as output; cache writes reported inside input; OpenCode reports zero cost; not an invoice",
      inputCentsPerMillion: "14",
      cachedInputCentsPerMillion: "0.28",
      cacheWriteCentsPerMillion: "14",
      outputCentsPerMillion: "28",
      serviceTier: "standard",
    },
  };
}
