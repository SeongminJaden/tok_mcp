import { parse } from "@babel/parser";
import { designArchitecture } from "../design.js";
import { costAssumptions, estimatePlanCost } from "../data/pricing.js";
import { readSmallFile } from "./read-small.js";

const signals = {
  frameworks: ["next", "@nestjs/core", "fastify", "express", "vite", "react", "vue", "nuxt", "astro"],
  database: ["@prisma/client", "drizzle-orm", "pg", "mysql2", "mongoose", "mongodb", "better-sqlite3", "@supabase/supabase-js", "firebase"],
  auth: ["next-auth", "@auth/core", "@clerk/nextjs", "passport"],
  storage: ["@aws-sdk/client-s3", "@google-cloud/storage", "multer", "uploadthing"],
  cache: ["redis", "ioredis", "@upstash/redis"],
  ai: ["openai", "@ai-sdk/openai", "@anthropic-ai/sdk", "@ai-sdk/anthropic", "@google/genai", "@google/generative-ai", "@ai-sdk/google", "ai"],
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Only accept literal, unambiguous configs. Never import project code.
function outputMode(source: string) {
  try {
    const body = parse(source, { sourceType: "unambiguous", plugins: ["typescript"] }).program.body;
    for (const stmt of body) {
      const expr = stmt.type === "ExpressionStatement" ? stmt.expression : null;
      let config = stmt.type === "ExportDefaultDeclaration" ? stmt.declaration :
        expr?.type === "AssignmentExpression" && expr.operator === "=" &&
        expr.left.type === "MemberExpression" && !expr.left.computed &&
        expr.left.object.type === "Identifier" && expr.left.object.name === "module" &&
        expr.left.property.type === "Identifier" && expr.left.property.name === "exports" ? expr.right : null;
      if (config?.type === "Identifier") {
        const name = config.name;
        const declaration = body.flatMap(item => item.type === "VariableDeclaration" && item.kind === "const" ? item.declarations : [])
          .find(item => item.id.type === "Identifier" && item.id.name === name);
        config = declaration?.init ?? null;
      }
      if (config?.type === "TSSatisfiesExpression" || config?.type === "TSAsExpression") config = config.expression;
      if (config?.type !== "ObjectExpression") continue;
      let mode = "default";
      for (const prop of config.properties) {
        if (prop.type !== "ObjectProperty" || prop.computed) return "unknown";
        const key = prop.key.type === "Identifier" ? prop.key.name : prop.key.type === "StringLiteral" ? prop.key.value : null;
        if (key !== "output") continue;
        if (prop.value.type !== "StringLiteral") return "unknown";
        mode = prop.value.value;
      }
      return mode === "export" ? "export" : mode === "standalone" || mode === "default" ? "server" : "unknown";
    }
  } catch { /* Invalid or unsupported syntax leaves the decision open. */ }
  return "unknown";
}

export async function analyzeProject(args: Record<string, unknown> = {}) {
  return analyzeFiles(readSmallFile, args);
}

export function previewPlan(platform: "aws" | "gcp", runtime: "static" | "server", database: "none" | "required", dau: number) {
  return designArchitecture({ platform, runtime, database, description: "preview", serviceType: "web-api", dau, monthlyBudget: Number.MAX_SAFE_INTEGER });
}

export async function analyzeFiles(read: (name: string) => Promise<string | null>, args: Record<string, unknown> = {}) {
  const dau = args.dau === undefined ? 500 : args.dau;
  if (Object.keys(args).some(key => key !== "dau") || typeof dau !== "number" || !Number.isSafeInteger(dau) || dau < 0)
    throw new Error("Expected only a non-negative integer dau.");
  const raw = await read("package.json");
  if (!raw) throw new Error("Select a Node project containing package.json.");
  let pkg: unknown;
  try { pkg = JSON.parse(raw); } catch { throw new Error("Invalid package.json."); }
  if (!record(pkg)) throw new Error("Invalid package.json.");
  const names = new Set<string>();
  for (const group of [pkg.dependencies, pkg.devDependencies]) {
    if (group === undefined) continue;
    if (!record(group)) throw new Error("Invalid dependency map.");
    for (const [name, version] of Object.entries(group)) {
      if (typeof version !== "string") throw new Error("Invalid dependency version.");
      names.add(name);
    }
  }
  const detected = Object.fromEntries(Object.entries(signals).map(([key, list]) => [key, list.filter(name => names.has(name))]));
  const files = ["package.json"];
  const backend = ["@nestjs/core", "express", "fastify"].some(name => names.has(name));
  let runtime: "static" | "server" | "undecided" = "undecided";
  let reason = "배포 방식 확인 필요";
  if (names.has("next")) {
    const modes = [];
    for (const file of ["next.config.js", "next.config.ts", "next.config.mjs"]) {
      const source = await read(file);
      if (source !== null) { files.push(file); modes.push(outputMode(source)); }
    }
    const mode = modes.length > 1 ? "unknown" : modes[0] ?? "server";
    if (mode === "export" && !backend) {
      runtime = "static";
      reason = "Next.js output=export 설정 감지. 정적 빌드 성공 여부를 확인하세요.";
    } else if (mode === "server") {
      runtime = "server";
      reason = "Next.js 기본 서버 배포 기준. 정적 전환 가능 여부는 별도 검증하세요.";
    } else reason = "동적 설정, 복수 설정 또는 별도 API 서버를 확인하세요.";
  } else if (backend) {
    runtime = "server";
    reason = "Node 서버 프레임워크 감지";
  } else if (names.has("vite") && !names.has("nuxt") && !names.has("astro")) {
    reason = "Vite 프로젝트의 SSR 사용 여부와 빌드 결과를 확인하세요.";
  }
  const scenarios = [];
  if (runtime !== "undecided") {
    for (const platform of ["aws", "gcp"] as const) {
      for (const database of (runtime === "static" ? ["none"] as const : ["none", "required"] as const)) {
        const plan = previewPlan(platform, runtime, database, dau);
        scenarios.push({ platform, database, compute: plan.compute?.service ?? null, cache: plan.database?.cache?.service ?? null, monthlyUsd: estimatePlanCost(plan)?.total ?? null });
      }
    }
  }
  return { files, detected, runtime, reason, dau, scenarios, assumptions: runtime === "static" ? "2026-11-26 서울 S3 50GB 또는 GCS 50GiB 월 저장료(USD). 요청·전송·세금·할인 제외." : costAssumptions,
    limits: "의존성은 사용 후보입니다. 소스·빌드 미검증. 서버는 web-api 예시이며 외부 DB·AI·CDN 요금은 별도입니다. null은 산정 보류입니다." };
}
