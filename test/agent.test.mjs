import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { analyzeAgent } from "../dist/agent/analyze.js";
import { monday, weeks } from "../dist/agent/history.js";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),"tok-local-"));
  t.after(() => rm(root, {recursive:true,force:true}));
  const cwd = join(root, "app");
  await mkdir(cwd);
  const env = { HOME: root, PATH: process.env.PATH, USERPROFILE: root };
  const run = (...args) => spawnSync(process.execPath,[resolve("dist/agent-cli.js"),...args],{cwd,env,encoding:"utf8"});
  const git = (...args) => execFileSync("git",args,{cwd,env,encoding:"utf8"}).trim();
  return {root,cwd,run,git};
}

test("local branch comparison, budget exit codes, economics and redacted weekly history", async t=>{
  const {root,cwd,run,git} = await fixture(t);
  git("init","-q");
  await writeFile(join(cwd,"package.json"),JSON.stringify({dependencies:{next:"SENSITIVE_FIXTURE"}}));
  const next = join(cwd,"next.config.mjs");
  await writeFile(next,"export default {output:'export'}");
  git("add",".");
  git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-qm","static");
  await writeFile(next,"export default {}");
  const args = ["--base","HEAD","--budget","2","--platform","aws","--revenue","100","--ai-cost","10","--json"];
  const check = run(...args,"--record","--fail-on-budget");
  assert.equal(check.status,2,check.stderr);
  const r = JSON.parse(check.stdout);
  assert.equal(r.comparison.before.monthlyUsd,1.25);
  assert.equal(r.monthlyUsd,34.26);
  assert.equal(r.comparison.deltaUsd,33.01);
  const blocked = run(...args,"--max-increase","33");
  assert.equal(blocked.status,2);
  assert.equal(JSON.parse(blocked.stdout).comparison.increaseStatus,"over");
  assert.equal(run(...args,"--max-increase","33.01").status,0);
  assert.equal(run("--max-increase","0").status,1);
  assert.equal(run(...args,"--max-increase","1","--watch","3").status,1);
  assert.equal(r.economics.profitUsd,55.74);
  assert.deepEqual(r.traffic.map(x=>x.dau),[1000,2500,5000]);
  assert.doesNotMatch(check.stdout,/SENSITIVE_FIXTURE/);
  assert.equal(run(...args,"--record").status,0);
  const previous=JSON.parse(run("--head","HEAD","--json").stdout);
  assert.equal(previous.monthlyUsd,1.15);
  assert.equal(previous.economics.profitUsd,null);
  assert.equal(JSON.parse(run("history","--json").stdout).length,1);
  const weekly=JSON.parse(run("weekly","--json").stdout);
  assert.equal(weekly[0].overBudget,1);
  assert.equal(weekly[0].peakUsd,34.26);
  const dir=join(root,".tok-agent");
  const [file]=await readdir(dir);
  assert.doesNotMatch(await readFile(join(dir,file),"utf8"),/SENSITIVE_FIXTURE|revenue|aiCost|dependencies/);
  assert.deepEqual((await readdir(cwd)).sort(),[".git","next.config.mjs","package.json"]);
  await writeFile(join(cwd,"package.json"),"{}");
  assert.equal(run("--budget","0","--fail-on-budget").status,3);
  assert.equal(run(...args,"--max-increase","0").status,3);
  for (const invalid of [["--base","--upload-pack"],["--head","HEAD:package.json"],["--budget","NaN"],["--watch","0"],["--fail-on-budget"]])
    assert.equal(run(...invalid).status,1);
});

test("auto selection preserves database needs and unknown estimates",async()=>{
  const read=async name=>name==="package.json"?JSON.stringify({dependencies:{express:"1",pg:"1"}}):null;
  const result=await analyzeAgent({platform:"gcp",budget:0},read);
  assert.equal(result.database,"required");
  assert.equal(result.status,"unknown");
  assert.equal(result.cheapest.database,"required");
  assert.equal(result.cheapest.platform,"aws");
  assert.equal(result.monthlyUsd,null);
  assert.equal((await analyzeAgent({database:"none",revenue:0,aiCost:10},read)).economics.marginPercent,null);
});

test("weekly summaries use Monday KST and keep unpriced results distinct from zero",()=>{
  const at=Date.parse("2026-12-21T00:00:00+09:00");
  assert.equal(monday(at-1),"2026-12-14");
  const rows=weeks([{at:at-1,monthlyUsd:0},{at,monthlyUsd:null}]);
  assert.equal(rows[0].week,"2026-12-21");
  assert.equal(rows[0].peakUsd,null);
  assert.equal(rows[1].peakUsd,0);
});

test("HTML reports contain no executable script, network dependency or private package name",async t=>{
  const {cwd,run}=await fixture(t);
  await writeFile(join(cwd,"package.json"), JSON.stringify({name:"<script>private</script>",dependencies:{express:"1"}}));
  const page=run("--html","--budget","5");
  assert.equal(page.status,0);
  assert.match(page.stdout,/Over budget/);
  assert.match(page.stdout,/default-src 'none'/);
  assert.doesNotMatch(page.stdout,/<script|https?:|private/i);
});

