/** Runs one explorer session with Claude Code and reads back what it recorded (REQ-EXP, REQ-BLIND). */
import { spawn } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { charterPrompt, SYSTEM_PROMPT, type Charter } from "../src/lib/charters.ts";
import { claudeArgs, leaks, readClaudeStream, type ClaudeOutcome, type Effort } from "../src/lib/claude-run.ts";
import { SERVER_NAME } from "../src/lib/mcp.ts";
import { SessionLogSchema, type RecordedSession, type Run } from "../src/lib/run-file.ts";
import { at } from "./files.ts";

export interface SessionInput {
  model: string;
  effort?: Effort;
  build: Run["build"];
  charter: Charter;
  /** Titles of the planted bugs, to check that none reached the explorer. */
  titles: readonly string[];
  timeoutMs: number;
  /** Where the screenshots go. Left out, none are kept. */
  shots?: string;
}

function runClaude(args: string[], prompt: string, cwd: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env["CLAUDE_BIN"] ?? "claude", args, { cwd, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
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

export async function runSession(input: SessionInput): Promise<{ session: RecordedSession; model: string }> {
  const { build, charter } = input;
  // An empty folder, so there is nothing around the explorer to read (REQ-BLIND-001).
  const cwd = await mkdtemp(join(tmpdir(), "explorer-"));
  const recording = await mkdtemp(join(tmpdir(), "recording-"));
  try {
    const mcpConfigPath = join(recording, "mcp.json");
    const server = { type: "stdio", command: at("node_modules/.bin/tsx"), args: [at("scripts/browser-server.ts")], env: { BROWSER_BUILD: build, SESSION_DIR: recording } };
    await writeFile(mcpConfigPath, JSON.stringify({ mcpServers: { [SERVER_NAME]: server } }));
    const args = claudeArgs({ model: input.model, ...(input.effort ? { effort: input.effort } : {}), systemPrompt: SYSTEM_PROMPT, mcpConfigPath });
    const stdout = await runClaude(args, charterPrompt(charter), cwd, input.timeoutMs);
    const leaked = leaks(stdout, input.titles);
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
    if (input.shots) {
      await mkdir(input.shots, { recursive: true });
      for (const { n } of log.reports) await copyFile(join(recording, `${n}.jpg`), join(input.shots, `${charter.id}-${n}.jpg`));
    }
    const { model, ...rest } = outcome;
    return { model, session: { charter: charter.id, title: charter.title, ...log, ...rest, ...(error ? { error } : {}) } };
  } finally {
    await Promise.all([cwd, recording].map((dir) => rm(dir, { recursive: true, force: true })));
  }
}
