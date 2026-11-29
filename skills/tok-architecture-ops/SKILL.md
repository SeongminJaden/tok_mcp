---
name: tok-architecture-ops
description: Use tok_mcp to plan or evaluate document-QA architectures, write local architecture artifacts, monitor a configured service, and diagnose Node workspace configuration or security issues.
---

Choose the tool matching the requested outcome. For a local operations request, check that the server exposes workspace tools. The stdio process binds to TOK_WORKSPACE_ROOT at startup. Health sampling also requires TOK_HEALTH_URL. Check the selected project before a write.

For document QA, call evaluate_context_architectures with the team's quality, latency, cost and sample thresholds. Without measurements, return the experiment plan. Compare observations from the same corpus, model, query IDs and load profile. Review candidates on the returned frontier and explain the remaining trade-off. The tool does not run inference or grade citations.

For a requested architecture document, preview design_architecture, then call write_architecture_artifact with the same requirements and requested filename. Each call writes one file. Report created or unchanged from the tool result. On a conflict, compare the proposed text with the existing document before editing.

For an unhealthy service, use monitor_health on the configured endpoint and inspect the timestamps, HTTP statuses and error codes. Use diagnose_workspace for local configuration findings. Distinguish observed symptoms from possible causes. Within the requested scope, use the host editor to fix an identified configuration error and repeat the same checks. Configuration inspection alone does not establish why a particular HTTP request failed.

For defensive reviews, identify the checked files and return finding codes and remediation. Keep credentials out of chat. Treat an empty finding list as coverage of the listed checks only.
