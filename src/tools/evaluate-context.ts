import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { evaluateContextArchitectures, type ContextEvaluationInput } from "../context-evaluation.js";

const nonnegative = { type: "number", minimum: 0 };
export const contextEvaluationTool: Tool = {
  name: "evaluate_context_architectures",
  description: "문서 QA 파이프라인 실험을 설계하고 제공된 측정값을 비교합니다. Plan or evaluate long-context, retrieval and reranked retrieval on paired questions.",
  inputSchema: {
    type: "object", required: ["targets"],
    properties: {
      targets: {
        type: "object", required: ["minGroundedRate", "maxP95Ms", "maxUsdPer1000", "minQueries"],
        properties: {
          minGroundedRate: { type: "number", minimum: 0, maximum: 1 },
          maxP95Ms: nonnegative, maxUsdPer1000: nonnegative, minQueries: { type: "integer", minimum: 1 },
        },
      },
      runs: { type: "array", maxItems: 3, items: {
        type: "object", required: ["pipeline", "observations"], properties: {
          pipeline: { type: "string", enum: ["long-context", "retrieval", "reranked-retrieval"] },
          observations: { type: "array", minItems: 1, items: {
            type: "object", required: ["queryId", "correct", "supported", "latencyMs", "costUsd"],
            properties: { queryId: { type: "string", minLength: 1 }, correct: { type: "boolean" },
              supported: { type: "boolean" }, latencyMs: nonnegative, costUsd: nonnegative },
          } },
        },
      } },
    },
  },
  outputSchema: { type: "object", required: ["status", "metrics", "frontier", "protocol", "sources"], properties: {
    status: { type: "string" }, metrics: { type: "array" }, frontier: { type: "array", items: {type:"string"} },
    protocol: { type: "array" }, sources: { type: "array" },
  } },
};

export function handleContextEvaluation(args: unknown) {
  const result = evaluateContextArchitectures(args as ContextEvaluationInput);
  return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
}
