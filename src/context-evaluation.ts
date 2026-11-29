// Compare caller-supplied measurements of document QA architectures.
const pipelines = {
  "long-context": ["select documents", "pack context within the model limit", "answer with citations"],
  "retrieval": ["retrieve passages", "pack evidence", "answer with citations"],
  "reranked-retrieval": ["retrieve candidates", "rerank passages", "pack evidence", "answer with citations"],
};
type Pipeline = keyof typeof pipelines;
interface Observation {
  queryId: string;
  correct: boolean;
  supported: boolean;
  latencyMs: number;
  costUsd: number;
}
export interface ContextEvaluationInput {
  targets: { minGroundedRate: number; maxP95Ms: number; maxUsdPer1000: number; minQueries: number };
  runs?: { pipeline: Pipeline; observations: Observation[] }[];
}

const sources = [
  { topic: "serving quality under load and latency SLOs", url: "https://aclanthology.org/2026.emnlp-industry.64/" },
  { topic: "evaluate the answer and its supporting evidence", url: "https://aclanthology.org/2026.findings-emnlp.2222/" },
  { topic: "compare against a simple retrieval baseline", url: "https://aclanthology.org/2025.emnlp-main.1656/" },
];
function nonnegative(value: number) {
  return Number.isFinite(value) && value >= 0;
}
function summarize(run: NonNullable<ContextEvaluationInput["runs"]>[number], targets: ContextEvaluationInput["targets"]) {
  const rows = run.observations;
  const sortedLatency = rows.map(row => row.latencyMs).sort((a, b) => a - b);
  const count = rows.length;
  const rate = (matches: (row: Observation) => boolean) => rows.filter(matches).length / count;
  const groundedRate = rate(row => row.correct && row.supported);
  const p95Ms = sortedLatency[Math.ceil(count * 0.95) - 1];
  const usdPer1000 = rows.reduce((sum, row) => sum + row.costUsd, 0) / count * 1000;
  if (!Number.isFinite(usdPer1000)) throw new TypeError("Cost exceeds numeric range.");
  const failedTargets = [];
  if (groundedRate < targets.minGroundedRate) failedTargets.push("minGroundedRate");
  if (p95Ms > targets.maxP95Ms) failedTargets.push("maxP95Ms");
  if (usdPer1000 > targets.maxUsdPer1000) failedTargets.push("maxUsdPer1000");
  return { pipeline: run.pipeline, count, answerAccuracy: rate(row => row.correct), groundedRate, p95Ms, usdPer1000, failedTargets };
}

export function evaluateContextArchitectures(input: ContextEvaluationInput) {
  const t = input?.targets;
  if (!t || !nonnegative(t.minGroundedRate) || t.minGroundedRate > 1 ||
      !nonnegative(t.maxP95Ms) || !nonnegative(t.maxUsdPer1000) ||
      !Number.isSafeInteger(t.minQueries) || t.minQueries < 1) {
    throw new TypeError("Supply a grounded rate in [0,1], nonnegative latency/cost limits and a positive integer minQueries.");
  }
  const plan = {
    pipelines, targets: t, sources,
    protocol: [
      "Freeze a held-out question set, corpus revision, answer model, grading rubric and load profile across candidates.",
      "Use one observation per distinct question and pipeline. Record end-to-end request latency and attributable USD including retrieval and reranking.",
      "Grade correctness and citation support separately against reference evidence. Include multi-passage questions and apply the same timeout policy to every run.",
      "Repeat under representative concurrency. Report fixed infrastructure costs separately from this per-request comparison.",
    ],
  };
  if (input.runs === undefined || (Array.isArray(input.runs) && !input.runs.length)) {
    return { ...plan, status: "needs_measurements", metrics: [], frontier: [] };
  }
  if (!Array.isArray(input.runs) || input.runs.length < 2 || input.runs.length > 3) throw new TypeError("Compare two or three distinct pipelines.");
  const seen = new Set<Pipeline>();
  let reference: Set<string> | undefined;
  for (const run of input.runs) {
    if (!run || !Object.hasOwn(pipelines, run.pipeline) || seen.has(run.pipeline)) throw new TypeError("Each run must use a distinct supported pipeline.");
    seen.add(run.pipeline);
    if (!Array.isArray(run.observations) || !run.observations.length) throw new TypeError("A run requires observations.");
    const ids = new Set<string>();
    for (const row of run.observations) {
      if (!row || typeof row.queryId !== "string" || !row.queryId.trim() || ids.has(row.queryId) ||
          typeof row.correct !== "boolean" || typeof row.supported !== "boolean" ||
          !nonnegative(row.latencyMs) || !nonnegative(row.costUsd)) throw new TypeError("Invalid or duplicate query observation.");
      ids.add(row.queryId);
    }
    if (reference && (reference.size !== ids.size || [...ids].some(id => !reference!.has(id)))) {
      throw new TypeError("Runs must contain the same distinct query IDs.");
    }
    reference = ids;
  }
  const metrics = input.runs.map(run => summarize(run, t));
  if (metrics[0].count < t.minQueries) return { ...plan, status: "insufficient_sample", metrics, frontier: [] };
  const eligible = metrics.filter(row => !row.failedTargets.length);
  const frontier = eligible.filter(row => !eligible.some(other =>
    other.groundedRate >= row.groundedRate && other.p95Ms <= row.p95Ms && other.usdPer1000 <= row.usdPer1000 &&
    (other.groundedRate > row.groundedRate || other.p95Ms < row.p95Ms || other.usdPer1000 < row.usdPer1000)
  )).map(row => row.pipeline);
  return { ...plan, status: eligible.length ? "compared" : "no_feasible_candidate", metrics, frontier };
}
