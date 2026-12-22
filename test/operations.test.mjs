import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { evaluateContextArchitectures as evaluate } from "../dist/index.js";

const targets = { minGroundedRate: 0.5, maxP95Ms: 2000, maxUsdPer1000: 5, minQueries: 2 };
const observations = ["a","b"].map(queryId => ({ queryId, correct: true, supported: true, latencyMs: 100, costUsd: 0.001 }));
const runs = [
  { pipeline: "retrieval", observations },
  { pipeline: "long-context", observations: observations.map(row => ({ ...row, latencyMs: 200 })) },
];
test("paired QA measurements and feasibility", () => {
  assert.equal(evaluate({ targets }).status, "needs_measurements");
  assert.deepEqual(evaluate({ targets, runs }).frontier, ["retrieval"]);
  assert.equal(evaluate({ targets: {...targets,minQueries:3}, runs }).status, "insufficient_sample");
  assert.equal(evaluate({ targets: {...targets,maxP95Ms:50}, runs }).status, "no_feasible_candidate");
  assert.throws(() => evaluate({ targets, runs: [runs[0], {...runs[1], observations: [observations[0]]}] }));
  const mixed = evaluate({ targets, runs: [runs[0], {...runs[1], observations: observations.map((row,i) => ({ ...row, supported: i === 0, latencyMs: 40 }))}] });
  assert.equal(mixed.metrics[1].groundedRate, 0.5);
  assert.equal(mixed.metrics[1].usdPer1000, 1);
  assert.deepEqual(mixed.frontier, ["retrieval","long-context"]);
});

test("stdio operator writes, inspects and samples a recovering service", async () => {
  const root = await mkdtemp(join(tmpdir(),"tok-ops-"));
  let calls = 0;
  const http = createServer((_req,res) => {res.writeHead(++calls === 1 ? 503 : 200); res.end();});
  await new Promise(resolve => http.listen(0,"127.0.0.1",resolve));
  const client = new Client({ name: "ops-test", version: "1" });
  const run = (name,args={}) => client.callTool({name, arguments: args});
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [resolve("dist/cli.js")],
      env: {TOK_WORKSPACE_ROOT: root, TOK_HEALTH_URL: `http://127.0.0.1:${http.address().port}/health`} }));
    assert.equal((await client.listTools()).tools.length,12);
    assert.equal((await run("evaluate_context_architectures",{targets,runs})).structuredContent.status,"compared");
    await writeFile(join(root,"package.json"), JSON.stringify({dependencies: {next: "1", openai: "SECRET", "@anthropic-ai/sdk": "1", "@google/genai": "1"}}));
    const report = (await run("analyze_project", {dau: 200})).structuredContent;
    assert.equal(report.runtime, "server");
    const agent = (await run("tok_agent", {budget: 0,platform:"aws",migrationCost:50})).structuredContent;
    assert.equal(agent.traffic.length, 3);
    for (const scenario of [agent,...agent.traffic]) {
      assert.equal(scenario.overBudgetUsd,scenario.monthlyUsd);
      assert.equal(scenario.opportunities[0].beforeUsd,scenario.monthlyUsd);
      assert.equal(scenario.opportunities[0].migrationCostUsd,50);
    }
    assert.notEqual(agent.traffic[2].opportunities[0].beforeUsd,agent.monthlyUsd);
    assert.equal((await run("tok_agent",{migrationCost:-1})).isError,true);
    assert.ok(!JSON.stringify(agent).includes("SECRET"));
    assert.equal((await run("tok_agent", {path:".."})).isError, true);
    assert.equal(report.scenarios.length, 4);
    assert.deepEqual(report.detected.ai, ["openai", "@anthropic-ai/sdk", "@google/genai"]);
    assert.ok(!JSON.stringify(report).includes("SECRET"));
    assert.equal((await run("analyze_project", {path: ".."})).isError, true);
    await writeFile(join(root,"package.json"),"{ invalid");
    assert.equal((await run("analyze_project")).isError, true);
    await writeFile(join(root,".npmrc"),"//registry.example/:_authToken=TEST_VALUE_ONLY\nstrict-ssl=false");
    const diagnosis = (await run("diagnose_workspace")).structuredContent;
    assert.deepEqual(diagnosis.findings.map(x=>x.code),["invalid_manifest","tls_verification_disabled","literal_registry_credential"]);
    assert.ok(!JSON.stringify(diagnosis).includes("TEST_VALUE_ONLY"));
    const health = (await run("monitor_health",{samples:2})).structuredContent;
    assert.deepEqual(health.observations.map(x=>x.httpStatus),[503,200]);
    assert.equal(health.transitions,1);
    const args = {file:"ARCHITECTURE.md",requirements:{description:"test",platform:"aws",serviceType:"web-api",dau:30,monthlyBudget:50}};
    assert.equal((await run("write_architecture_artifact",args)).structuredContent.status,"created");
    assert.equal((await run("write_architecture_artifact",args)).structuredContent.status,"unchanged");
    await writeFile(join(root,args.file),"edited");
    assert.equal((await run("write_architecture_artifact",args)).isError,true);
    assert.equal(await readFile(join(root,args.file),"utf8"),"edited");
    await symlink("ARCHITECTURE.md", join(root,".ai-context.yaml"));
    assert.equal((await run("write_architecture_artifact",{...args,file:".ai-context.yaml"})).isError,true);
  } finally { await client.close(); await new Promise(resolve=>http.close(resolve)); await rm(root,{recursive:true,force:true}); }
});
