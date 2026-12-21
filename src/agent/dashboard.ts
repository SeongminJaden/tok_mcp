import type { Analysis } from "./analyze.js";

// Portable, script-free snapshot of the Tok Agent budget dashboard.
export function dashboard(report: Analysis, head: string | null) {
  const { monthlyUsd, budget, status, selected, dau } = report;
  const money = (n: number | null) => n === null ? "—" : "$" + n.toFixed(2);
  const ratio = !budget || monthlyUsd === null ? 0 : Math.min(100,monthlyUsd * 100 / budget);
  const label = { over:"예산 초과 · Over budget", within:"예산 이내 · Within budget",
    unknown:"산정 불가 · Unpriced", no_budget:"예산 미설정 · No budget" }[status];
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Tok Agent · 비용 대시보드</title>
<style>
*{box-sizing:border-box}body{margin:auto;width:min(86%,1232px);background:#f7f8fc;color:#161630;font:17px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
header,div{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header{padding:36px 0 19px;border-bottom:1px solid #dfe2ed;margin-bottom:50px;font-weight:750;font-size:22px}
i{display:inline-block;width:6px;height:24px;background:#5736d7;border-radius:4px;margin:0 20px 0 10px;box-shadow:-9px 5px #5736d7,9px 3px #5736d7}
small{color:#5736d7;font-weight:bold;font-size:13px}h1{font-size:clamp(25px,4vw,46px);margin:12px 0 32px}
section{padding:clamp(22px,4vw,44px);background:#5736d7;color:white;border-radius:24px;font-size:clamp(15px,2vw,20px)}
strong{color:#c6f575}h2{font-size:clamp(42px,7vw,72px);margin:6px 0 20px}
aside{background:#816ae8;border-radius:10px;height:18px;margin-top:28px}
aside b{display:block;border-radius:10px;height:100%;background:${status==="over"?"#ffb99f":"#c6f575"};width:${status==="over"?100:ratio}%}
footer{margin:32px 0;color:#54566a;font-size:15px}footer b{color:#161630;font-size:18px}
@media(max-width:600px){body{width:calc(100% - 48px)}header{padding-top:20px;margin-bottom:28px}h1{margin-bottom:22px}}
</style></head><body>
<header><span><i></i>Tok Agent</span><small>LOCAL</small></header>
<small>비용 대시보드 / COST DASHBOARD</small>
<h1>${report.runtime} · ${selected?.platform.toUpperCase() ?? "—"} · DAU ${dau}</h1>
<section><strong>월 예상 비용 · USD / month</strong><h2>${money(monthlyUsd)}</h2>
<div><span>예산 / Budget ${money(budget)}</span><b>${label}</b></div>
<aside aria-hidden="true"><b></b></aside></section>
<footer><b>${head?.slice(0,12) ?? "Working tree"} · ${report.database} DB</b>
<p>${new Date().toISOString().slice(0,16).replace("T"," ")} UTC</p>
<p>${report.reason}</p><p>${report.assumptions} ${report.limits}</p>
<p>Local snapshot · Seoul list price estimate. Usage, tax and external services excluded.</p></footer>
</body></html>`;
}
