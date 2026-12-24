/**
 * Runs the explorer at every effort level and saves each session with its verdicts (REQ-EFFORT).
 * Does only what is missing, so it can be stopped and started again.
 *
 *   npm run effort -- [--repeats 3] [--at-most 20] [--model claude-sonnet-5-6]
 *
 * Exit codes: 0 all done, 10 more to do, 75 cut off (usage limit or outage: start it again later).
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { parseArgs, promisify } from "node:util";
import { z } from "zod";
import { Driver } from "../src/browser/driver.ts";
import { judgeReport } from "../src/browser/judge-report.ts";
import { BRIEF, CHARTERS } from "../src/lib/charters.ts";
import { checkEnvironment } from "../src/lib/claude-run.ts";
import { EffortSessionSchema, jobName, planJobs, wasInterrupted, type EffortJob } from "../src/lib/effort.ts";
import { at, readAnswerKey } from "./files.ts";
import { runSession } from "./run-session.ts";

/** Long enough that a level is stopped by its 40 uses of the app, not by the clock. */
const SESSION_TIMEOUT_MS = 60 * 60_000;
const AT_ONCE = 4;

const { values } = parseArgs({
  options: { repeats: { type: "string", default: "3" }, "at-most": { type: "string", default: "1000" }, model: { type: "string", default: "claude-sonnet-5-6" } },
});
const count = z.coerce.number().int().min(1);
checkEnvironment(process.env);
const titles = (await readAnswerKey()).map((b) => b.title);
const { stdout: commit } = await promisify(execFile)("git", ["rev-parse", "HEAD"], { cwd: at(".") });

const fileOf = (job: EffortJob) => at(`effort/sessions/${jobName(job)}.json`);
const missing = planJobs(count.parse(values.repeats)).filter((job) => !existsSync(fileOf(job)));
const jobs = missing.slice(0, count.parse(values["at-most"]));
await mkdir(at("effort/sessions"), { recursive: true });

let next = 0;
let cutOff = false;
const shared = await Driver.launch();

async function work(): Promise<void> {
  for (let job = jobs[next++]; job && !cutOff; job = jobs[next++]) {
    const { effort, repeat, build } = job;
    const charter = CHARTERS.find((c) => c.id === job.charter);
    if (!charter) throw new Error(`No charter "${job.charter}"`);
    const startedAt = new Date().toISOString();
    const { model, session } = await runSession({ model: values.model, effort, build, charter, titles, timeoutMs: SESSION_TIMEOUT_MS });
    if (wasInterrupted(session.error)) {
      cutOff = true;
      await appendFile(at("effort/interrupted.jsonl"), `${JSON.stringify({ session: jobName(job), startedAt, calls: session.calls, reports: session.reports.length, error: session.error })}\n`);
      console.log(`${jobName(job)}: cut off: ${session.error}`);
      return;
    }
    const verdicts = await Promise.all(session.reports.map(async (r) => ({ id: `${build}/${charter.id}/${r.n}`, verdict: await judgeReport(shared, build, r) })));
    const saved = EffortSessionSchema.parse({ effort, repeat, build, model: model === "unknown" ? values.model : model, startedAt, appCommit: commit.trim(), brief: BRIEF, session, verdicts });
    await writeFile(fileOf(job), `${JSON.stringify(saved, null, 1)}\n`);
    console.log(`${jobName(job)}: ${session.calls} calls, ${session.reports.length} reports, ${session.tokens.output} output tokens, $${(session.listPriceUsd ?? 0).toFixed(2)} at list price, ${Math.round(session.durationMs / 1000)} s${session.error ? `, broke off: ${session.error}` : ""}`);
  }
}

try {
  await Promise.all(Array.from({ length: AT_ONCE }, work));
} finally {
  await shared.browser.close();
}
if (cutOff) process.exitCode = 75;
else if (jobs.length < missing.length) process.exitCode = 10;
