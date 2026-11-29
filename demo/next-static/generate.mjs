import { mkdir, readFile, writeFile } from "node:fs/promises";
import { designArchitecture, generateArchitectureDocs } from "tok_mcp";

const starter = { language: "javascript", framework: "Next.js (App Router)", orm: null,
  entrypoints: ["app/layout.jsx", "app/page.jsx", "next.config.mjs"] };
const scenarios = [
  { platform: "aws", runtime: "static", database: "none" },
  { platform: "aws", runtime: "server", database: "required" },
  { platform: "undecided", runtime: "undecided", database: "undecided" },
];
const results = [];
for (const scenario of scenarios) {
  const plan = designArchitecture({ ...scenario, starter, description: "field-notes",
    serviceType: "web-api", dau: 500, monthlyBudget: 150 });
  const files = generateArchitectureDocs(plan);
  results.push({ plan, files });
  const directory = `public/results/${scenario.runtime}`;
  await mkdir(directory, { recursive: true });
  for (const [file, body] of Object.entries(files)) await writeFile(`${directory}/${file}`, body);
  console.log(`${scenario.runtime.padEnd(10)}  ${plan.meta.estimatedCost}  → ${directory}`);
}
const template = await readFile("explorer.template.html", "utf8");
await writeFile("public/explorer.html", template.replace("<!--TOK_DATA-->", () => JSON.stringify(results).replaceAll("<", "\\u003c")));
