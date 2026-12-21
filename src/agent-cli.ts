#!/usr/bin/env node
import { runAgent } from "./agent/cli.js";
try {
  await runAgent(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Local review failed.");
  process.exitCode = 1;
}
