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
