export const decisionProperties = {
  budget: { type: "number", minimum: 0, maximum: 1e12, description: "Monthly infrastructure budget in USD" },
  migrationCost: { type: "number", minimum: 0, maximum: 1e12,
    description: "One-time USD cost applied separately to each alternative, excluded from the recurring budget" },
};

export type DecisionOptions = { budget?: number; migrationCost?: number };

export function usdAmount(value: unknown) {
  if (value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1e12)
    throw Error("Amounts must be non-negative USD values up to 1 trillion.");
  return Math.round(value * 100) / 100;
}

export function overage(monthly: number | null, budget: number | null) {
  return monthly === null || budget === null ? null :
    Math.max(0, Math.round(monthly * 100) - Math.round(budget * 100)) / 100;
}

export function evaluateSavings(after: number, savedCents: number, options: DecisionOptions) {
  const budget = usdAmount(options.budget);
  const migrationCost = usdAmount(options.migrationCost);
  const upfront = migrationCost === null ? null : Math.round(migrationCost * 100);
  return {
    remainingOverBudgetUsd: overage(after, budget),
    migrationCostUsd: migrationCost,
    paybackMonths: upfront === null ? null : Math.ceil(upfront / savedCents),
    firstYearNetSavingsUsd: upfront === null ? null : (savedCents * 12 - upfront) / 100,
  };
}
