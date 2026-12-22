import { optimizePlan, savings } from "./optimize.js";
import { estimatePlanCost } from "../data/pricing.js";
import { analyzeFiles, previewPlan } from "../tools/analyze-project.js";
import { readSmallFile } from "../tools/read-small.js";

export const properties = {
  dau: { type: "integer", minimum: 0, maximum: 1000000000, default: 500 },
  budget: { type: "number", minimum: 0, description: "Monthly infrastructure budget in USD" },
  revenue: { type: "number", minimum: 0, description: "Monthly revenue in USD" },
  aiCost: { type: "number", minimum: 0, description: "Monthly AI spend in USD" },
  platform: { type: "string", enum: ["aws", "gcp", "auto"], default: "auto" },
  database: { type: "string", enum: ["none", "required", "auto"], default: "auto" },
};
export function options(args: Record<string, unknown>) {
  for (const key of Object.keys(args)) if (!Object.hasOwn(properties, key)) throw Error("Unknown agent option.");
  const { dau = 500, platform = "auto", database = "auto" } = args;
  if (typeof dau !== "number" || !Number.isSafeInteger(dau) || dau < 0 || dau > 1e9)
    throw Error("DAU must be an integer from 0 to 1000000000.");
  if (platform !== "aws" && platform !== "gcp" && platform !== "auto") throw Error("Expected aws, gcp or auto.");
  if (database !== "none" && database !== "required" && database !== "auto") throw Error("Expected required, none or auto.");
  function usd(key: string) {
    const value = args[key];
    if (value === undefined) return null;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1e12)
      throw Error("Amounts must be non-negative USD values up to 1 trillion.");
    return Math.round(value * 100) / 100;
  }
  return { dau, platform, database, budget: usd("budget"), revenue: usd("revenue"), aiCost: usd("aiCost") };
}

export type Reader = (file: string) => Promise<string | null>;
export const round = (value: number) => Math.round(value * 100) / 100;

export async function analyzeAgent(args: Record<string, unknown>, read: Reader = readSmallFile) {
  const config = options(args);
  const { dau, budget, aiCost, revenue } = config;
  const cache = new Map<string, string | null>();
  const cached: Reader = async name => {
    if (!cache.has(name)) cache.set(name, await read(name));
    return cache.get(name)!;
  };
  const project = await analyzeFiles(cached, { dau });
  // Do not remove a detected database merely to get a cheaper estimate.
  const database = config.database === "auto" ? project.detected.database.length ? "required" : "none" : config.database;
  function scenario(input: typeof project) {
    const candidates = input.scenarios.filter(s => s.database === database && s.monthlyUsd !== null)
      .sort((a,b) => a.monthlyUsd! - b.monthlyUsd!);
    const selected = candidates.find(s => config.platform === "auto" || s.platform === config.platform) ?? null;
    const monthlyUsd = selected?.monthlyUsd ?? null;
    const status = monthlyUsd === null ? "unknown" : budget === null ? "no_budget" : monthlyUsd > budget ? "over" : "within";
    return { dau: input.dau, selected, cheapest: candidates[0] ?? null, monthlyUsd, status };
  }
  const current = scenario(project);
  const opportunities: ReturnType<typeof savings>[] = [];
  const { selected, monthlyUsd, cheapest } = current;
  if (selected && monthlyUsd !== null && project.runtime !== "undecided") {
    const plan = previewPlan(selected.platform, project.runtime, selected.database, dau);
    opportunities.push(...optimizePlan(plan).opportunities);
    const signals = project.detected;
    if (project.runtime === "server" && database === "none" && signals.frameworks.includes("next") &&
        signals.frameworks.every(f => ["next", "react"].includes(f)) &&
        ![signals.database, signals.cache, signals.auth, signals.storage, signals.ai].some(s => s.length)) {
      const target = estimatePlanCost(previewPlan(selected.platform, "static", "none", dau));
      if (target && target.total < monthlyUsd)
        opportunities.push(savings("Next.js server → static export (" + selected.platform + ")", monthlyUsd, target.total,
          "Only if no SSR, server actions or API routes are needed. Build with output: 'export' and verify all routes, images and hosting costs."));
    }
    if (cheapest && cheapest.monthlyUsd !== null && cheapest.monthlyUsd < monthlyUsd &&
        cheapest.cache === selected.cache && project.runtime === "static")
      opportunities.push(savings("Static storage " + selected.platform + " → " + cheapest.platform, monthlyUsd, cheapest.monthlyUsd,
        "Compare request, egress, CDN and migration costs before switching providers. Storage only."));
    opportunities.sort((a,b) => b.monthlySavingsUsd - a.monthlySavingsUsd);
  }
  const traffic = [];
  for (const factor of [2, 5, 10]) {
    traffic.push({ factor, ...scenario(await analyzeFiles(cached, { dau: dau * factor })) });
  }
  const total = current.monthlyUsd === null || aiCost === null ? null : round(current.monthlyUsd + aiCost);
  const profit = total === null || revenue === null ? null : round(revenue - total);
  const alerts: string[] = [];
  if (current.status === "over") alerts.push("over_budget");
  if (current.status === "unknown") alerts.push("estimate_unavailable");
  if (profit !== null && profit < 0) alerts.push("negative_margin");
  return {
    ...current, database, budget, alerts, traffic, opportunities,
    economics: { revenue, aiCost, totalUsd: total, profitUsd: profit,
      marginPercent: profit === null || !revenue ? null : round(profit / revenue * 100) },
    runtime: project.runtime, reason: project.reason, detected: project.detected,
    candidates: project.scenarios, assumptions: project.assumptions, limits: project.limits,
  };
}
export type Analysis = Awaited<ReturnType<typeof analyzeAgent>>;
