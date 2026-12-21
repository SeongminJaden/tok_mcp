import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Reader } from "./analyze.js";

const run = promisify(execFile);
async function git(...args: string[]) {
  try {
    const { stdout } = await run("git", ["--no-pager", "--no-replace-objects", ...args], {
      timeout: 5000, maxBuffer: 512 * 1024, encoding: "utf8",
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "", GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0" },
    });
    return stdout;
  } catch {
    throw Error("Cannot read local Git data. Check the revision, Git installation and file sizes.");
  }
}
export async function revision(ref: string) {
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_./~^-]{0,199}$/.test(ref) || ref.includes(".."))
    throw Error("Expected one local Git revision.");
  const sha = (await git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}")).trim();
  if (!/^[a-f0-9]{40,64}$/.test(sha)) throw Error("Invalid Git revision.");
  return sha;
}

// ls-tree scopes fixed filenames to the current directory, including monorepo packages.
export function atCommit(sha: string): Reader {
  return async name => {
    if (!/^(package\.json|next\.config\.(js|mjs|ts))$/.test(name)) throw Error("Unexpected file.");
    const entry = await git("ls-tree", "-z", sha, "--", name);
    if (!entry) return null;
    const blob = /^100(?:644|755) blob ([a-f0-9]{40,64})\t/.exec(entry);
    if (!blob) throw Error("Expected a regular file in Git.");
    return git("cat-file", "blob", blob[1]);
  };
}
