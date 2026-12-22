import { analyzeAgent, properties } from "../agent/analyze.js";
import { readSmallFile } from "./read-small.js";
import { analyzeProject } from "./analyze-project.js";
import { constants } from "node:fs";
import { open, link, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { get } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { designArchitecture, generateArchitectureDocs, type DesignInput } from "../index.js";

// The stdio process enters its operator-selected directory before registering these tools.
// All filesystem calls use fixed, single-component relative names.
export const workspaceTools: Tool[] = [
  { name: "tok_agent", description: "Offline cost review of the selected Node workspace, conditional savings, budget alerts, 2x/5x/10x traffic and optional monthly AI economics in USD. No writes or model API calls.",
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: { type: "object", additionalProperties: false, properties } },
  { name: "write_architecture_artifact", description: "Create one architecture document in the configured workspace. Existing files are preserved.",
    inputSchema: { type: "object", required: ["requirements", "file"], properties: {
      requirements: { type: "object", description: "Same input as design_architecture." },
      file: { type: "string", enum: ["ARCHITECTURE.md", ".ai-context.yaml"] },
    } } },
  { name: "analyze_project", description: "Inspect local Node dependencies and Next.js export settings. Return deployment candidates and Seoul baseline costs without executing the project.",
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: { type: "object", additionalProperties: false, properties: { dau: { type: "integer", minimum: 0, default: 500 } } } },
  { name: "diagnose_workspace", description: "Inspect package.json, npm TLS/credential settings and .env.local permissions. Returns findings without file contents.",
    inputSchema: { type: "object", properties: {} } },
  { name: "monitor_health", description: "Sample the configured local HTTP health endpoint. Returns HTTP status, duration and transitions.",
    inputSchema: { type: "object", properties: { samples: { type: "integer", minimum: 1, maximum: 6 } } } },
];

async function diagnose() {
  const findings: { file: string; code: string; action: string }[] = [];
  const add = (file: string, code: string, action: string) => findings.push({ file, code, action });
  const manifest = await readSmallFile("package.json");
  if (manifest === null) add("package.json", "manifest_missing", "Check that the selected workspace is the Node project root.");
  else {
    try {
      const pkg = JSON.parse(manifest);
      if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) throw new Error();
      if (!pkg.scripts?.start && !pkg.scripts?.dev) add("package.json", "no_start_script", "Confirm the intended entry point before starting the service.");
    } catch { add("package.json", "invalid_manifest", "Correct the manifest JSON and repeat the check."); }
  }
  const npmrc = await readSmallFile(".npmrc");
  if (npmrc && /^\s*strict-ssl\s*=\s*false\s*$/im.test(npmrc)) add(".npmrc", "tls_verification_disabled", "Enable registry TLS verification and configure the required CA.");
  if (npmrc && /^\s*(?:[^#;\s=]*:)?(?:_authToken|_auth|_password)\s*=\s*(?!\s*\$\{)[^\s#;]+/im.test(npmrc)) {
    add(".npmrc", "literal_registry_credential", "Move the credential to the environment and rotate it if shared.");
  }
  try {
    const env = await open(".env.local", constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = await env.stat();
      if (stat.isFile() && (stat.mode & 0o077)) add(".env.local", "broad_env_permissions", "Review group and other access to the environment file.");
    } finally { await env.close(); }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") add(".env.local", "permissions_unchecked", "Inspect file type and permissions locally.");
  }
  return { scope: ["package.json", ".npmrc", ".env.local permissions"], findings };
}

async function writeArtifact(args: Record<string, unknown>) {
  const file = args.file;
  if (file !== "ARCHITECTURE.md" && file !== ".ai-context.yaml") throw new Error("Unknown artifact.");
  const body = generateArchitectureDocs(designArchitecture(args.requirements as DesignInput))[file];
  const tmp = `.tok-${randomUUID()}.tmp`;
  const handle = await open(tmp, "wx", 0o600);
  try {
    try { await handle.writeFile(body); } finally { await handle.close(); }
    try { await link(tmp, file); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (await readSmallFile(file) === body) return { file, status: "unchanged" };
      throw new Error(`${file} exists and differs; inspect the proposed document before merging.`);
    }
    return { file, status: "created" };
  } finally { await unlink(tmp); }
}

function probe(url: URL) {
  const start = performance.now();
  return new Promise<{ httpStatus: number | null; error: string | null; latencyMs: number }>(resolve => {
    const request = get(url, { agent: false }, res => {
      clearTimeout(timer);
      resolve({ httpStatus: res.statusCode ?? null, error: null, latencyMs: Math.round(performance.now() - start) });
      res.destroy();
    });
    const timer = setTimeout(() => request.destroy(new Error("timeout")), 2000);
    request.on("error", (err: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      resolve({ httpStatus: null, error: err.code ?? "timeout", latencyMs: Math.round(performance.now() - start) });
    });
  });
}

async function monitor(endpoint: string | undefined, samples: unknown = 1) {
  if (!endpoint) throw new Error("Configure TOK_HEALTH_URL for the local service.");
  const url = new URL(endpoint);
  if (url.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(url.hostname) || url.username || url.password) {
    throw new Error("Use a fixed HTTP loopback health URL.");
  }
  if (typeof samples !== "number" || !Number.isInteger(samples) || samples < 1 || samples > 6) throw new Error("samples must be 1–6.");
  const observations: (Awaited<ReturnType<typeof probe>> & { at: string; healthy: boolean })[] = [];
  let transitions = 0;
  for (let i = 0; i < samples; i++) {
    if (i) await delay(1000);
    const at = new Date().toISOString();
    const result = await probe(url);
    const healthy = result.httpStatus !== null && result.httpStatus >= 200 && result.httpStatus < 300;
    if (i && observations[i - 1].healthy !== healthy) transitions++;
    observations.push({ at, ...result, healthy });
  }
  return { observations, transitions };
}

export async function handleWorkspace(name: string, args: Record<string, unknown>, endpoint?: string) {
  let result;
  switch (name) {
    case "tok_agent": result = await analyzeAgent(args); break;
    case "analyze_project": result = await analyzeProject(args); break;
    case "diagnose_workspace": result = await diagnose(); break;
    case "monitor_health": result = await monitor(endpoint, args.samples); break;
    case "write_architecture_artifact": result = await writeArtifact(args); break;
    default: throw new Error("Unknown workspace tool.");
  }
  return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
}
