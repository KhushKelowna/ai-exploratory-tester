/**
 * Runs the explorer live on both builds and records the round (REQ-EXP). Needs Claude Code signed in,
 * which in GitHub Actions means CLAUDE_CODE_OAUTH_TOKEN.
 *
 *   npm run explore -- --model claude-sonnet-5-6 [--round 2026-12-23-first] [--charters cart,booking] [--builds planted]
 */
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs, promisify } from "node:util";
import { BRIEF, CHARTERS, charterPrompt, SYSTEM_PROMPT, type Charter } from "../src/lib/charters.ts";
import { checkEnvironment, claudeArgs, leaks, readClaudeStream, type ClaudeOutcome } from "../src/lib/claude-run.ts";
import { SERVER_NAME } from "../src/lib/mcp.ts";
import { RunSchema, SessionLogSchema, type RecordedSession, type Run } from "../src/lib/run-file.ts";
import { at, readAnswerKey } from "./files.ts";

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

function runClaude(args: string[], prompt: string, cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env["CLAUDE_BIN"] ?? "claude", args, { cwd, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), SESSION_TIMEOUT_MS);
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", () => {
      clearTimeout(timer);
      if (stderr.trim()) console.error(stderr.trim().slice(0, 500));
      resolve(stdout);
    });
    child.stdin.end(prompt);
  });
}

async function explore(build: Run["build"], charter: Charter): Promise<{ session: RecordedSession; model: string }> {
  // An empty folder, so there is nothing around the explorer to read (REQ-BLIND-001).
  const cwd = await mkdtemp(join(tmpdir(), "explorer-"));
  const recording = await mkdtemp(join(tmpdir(), "recording-"));
  try {
    const mcpConfigPath = join(recording, "mcp.json");
    const server = { type: "stdio", command: at("node_modules/.bin/tsx"), args: [at("scripts/browser-server.ts")], env: { BROWSER_BUILD: build, SESSION_DIR: recording } };
    await writeFile(mcpConfigPath, JSON.stringify({ mcpServers: { [SERVER_NAME]: server } }));
    const stdout = await runClaude(claudeArgs({ model: values.model, systemPrompt: SYSTEM_PROMPT, mcpConfigPath }), charterPrompt(charter), cwd);
    const leaked = leaks(stdout, titles);
    if (leaked.length > 0) throw new Error(`The explorer was shown part of the answer key: ${leaked.join(", ")}`);

    let outcome: ClaudeOutcome = { model: "unknown", summary: "", turns: 0, durationMs: 0, tokens: { input: 0, cached: 0, output: 0 } };
    let error: string | undefined;
    try {
      outcome = readClaudeStream(stdout);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
    const saved = await readFile(join(recording, "session.json"), "utf8").catch(() => null);
    const log = saved === null ? { calls: 0, steps: 0, reports: [] } : SessionLogSchema.parse(JSON.parse(saved));
    const shots = at(`runs/${round}/${build}`);
    await mkdir(shots, { recursive: true });
    for (const { n } of log.reports) await copyFile(join(recording, `${n}.jpg`), join(shots, `${charter.id}-${n}.jpg`));
    const { model, ...rest } = outcome;
    console.log(`${build}/${charter.id}: ${log.calls} calls, ${log.reports.length} reports${error ? `, broke off: ${error}` : ""}`);
    return { model, session: { charter: charter.id, title: charter.title, ...log, ...rest, ...(error ? { error } : {}) } };
  } finally {
    await Promise.all([cwd, recording].map((dir) => rm(dir, { recursive: true, force: true })));
  }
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
