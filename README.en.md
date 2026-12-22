# Tok Agent · tok_mcp

[한국어](https://github.com/SeongminJaden/tok_mcp/blob/main/README.md) · [English](https://github.com/SeongminJaden/tok_mcp/blob/main/README.en.md)

**Will this pull request break a $50 monthly budget?**

Tok Agent is a free, open-source CLI that compares deployment estimates across local Git changes. In a sample Next.js project we removed static export and added the PostgreSQL driver.

| AWS Seoul · 500 daily users | Estimated monthly baseline | Budget check |
|---|---:|---|
| Before · 50 GB of static files | $1.25 | Within budget |
| After · server and database stack | $72.65 | $22.65 over |

That’s **+$71.40/month** in the example. Config and dependencies suggest a possible architecture. Your actual deployment may differ. The server estimate assumes 730 hours and excludes transfer, requests and taxes.

[Compare both architectures in your browser](https://seongminjaden.github.io/tok_mcp/) · [Download the standalone CLI](https://github.com/SeongminJaden/tok_mcp/releases/download/v0.4.0/tok-agent.mjs) · [Checksum](https://github.com/SeongminJaden/tok_mcp/releases/download/v0.4.0/tok-agent.mjs.sha256)

## Check your own project

With npm, run `npx -y tok_mcp@0.4.0 agent --platform aws --budget 50` in your project.

The first command below compares your working tree with the last commit. Omit `--base HEAD` outside Git.

Run with Node.js 18 or newer from a Node project. The downloaded file includes the analyzer. No account, payment, API key or server is required.

```sh
node /path/to/tok-agent.mjs --base HEAD --platform aws --budget 50 --dau 500
node /path/to/tok-agent.mjs --base main --head HEAD --platform aws --budget 50
node /path/to/tok-agent.mjs --budget 50 --html > tok-cost.html
node /path/to/tok-agent.mjs --revenue 200 --ai-cost 30 --json
node /path/to/tok-agent.mjs --budget 50 --watch 60
node /path/to/tok-agent.mjs weekly
```

- Git comparisons use local revisions only. Omit --head to compare against the working tree. No fetch or PR comments. Use a fixed --platform aws or gcp for like-for-like comparisons.
- Auto mode picks the cheapest priced Seoul scenario for the same database requirement. Override detection with --database required or none. Traffic scenarios use 2×, 5× and 10× DAU. Estimates exclude metered traffic, tax and external services.
- --budget is monthly infrastructure USD. Add --fail-on-budget for exit 2 on overrun or 3 on an unknown estimate. Contribution subtracts monthly AI and estimated infrastructure spend from revenue.
- Only --record and --watch save observations. Each workspace path gets a hashed filename under ~/.tok-agent, limited to 10,000 change samples. Use one writer per workspace. Run history or weekly for summaries. Weeks start Monday KST. Watch runs until Ctrl+C and emits staleness and repeated failure warnings to stderr. No observations are collected while stopped.
- Open the --html snapshot directly in a browser. Keep cost reports out of public commits.
- Set TOK_WORKSPACE_ROOT in a local stdio MCP client to enable tok_agent. Example input is `{"dau":500,"budget":50,"aiCost":30,"revenue":200}`. Cloud clients may forward tool results to their model provider. Use the standalone CLI for offline work.

Build from source with `npm ci && npm run build:agent`, then run `node release/tok-agent.mjs --help`. Package installs expose both `tok-agent` and `tok_mcp agent`.

## Does a static Next.js site need a server?

For this export, the plan contains **S3 storage, zero always-on servers and zero databases**. At 50 GB in Seoul the storage baseline is **$1.25/month**. Requests, transfer, CDN and tax are extra.

[![Watch the 30-second deployment demo](https://raw.githubusercontent.com/SeongminJaden/tok_mcp/main/demo/next-static/media/poster-en.png)](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/media/deployment-study.mp4)

[Watch the 30-second video](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/media/deployment-study.mp4) · [Download the interactive study](https://github.com/SeongminJaden/tok_mcp/raw/refs/heads/main/demo/next-static/sample/explorer.html) · [Architecture output](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/sample/ARCHITECTURE.md) · [YAML output](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/sample/.ai-context.yaml)

**Run it from a fresh directory with Node.js 22 or later and npm.**

```sh
git clone --depth 1 https://github.com/SeongminJaden/tok_mcp.git && cd tok_mcp/demo/next-static && npm ci && npm run demo && npm run preview
```

Open [the local demo](http://127.0.0.1:4173). Switch between static hosting, a server with a database and undecided hosting, then download the matching files. The standalone HTML also opens offline. The command builds the real Next.js export in `out/` and writes both documents to `out/results/static/`. It leaves your AWS account untouched.

## Use from Node.js

```sh
npm install tok_mcp
```

```js
import { designArchitecture, generateArchitectureDocs } from "tok_mcp";

const design = designArchitecture({
  platform: "aws",
  serviceType: "saas",
  description: "TeamNotes",
  dau: 500,
  monthlyBudget: 150,
});
const files = generateArchitectureDocs(design);
console.log(files["ARCHITECTURE.md"]);
```

Your application chooses where to save the files. You can edit the design object and render it again. [Starter example that writes both files](https://github.com/SeongminJaden/tok_mcp/blob/main/examples/starter.mjs)

## Pass the stack selected by a starter

Install `tok_mcp@0.4.0` in your consumer project to use these fields.

```js
const design = designArchitecture({
  description: "docs-site", serviceType: "web-api", dau: 500, monthlyBudget: 150,
  platform: "aws", runtime: "static", database: "none",
  starter: {
    framework: "Next.js (App Router)", language: "typescript",
    orm: null, entrypoints: ["app/layout.tsx", "app/page.tsx"],
  },
});
```

Pass facts from the scaffold in `starter`. Set `orm: null` for an unselected ORM. Runtime options are `server`, `static` and `undecided`. Database options are `required`, `none` and `undecided`. Use `platform: "undecided"` when hosting is open. Existing calls with a known platform still default to a server with a database.

Static hosting defaults to no database. The AWS Seoul example estimates $1.25/month for 50 GB of static storage. A server with no database excludes database and cache charges. A pending database or runtime choice leaves the total unavailable. Model a separately hosted API as a server design. The MCP tool `estimate_cost` also accepts `{ design }` and returns `cost: null` for an unavailable total.

Peak concurrency sets the load-test target. Growth sets the projected six-month DAU to test. The realtime, upload, AI and global flags add guidance on connections and reconnects, upload limits, inference capacity and costs, and regional latency and replication. They do not assign an unmeasured server count or extra service charge.

[Run and verify all five starters](examples/starter-integrations/README.en.md)

## Connect Cursor or Claude Desktop

Add this entry to your MCP settings. Call `design_architecture` for an initial design and pass an edited design to `generate_docs`. Both tools return file contents in `structuredContent.files`. Generated design prose is in Korean.

```json
{
  "mcpServers": {
    "tok_mcp": { "command": "npx", "args": ["-y", "tok_mcp@0.4.0"] }
  }
}
```

## Read the estimate

The AWS Seoul example costs $95.56 per month for the components shown. It runs one ARM Fargate task, one RDS PostgreSQL instance and one Redis node for 730 hours. Traffic charges and tax are extra. [단가표 / Price sheet](https://github.com/SeongminJaden/tok_mcp/blob/main/PRICING.md)

If you read YAML generated by 0.1.x, check your field paths against the example before upgrading. The new format has `schema_version: 2` and labels the draft `status: proposed`. [YAML](https://github.com/SeongminJaden/tok_mcp/blob/main/examples/teamnotes/.ai-context.yaml) · [Markdown](https://github.com/SeongminJaden/tok_mcp/blob/main/examples/teamnotes/ARCHITECTURE.md)

Run `npm ci && npm test` to build the package and run the integration tests.

[GitHub](https://github.com/SeongminJaden/tok_mcp) · [npm](https://www.npmjs.com/package/tok_mcp) · [Buy Me a Coffee](https://buymeacoffee.com/tok_coding) · MIT

## Document QA evaluation and local operations

Call `evaluate_context_architectures` with `targets` (minGroundedRate, maxP95Ms, maxUsdPer1000 and minQueries) to get a comparison protocol for long context, retrieval and reranked retrieval. To compare measured results, supply a runs array. Each run contains a pipeline identifier and one observation per query: queryId, correct, supported, latencyMs and costUsd. Keep the corpus, model and load profile fixed. The evaluator reports answer accuracy, joint correctness and citation support, nearest-rank p95 latency, and cost per thousand requests. It returns nondominated candidates that pass the targets. You supply measurements and grades. [Serving benchmark](https://aclanthology.org/2026.emnlp-industry.64/) · [Evidence-based QA](https://aclanthology.org/2026.findings-emnlp.2222/) · [Retrieval baselines](https://aclanthology.org/2025.emnlp-main.1656/)

For local operations, set an absolute TOK_WORKSPACE_ROOT in the stdio server environment. Optionally set TOK_HEALTH_URL to an existing HTTP loopback health endpoint. The configured server adds write_architecture_artifact (create one requested architecture file), diagnose_workspace (inspect Node manifest, npm settings and local environment-file permissions), and monitor_health (one to six HTTP samples). Identical writes are idempotent; conflicts preserve the existing document. HTTP deployments expose only the design and evaluation tools. [Codex operations skill](skills/tok-architecture-ops/SKILL.md)

## Find savings in an existing design · source build only

Run `npm ci && npm run build:agent` in this repository. The npm 0.4.0 release and its standalone download predate this feature.

```sh
node release/tok-agent.mjs optimize design.json
node release/tok-agent.mjs optimize design.json --json
```

Save the `design` object from `design_architecture` with your current settings, either directly or wrapped in `{ "design": ... }`. For MCP, pass `{ design }` to `estimate_cost`. Without a design, the normal project review and `tok_agent` use an inferred example configuration.

For a Seoul AWS web API with 500 DAU, PostgreSQL and Redis, keeping one ARM Fargate task and 1 GB of memory while reducing CPU from 0.5 to 0.25 vCPU changes the estimate from $72.65 to $65.85. That saves $6.80 per month or $81.60 per year if capacity holds. Check [Linux task sizes](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-cpu-memory-error.html), peak CPU, p95 latency and autoscaling first.

Each entry in `opportunities` compares one change with the original. Do not add savings together. No billing data or live metrics are fetched and no changes are applied. A null cost means pricing is unavailable. An empty list means no cheaper option was found in supported checks.

### Check payback and budget limits

```sh
node release/tok-agent.mjs optimize design.json --budget 70 --migration-cost 50
node release/tok-agent.mjs --platform aws --dau 500 --budget 70 --migration-cost 50 --json
node release/tok-agent.mjs --platform aws --base main --head HEAD --max-increase 10 --budget 70 --fail-on-budget
```

- With a $50 migration cost and $6.80 monthly savings, the example breaks even in month 8 and saves $31.60 in year one. Each alternative uses the same one-time cost independently. It is excluded from the monthly budget. Check `remainingOverBudgetUsd` for the gap after each change. Omit migration cost to leave payback and first-year net savings null.
- When the configured maximum allows it, Fargate CPU changes include a scenario with one extra task for 730 hours. Here the monthly cost rises to $75.64, or $2.99 above the original. Negative `extraTask.monthlySavingsUsd` indicates higher cost.
- Project reviews reprice the design at 2×, 5× and 10× DAU. Check `traffic[].opportunities` for each scenario. Candidates can change with scale. These estimates do not measure actual load.
- Pass `budget` and `migrationCost` to MCP `tok_agent` or to `estimate_cost` with a design. In JS use `optimizePlan(design, { budget: 70, migrationCost: 50 })`.
- Git comparisons with `--max-increase 10` fail when the monthly increase exceeds $10. Requires `--base` and excludes `--watch`. The independent `--fail-on-budget` check uses the cost before any suggested savings. Exit codes are 0 for pass, 2 for exceeding a limit and 3 for unavailable estimates. Unknown takes priority when both checks run.

## Analyze an existing project

After `npm ci`, run `TOK_WORKSPACE_ROOT="$PWD/demo/next-static" node dist/cli.js analyze --dau 500 --json`. Omit the environment variable to inspect the working directory. For local stdio, run the built cli.js with an absolute TOK_WORKSPACE_ROOT and call `analyze_project` with `{"dau":500}`. The tool is local only. With npm 0.4.0 run `npx -y tok_mcp@0.4.0 analyze --json` in your project.

Only root package.json and Next.js config files (js, mjs, ts) are inspected. Dependencies including dev dependencies are hints. No scripts or builds run. Verify SSR, Server Actions and external services separately. Seoul baseline scenarios cover storage for static exports or web-api templates with and without a database for server deployments. Unknown deployments have no estimate.
