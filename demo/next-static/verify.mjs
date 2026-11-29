import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const html = await readFile("out/explorer.html","utf8");
const rows = JSON.parse(html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1]);
assert.match(await readFile("out/index.html","utf8"), /explorer\.html/);
for (const [i, expected] of ["$1.25/month","$72.65/month","산정 보류"].entries()) {
  const {plan,files} = rows[i];
  assert.equal(plan.meta.estimatedCost,expected);
  for (const [name,body] of Object.entries(files)) {
    assert.equal(await readFile(`out/results/${plan.deployment.runtime}/${name}`,"utf8"),body);
  }
}
assert.equal(rows[0].plan.compute,null);
assert.equal(rows[0].plan.database,null);
console.log("Verified static export, three scenarios and six documents.");
