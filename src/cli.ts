#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

const root = process.env.TOK_WORKSPACE_ROOT;
if (root) {
  const { isAbsolute } = await import("node:path");
  if (!isAbsolute(root)) throw new Error("TOK_WORKSPACE_ROOT must be an absolute directory.");
  process.chdir(root);
}
if (process.argv[2] === "agent") {
  process.argv.splice(2, 1);
  await import("./agent-cli.js");
} else if (process.argv[2] === "analyze") {
  try {
    const { analyzeProject } = await import("./tools/analyze-project.js");
    const args = process.argv.slice(3);
    const json = args.includes("--json");
    const rest = args.filter(arg => arg !== "--json");
    if (rest.length && (rest.length !== 2 || rest[0] !== "--dau" || !/^\d+$/.test(rest[1])))
      throw new Error("Usage: tok_mcp analyze [--dau 500] [--json]");
    const result = await analyzeProject(rest.length ? { dau: Number(rest[1]) } : {});
    if (json) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(result.reason);
      for (const [key, items] of Object.entries(result.detected)) if (items.length) console.log(key, items.join(", "));
      console.log("DAU", result.dau);
      if (result.scenarios.length) console.table(result.scenarios);
      console.log(result.assumptions, result.limits);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Analysis failed.");
    process.exitCode = 1;
  }
} else {
  await createServer(root ? { healthUrl: process.env.TOK_HEALTH_URL } : undefined).connect(new StdioServerTransport());
}