test("design optimization reprices independent changes without exposing input or changing capacity silently",async t=>{
  const {cwd,run} = await fixture(t);
  const {designArchitecture,optimizePlan} = await import("../dist/index.js");
  const design = designArchitecture({platform:"aws",description:"SECRET_FIXTURE",serviceType:"web-api",dau:500,monthlyBudget:50});
  const original = structuredClone(design);
  const {cost,opportunities} = optimizePlan(design);
  assert.deepEqual(design,original);
  assert.equal(cost.total,72.65);
  assert.equal(opportunities.length,1);
  const [cpu] = opportunities;
  assert.equal(cpu.afterUsd,65.85);
  assert.equal(cpu.monthlySavingsUsd,6.8);
  assert.equal(cpu.annualSavingsUsd,81.6);
  assert.match(cpu.check,/throttling/);
  design.compute.cpuArch = "x86_64";
  design.database.primary.instance = "db.t3.micro";
  design.database.cache.instance = "cache.t4g.small";
  await writeFile(join(cwd,"plan.json"),JSON.stringify({design}));
  const json = run("optimize","plan.json","--json");
  assert.equal(json.status,0,json.stderr);
  assert.doesNotMatch(json.stdout,/SECRET_FIXTURE/);
  const result = JSON.parse(json.stdout);
  assert.equal(result.opportunities.length,4);
  assert.deepEqual(result.opportunities.map(o=>o.change.split(" ")[0]),["Redis","Fargate","Fargate","RDS"]);
  for(const row of result.opportunities) {
    assert.equal(row.beforeUsd,result.cost.total);
    assert.ok(row.monthlySavingsUsd > 0 && row.check);
  }
  assert.match(run("optimize","plan.json").stdout,/arm64/);
  design.compute.memory = "4GB";
  assert.ok(!optimizePlan(design).opportunities.some(o=>o.change.includes("0.25vCPU")));
  design.database.primary.multiAz = true;
  assert.deepEqual(optimizePlan(design),{cost:null,opportunities:[]});
  await writeFile(join(cwd,"invalid.json"),"SECRET_FIXTURE");
  assert.doesNotMatch(run("optimize","invalid.json").stderr,/SECRET_FIXTURE/);
});

test("project recommendations preserve budget and gate static export on server dependencies", async()=>{
  const analyze = deps => analyzeAgent({platform:"aws",budget:5},async name=>name==="package.json" ?
    JSON.stringify({dependencies:{next:"1",...deps}}):null);
  const result = await analyze({});
  assert.equal(result.status,"over");
  assert.equal(result.opportunities[0].monthlySavingsUsd,33.01);
  for (const dep of ["pg","express","redis","next-auth","openai"]) {
    const report = await analyze({[dep]:"1"});
    assert.ok(!report.opportunities.some(o=>o.change.includes("static export")));
  }
});

test("decision costs, capacity risk and budget gates use the original design", async t=>{
  const {cwd,run} = await fixture(t);
  const {designArchitecture,optimizePlan} = await import("../dist/index.js");
  const plan = designArchitecture({platform:"aws",description:"fixture",serviceType:"web-api",dau:500,monthlyBudget:70});
  await writeFile(join(cwd,"design.json"),JSON.stringify(plan));
  const args = ["optimize","design.json","--budget","70","--migration-cost","50"];
  const checked = run(...args,"--fail-on-budget","--json");
  assert.equal(checked.status,2);
  const result = JSON.parse(checked.stdout);
  assert.equal(result.overBudgetUsd,2.65);
  const [row] = result.opportunities;
  assert.equal(row.remainingOverBudgetUsd,0);
  assert.equal(row.paybackMonths,8);
  assert.equal(row.firstYearNetSavingsUsd,31.6);
  assert.deepEqual(row.extraTask,{monthlyUsd:75.64,monthlySavingsUsd:-2.99});
  assert.match(run(...args).stdout,/extra cost \$2.99/);
  assert.equal(run(...args,"--migration-cost","0").status,1);
  assert.equal(run(...args,"--record").status,1);
  assert.equal(run("optimize","design.json","--migration-cost","-1").status,1);
  assert.throws(()=>optimizePlan(plan,{migrationCost:Infinity}));
  assert.equal(optimizePlan(plan).opportunities[0].firstYearNetSavingsUsd,null);
  assert.equal(optimizePlan(plan,{migrationCost:0}).opportunities[0].paybackMonths,0);
  plan.compute.maxInstances=1;
  const [loss]=optimizePlan(plan,{migrationCost:88.4,budget:60}).opportunities;
  assert.equal(loss.firstYearNetSavingsUsd,-6.8);
  assert.equal(loss.paybackMonths,13);
  assert.equal(loss.remainingOverBudgetUsd,5.85);
  assert.equal(loss.extraTask,null);
  plan.database.primary.multiAz=true;
  await writeFile(join(cwd,"design.json"),JSON.stringify(plan));
  assert.equal(run(...args,"--fail-on-budget").status,3);
});
