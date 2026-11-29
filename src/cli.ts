#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

const root = process.env.TOK_WORKSPACE_ROOT;
if (root) {
  const { isAbsolute } = await import("node:path");
  if (!isAbsolute(root)) throw new Error("TOK_WORKSPACE_ROOT must be an absolute directory.");
  process.chdir(root);
}
await createServer(root ? { healthUrl: process.env.TOK_HEALTH_URL } : undefined).connect(new StdioServerTransport());
