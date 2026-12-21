import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { isBuiltin } from "node:module";

const license = await readFile("node_modules/@babel/parser/LICENSE", "utf8");
const result = await build({
  entryPoints: ["dist/agent-cli.js"], platform: "node", target: "node18", format: "esm",
  bundle: true, metafile: true, write: false, outfile: "release/tok-agent.mjs",
  footer: { js: "\n/* @babel/parser\n" + license + "\n*/" },
});
for (const input of Object.keys(result.metafile.inputs)) {
  if (!/^(dist\/(agent\/|agent-cli\.js$|data\/|design\.js$|tools\/(read-small|analyze-project)\.js$)|node_modules\/@babel\/parser\/)/.test(input))
    throw Error("Unexpected bundle input: " + input);
}
for (const output of Object.values(result.metafile.outputs))
  if (output.imports.some(i => !isBuiltin(i.path))) throw Error("Unbundled dependency");
const bytes = result.outputFiles[0].contents;
await mkdir("release",{recursive:true});
await writeFile("release/tok-agent.mjs", bytes, {mode:0o755});
await writeFile("release/tok-agent.mjs.sha256", createHash("sha256").update(bytes).digest("hex")+"  tok-agent.mjs\n");
console.log("Built standalone Tok Agent:",bytes.length,"bytes");
