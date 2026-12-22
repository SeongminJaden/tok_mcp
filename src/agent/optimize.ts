import { evaluateSavings, overage, usdAmount, type DecisionOptions } from "./decision.js";
import { estimatePlanCost } from "../data/pricing.js";
import type { ArchitecturePlan } from "../types/index.js";

export function savings(change: string, before: number, after: number, check: string, options: DecisionOptions = {}) {
  const cents = Math.round(before * 100) - Math.round(after * 100);
  return { ...evaluateSavings(after, cents, options), change, beforeUsd: before, afterUsd: after, monthlySavingsUsd: cents / 100,
    annualSavingsUsd: cents * 12 / 100, savingsPercent: Math.round(cents / before * 100) / 100, check,
    extraTask: null as { monthlyUsd: number; monthlySavingsUsd: number } | null };
}

// Price each change against the original plan. Never stack independent estimates.
export function optimizePlan(plan: ArchitecturePlan, options: DecisionOptions = {}) {
  const budget = usdAmount(options.budget);
  usdAmount(options.migrationCost);
  const cost = estimatePlanCost(plan);
  const opportunities: ReturnType<typeof savings>[] = [];
  const report = { cost, opportunities, ...(budget === null ? {} : { overBudgetUsd: overage(cost?.total ?? null, budget) }) };
  if (!cost || plan.meta.platform !== "aws" || plan.deployment?.runtime === "static") return report;
  function compare(change: string, candidate: ArchitecturePlan, check: string) {
    const next = estimatePlanCost(candidate);
    if (!cost || !next || next.total >= cost.total) return;
    const row = savings(change, cost.total, next.total, check, options);
    const task = candidate.compute;
    if (task && task !== plan.compute && task.minInstances < task.maxInstances) {
      const scaled = estimatePlanCost({ ...candidate, compute: { ...task, minInstances: task.minInstances + 1 } });
      if (scaled) row.extraTask = { monthlyUsd: scaled.total,
        monthlySavingsUsd: (Math.round(cost.total * 100) - Math.round(scaled.total * 100)) / 100 };
    }
    opportunities.push(row);
  }
  const { compute, database } = plan;
  // Linux Fargate CPU/memory pairs, keeping RAM and the minimum task count.
  // https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-cpu-memory-error.html
  if (compute) {
    const cpu = compute.cpu === "0.5vCPU" && /^[12]Gi?B$/.test(compute.memory) ? "0.25vCPU"
      : compute.cpu === "1vCPU" && /^[234]Gi?B$/.test(compute.memory) ? "0.5vCPU" : null;
    if (cpu) compare("Fargate " + compute.cpu + " → " + cpu,
      { ...plan, compute: { ...compute, cpu } },
      "Linux only. Verify peak CPU, throttling, p95 latency and autoscaling under load. Extra tasks can erase savings.");
  }
  if (compute?.cpuArch === "x86_64") {
    compare("Fargate x86_64 → arm64", { ...plan, compute: { ...compute, cpuArch: "arm64" } },
      "Verify Linux ARM64 images and native modules, then load-test latency at the same task count.");
  }
  if (database && plan.deployment?.database !== "none") {
    const { primary, cache } = database;
    if (primary.instance.startsWith("db.t3.")) {
      const instance = primary.instance.replace("db.t3.", "db.t4g.");
      compare("RDS " + primary.instance + " → " + instance,
        { ...plan, database: { ...database, primary: { ...primary, instance } } },
        "Check PostgreSQL version support, CPU credits, peak latency and the maintenance window.");
    }
    if (cache?.instance === "cache.t4g.medium" || cache?.instance === "cache.t4g.small") {
      const instance = cache.instance === "cache.t4g.medium" ? "cache.t4g.small" : "cache.t4g.micro";
      compare("Redis " + cache.instance + " → " + instance,
        { ...plan, database: { ...database, cache: { ...cache, instance } } },
        "Only downsize if peak memory fits with headroom. Test eviction rate, CPU and p95 latency under peak load.");
    }
  }
  opportunities.sort((a,b) => b.monthlySavingsUsd - a.monthlySavingsUsd);
  return report;
}
