import { estimatePlanCost } from "../data/pricing.js";
import type { ArchitecturePlan } from "../types/index.js";

export function savings(change: string, before: number, after: number, check: string) {
  const cents = Math.round(before * 100) - Math.round(after * 100);
  return { change, beforeUsd: before, afterUsd: after, monthlySavingsUsd: cents / 100,
    annualSavingsUsd: cents * 12 / 100, savingsPercent: Math.round(cents / before * 100) / 100, check };
}

// Price each change against the original plan. Never stack independent estimates.
export function optimizePlan(plan: ArchitecturePlan) {
  const cost = estimatePlanCost(plan);
  const opportunities: ReturnType<typeof savings>[] = [];
  const report = { cost, opportunities };
  if (!cost || plan.meta.platform !== "aws" || plan.deployment?.runtime === "static") return report;
  function compare(change: string, candidate: ArchitecturePlan, check: string) {
    const next = estimatePlanCost(candidate);
    if (cost && next && next.total < cost.total)
      opportunities.push(savings(change, cost.total, next.total, check));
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
