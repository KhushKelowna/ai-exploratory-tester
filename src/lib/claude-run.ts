/** The Claude Code call for one session, and what is read back from it (REQ-EXP-002, REQ-BLIND). */
import { z } from "zod";
import { BUG_IDS } from "../app/bugs.ts";
import { TOOLS } from "./explorer-tools.ts";
import { SERVER_NAME } from "./mcp.ts";

/** Claude's effort levels, least first. */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

export function claudeArgs(input: { model: string; effort?: Effort; systemPrompt: string; mcpConfigPath: string }): string[] {
  return [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--model", input.model,
    ...(input.effort ? ["--effort", input.effort] : []),
    "--system-prompt", input.systemPrompt,
    // No built-in tools, so no reading files, running commands or browsing the web.
    "--tools", "",
    "--mcp-config", input.mcpConfigPath,
    "--strict-mcp-config",
    "--setting-sources", "",
    "--allowedTools", TOOLS.map((t) => `mcp__${SERVER_NAME}__${t.name}`).join(","),
    "--permission-mode", "dontAsk",
    "--no-session-persistence",
  ];
}

/** Runs on the owner's plan, never on an API key (REQ-EXP-003). */
export function checkEnvironment(env: Readonly<Record<string, string | undefined>>): void {
  if (env["ANTHROPIC_API_KEY"]) throw new Error("ANTHROPIC_API_KEY is set. This repo runs on CLAUDE_CODE_OAUTH_TOKEN only; unset the key.");
  // It would win over --effort without a word, and every level would run the same (REQ-EFFORT-001).
  if (env["CLAUDE_CODE_EFFORT_LEVEL"]) throw new Error("CLAUDE_CODE_EFFORT_LEVEL is set and would override --effort. Unset it.");
}

const InitSchema = z.object({ type: z.literal("system"), subtype: z.literal("init"), model: z.string().optional(), tools: z.array(z.string()), mcp_servers: z.array(z.object({ name: z.string(), status: z.string() })) });
const ResultSchema = z.object({
  type: z.literal("result"),
  is_error: z.boolean(),
  result: z.string().optional(),
  num_turns: z.number(),
  duration_ms: z.number(),
  total_cost_usd: z.number().optional(),
  usage: z.object({
    input_tokens: z.number(),
    output_tokens: z.number(),
    cache_read_input_tokens: z.number().default(0),
    cache_creation_input_tokens: z.number().default(0),
  }),
});

export interface ClaudeOutcome {
  model: string;
  summary: string;
  turns: number;
  durationMs: number;
  tokens: { input: number; cached: number; output: number };
  /** What the session would cost at API list prices. The plan is not billed per use. */
  listPriceUsd?: number;
}

/** Reads the stream. Throws unless the session connected, had only the browser tools, and finished. */
export function readClaudeStream(stdout: string): ClaudeOutcome {
  let model: string | null = null;
  let outcome: ClaudeOutcome | null = null;
  for (const line of stdout.split("\n")) {
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    const init = InitSchema.safeParse(event);
    if (init.success) {
      const extra = init.data.tools.filter((t) => !t.startsWith(`mcp__${SERVER_NAME}__`));
      if (extra.length > 0) throw new Error(`The explorer had tools it must not have: ${extra.join(", ")}`);
      const server = init.data.mcp_servers.find((s) => s.name === SERVER_NAME);
      if (server?.status !== "connected") throw new Error(`The browser server is ${server?.status ?? "missing"}`);
      model = init.data.model ?? "unknown";
      continue;
    }
    const result = ResultSchema.safeParse(event);
    if (!result.success) continue;
    if (result.data.is_error) throw new Error(`Claude returned an error: ${(result.data.result ?? "unknown").slice(0, 300)}`);
    const { usage } = result.data;
    outcome = {
      model: model ?? "unknown",
      summary: (result.data.result ?? "").trim(),
      turns: result.data.num_turns,
      durationMs: result.data.duration_ms,
      tokens: { input: usage.input_tokens + usage.cache_creation_input_tokens, cached: usage.cache_read_input_tokens, output: usage.output_tokens },
      ...(result.data.total_cost_usd === undefined ? {} : { listPriceUsd: result.data.total_cost_usd }),
    };
  }
  if (!model || !outcome) throw new Error("Claude's output has no start or no result");
  return outcome;
}

/** Anything from the answer key that reached the session. Empty when the run was blind (REQ-BLIND-003). */
export function leaks(stdout: string, titles: readonly string[]): string[] {
  const secrets = [...BUG_IDS, ...titles, "answer-key", "planted"];
  const sent = stdout
    .split("\n")
    .filter((line) => line.includes('"type":"user"') || line.includes('"subtype":"init"'))
    .join("\n");
  return secrets.filter((s) => sent.includes(s));
}
