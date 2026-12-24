/**
 * Runs the explorer live on both builds and records the round (REQ-EXP). Needs Claude Code signed in,
 * which in GitHub Actions means CLAUDE_CODE_OAUTH_TOKEN.
 *
 *   npm run explore -- --model claude-sonnet-5-6 [--round 2026-12-23-first] [--charters cart,booking] [--builds planted]
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs, promisify } from "node:util";
import { BRIEF, CHARTERS, type Charter } from "../src/lib/charters.ts";
import { checkEnvironment } from "../src/lib/claude-run.ts";
import { RunSchema, type RecordedSession, type Run } from "../src/lib/run-file.ts";
import { at, readAnswerKey } from "./files.ts";
import { runSession } from "./run-session.ts";

const SESSION_TIMEOUT_MS = 20 * 60_000;
/** Sessions at once: gentle on the plan's rate limit. */
const AT_ONCE = 2;

const { values } = parseArgs({
  options: {
    model: { type: "string", default: "claude-sonnet-5-6" },
    round: { type: "string" },
    charters: { type: "string", default: CHARTERS.map((c) => c.id).join(",") },
    builds: { type: "string", default: "planted,clean" },
  },
});
checkEnvironment(process.env);
const charters = values.charters.split(",").map((id) => {
  const found = CHARTERS.find((c) => c.id === id);
  if (!found) throw new Error(`No charter "${id}"`);
  return found;
});
const builds = values.builds.split(",").map((b) => RunSchema.shape.build.parse(b));

function freeRound(): string {
  const base = `${new Date().toISOString().slice(0, 10)}-${values.model}`;
  let name = base;
  for (let i = 2; existsSync(at(`runs/${name}`)); i += 1) name = `${base}-${i}`;
  return name;
}
const round = values.round ?? freeRound();
if (!/^[a-z0-9.-]+$/i.test(round)) throw new Error("A round's name has only letters, digits, dots and dashes");
const titles = (await readAnswerKey()).map((b) => b.title);

async function explore(build: Run["build"], charter: Charter): Promise<{ session: RecordedSession; model: string }> {
  const result = await runSession({ model: values.model, build, charter, titles, timeoutMs: SESSION_TIMEOUT_MS, shots: at(`runs/${round}/${build}`) });
  const { calls, reports, error } = result.session;
  console.log(`${build}/${charter.id}: ${calls} calls, ${reports.length} reports${error ? `, broke off: ${error}` : ""}`);
  return result;
}

const { stdout: commit } = await promisify(execFile)("git", ["rev-parse", "HEAD"], { cwd: at(".") });
const startedAt = new Date().toISOString();
const jobs = builds.flatMap((build) => charters.map((charter) => ({ build, charter })));
const done: { build: Run["build"]; session: RecordedSession; model: string }[] = [];
let next = 0;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let job = jobs[next++]; job; job = jobs[next++]) done.push({ build: job.build, ...(await explore(job.build, job.charter)) });
  }),
);

for (const build of builds) {
  const mine = done.filter((d) => d.build === build);
  const sessions = charters.flatMap((c) => mine.filter((d) => d.session.charter === c.id).map((d) => d.session));
  const model = mine.find((d) => d.model !== "unknown")?.model ?? values.model;
  const run: Run = RunSchema.parse({ round, build, model, startedAt, appCommit: commit.trim(), brief: BRIEF, sessions });
  await mkdir(at(`runs/${round}/${build}`), { recursive: true });
  await writeFile(at(`runs/${round}/${build}/run.json`), `${JSON.stringify(run, null, 2)}\n`);
}
console.log(`Recorded runs/${round}`);
if (done.some((d) => d.session.error)) process.exitCode = 1;
