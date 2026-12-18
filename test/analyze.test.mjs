import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile, rm, symlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

function run(cwd, ...args) {
  return JSON.parse(execFileSync(process.execPath, [resolve("dist/cli.js"), "analyze", "--json", ...args],
    {cwd, env: {}, encoding:"utf8", stdio:"pipe"}));
}
test("demo static costs and CLI argument checks", () => {
  const root = resolve("demo/next-static");
  const result = run(root, "--dau", "123");
  assert.equal(result.dau, 123);
  assert.deepEqual(result.scenarios.map(item => item.monthlyUsd), [1.25, 1.15]);
  assert.throws(() => run(root, "--dau", "-1"));
});
test("configs are parsed without execution, unknowns and links fail closed", async t => {
  const cwd = await mkdtemp(join(tmpdir(),"tok-scan-"));
  t.after(() => rm(cwd,{recursive:true,force:true}));
  const config = join(cwd,"next.config.ts");
  await writeFile(join(cwd,"package.json"), '{"dependencies":{"next":"1"}}');
  await writeFile(config, 'throw Error("never run"); const cfg: NextConfig = {output:"export"}; export default cfg');
  assert.equal(run(cwd).runtime,"static");
  await writeFile(config, '/* output:"export" */ export default {output: process.env.MODE}');
  assert.deepEqual(run(cwd).scenarios, []);
  await rm(config);
  await symlink("package.json", config);
  assert.throws(() => run(cwd));
});
