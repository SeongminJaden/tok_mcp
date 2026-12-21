import { dashboard } from "./dashboard.js";
import { setTimeout as wait } from "node:timers/promises";
import { analyzeAgent, options, round } from "./analyze.js";
import { revision, atCommit } from "./git.js";
import { history, monday, sample, weeks } from "./history.js";

const usage = `Tok Agent · local deployment cost review
  tok-agent [--dau 500] [--platform auto|aws|gcp] [--database auto|none|required]
            [--budget USD] [--revenue USD --ai-cost USD] [--base REF] [--head REF]
            [--record] [--watch SECONDS] [--json | --html] [--fail-on-budget]
  tok-agent history|weekly [--json]

Read the current Node project or a local Git commit. No requests to Tok or AI providers.
Watch records snapshots until Ctrl+C. Weeks start Monday in Korea. Estimates are not bills.`;

function parse(argv: string[]) {
  const args: Record<string, unknown> = {};
  const flags = new Set<string>();
  let base: string | undefined, head: string | undefined, watch = 0;
  for (let i=0; i<argv.length; i++) {
    const key = argv[i];
    if (flags.has(key)) throw Error(usage);
    flags.add(key);
    if (["--html","--json","--record","--fail-on-budget"].includes(key)) continue;
    const value = argv[++i];
    if (!value || value.startsWith("--")) throw Error(usage);
    if (key === "--base") base = value;
    else if (key === "--head") head = value;
    else if (key === "--platform" || key === "--database") args[key.slice(2)] = value;
    else if (key === "--watch" && /^\d+$/.test(value) && +value >= 1 && +value <= 86400) watch = +value;
    else if (["--budget","--dau","--revenue","--ai-cost"].includes(key) && /^\d+(\.\d+)?$/.test(value))
      args[key === "--ai-cost" ? "aiCost" : key.slice(2)] = Number(value);
    else throw Error(usage);
  }
  if (flags.has("--html") && (watch || flags.has("--json") || base)) throw Error(usage);
  if (watch && flags.has("--fail-on-budget")) throw Error(usage);
  if (flags.has("--fail-on-budget") && args.budget === undefined) throw Error("--fail-on-budget requires --budget.");
  options(args);
  return { args, base, head, watch, flags };
}

async function review({args,base,head}: ReturnType<typeof parse>) {
  const sha = head ? await revision(head) : null;
  const current = await analyzeAgent(args, sha ? atCommit(sha) : undefined);
  if (!base) return { ...current, head: sha, comparison: null };
  const before = await revision(base);
  const prior = await analyzeAgent(args, atCommit(before));
  const delta = current.monthlyUsd === null || prior.monthlyUsd === null ? null : round(current.monthlyUsd - prior.monthlyUsd);
  return { ...current, head: sha, comparison: { base: before, before: prior.selected, previousRuntime: prior.runtime,
    previousDatabase: prior.database, deltaUsd: delta } };
}

function display(result: Awaited<ReturnType<typeof review>>, json: boolean) {
  if (json) return console.log(JSON.stringify(result));
  const usd = (n: number | null) => n === null ? "—" : "$" + n.toFixed(2);
  const { selected, cheapest, comparison, economics, alerts } = result;
  console.log("Tok Agent ·", result.head?.slice(0,10) ?? "working tree", "·", result.runtime, "· DAU", result.dau);
  console.log("Monthly estimate", usd(result.monthlyUsd), selected?.platform ?? "unpriced", "· DB", result.database,
    "· Budget", usd(result.budget), result.status);
  if (cheapest) console.log("Lowest priced candidate", cheapest.platform, usd(cheapest.monthlyUsd));
  if (comparison) console.log("Base", comparison.base.slice(0,10), comparison.before?.platform ?? "—",
    usd(comparison.before?.monthlyUsd ?? null), "→", usd(result.monthlyUsd), "· Δ", usd(comparison.deltaUsd));
  if (alerts.length) console.log("⚠", alerts.join(", "));
  console.table([result, ...result.traffic].map(row => ({ DAU: row.dau, platform: row.selected?.platform ?? "—",
    compute: row.selected?.compute ?? "—", USD: usd(row.monthlyUsd), budget: row.status })));
  if (economics.profitUsd !== null) console.log("Monthly contribution after AI and infrastructure", usd(economics.profitUsd),
    economics.marginPercent === null ? "" : economics.marginPercent + "%");
  console.log(result.reason, result.assumptions, result.limits);
}

export async function runAgent(argv: string[]) {
  if (argv[0] === "--help" || argv[0] === "-h") return console.log(usage);
  if (argv[0] === "weekly" || argv[0] === "history") {
    if (argv.length > 2 || (argv.length === 2 && argv[1] !== "--json")) throw Error(usage);
    const data = await history();
    const output = argv[0] === "weekly" ? weeks(data) : data.slice().reverse();
    if (argv[1]) console.log(JSON.stringify(output));
    else if (!output.length) console.log("No snapshots yet. Run tok-agent --record first.");
    else console.table(output);
    return;
  }
  const config = parse(argv);
  const { flags, watch } = config;
  const json = flags.has("--json");
  let last = "", failures = 0, lastSuccess = Date.now();
  do {
    try {
      const result = await review(config);
      const at = Date.now();
      if (watch || flags.has("--record")) {
        const entries = await history(sample(result,result.head,at));
        if (watch && monday(at) !== monday(lastSuccess)) {
          const previous = weeks(entries).filter(w => w.week < monday(at))[0];
          if (previous) console.log(JSON.stringify({ weekly: previous }));
        }
      }
      const signature = JSON.stringify(result);
      if (flags.has("--html")) console.log(dashboard(result, result.head));
      else if (signature !== last || failures) display(result,json);
      last = signature;
      failures = 0;
      lastSuccess = at;
      if (flags.has("--fail-on-budget")) {
        if (result.status === "over") process.exitCode = 2;
        if (result.status === "unknown") process.exitCode = 3;
      }
    } catch (error) {
      if (!watch) throw error;
      failures++;
      const stale = Date.now() - lastSuccess >= 7200000;
      console.error(JSON.stringify({ error: "check_failed", failures, consecutive: failures >= 3, stale }));
    }
    if (watch) await wait(watch * 1000);
  } while (watch);
}
