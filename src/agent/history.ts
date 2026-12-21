import { createHash, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { lstat, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import type { Analysis } from "./analyze.js";

const day = 86400000;
export function monday(at: number) {
  const local = new Date(at + 9 * 3600000);
  return new Date(local.getTime() - (local.getUTCDay() + 6) % 7 * day).toISOString().slice(0,10);
}
export function sample(report: Analysis, head: string | null, at: number) {
  return { at, head, dau: report.dau, runtime: report.runtime, database: report.database,
    platform: report.selected?.platform ?? null, monthlyUsd: report.monthlyUsd, budget: report.budget, status: report.status };
}
type Entry = ReturnType<typeof sample>;
export function weeks(entries: Entry[]) {
  const groups = new Map<string,Entry[]>();
  for (const entry of entries) {
    const key = monday(entry.at);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
  }
  return [...groups].map(([week, rows]) => {
    const amounts = rows.flatMap(row => row.monthlyUsd === null ? [] : [row.monthlyUsd]);
    return { week, samples: rows.length, overBudget: rows.filter(r => r.status === "over").length,
      unknown: rows.length - amounts.length, peakUsd: amounts.length ? Math.max(...amounts) : null,
      latestUsd: rows.at(-1)!.monthlyUsd };
  }).reverse();
}

export async function history(entry?: Entry) {
  const dir = join(homedir(), ".tok-agent");
  const name = createHash("sha256").update(process.cwd()).digest("hex");
  const path = join(dir, name + ".json");
  let data: Entry[] = [];
  try {
    if (entry) await mkdir(dir, { recursive: true, mode: 0o700 });
    if (!(await lstat(dir)).isDirectory()) throw Error();
    const file = await lstat(path);
    if (!file.isFile() || file.size > 8 * 1024 * 1024) throw Error();
    data = JSON.parse(await readFile(path, "utf8"));
    if (!Array.isArray(data) || data.length > 10000 || data.some(e => !Number.isSafeInteger(e?.at) ||
      (e.monthlyUsd !== null && !Number.isFinite(e.monthlyUsd)))) throw Error();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw Error("Cannot read local agent history.");
  }
  if (entry) {
    const previous = data.at(-1);
    if (!previous || monday(previous.at) !== monday(entry.at) ||
        JSON.stringify({ ...previous, at: entry.at }) !== JSON.stringify(entry)) {
      data = [...data.slice(-9999), entry];
      const temp = join(dir, randomUUID() + ".tmp");
      await writeFile(temp, JSON.stringify(data), { flag: "wx", mode: 0o600 });
      await rename(temp, path);
    }
  }
  return data;
}
