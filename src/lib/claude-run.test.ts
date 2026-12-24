import { describe, expect, it } from "vitest";
import { CHARTERS, charterPrompt, SYSTEM_PROMPT } from "./charters.ts";
import { checkEnvironment, claudeArgs, leaks, readClaudeStream } from "./claude-run.ts";
import { BUG_IDS } from "../app/bugs.ts";

const init = (tools = ["mcp__browser__use_app"], status = "connected") => JSON.stringify({ type: "system", subtype: "init", model: "claude-x", tools, mcp_servers: [{ name: "browser", status }] });
const result = (is_error = false) => JSON.stringify({ type: "result", is_error, result: " Done. ", num_turns: 3, duration_ms: 9, usage: { input_tokens: 1, output_tokens: 2, cache_read_input_tokens: 30, cache_creation_input_tokens: 4 } });

describe("the Claude Code call", () => {
  it("REQ-BLIND-001: gives no built-in tools and only the browser server", () => {
    const args = claudeArgs({ model: "sonnet", systemPrompt: "s", mcpConfigPath: "/m.json" });
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(args).toContain("--strict-mcp-config");
    expect(args[args.indexOf("--allowedTools") + 1]).toBe("mcp__browser__use_app,mcp__browser__report_bug");
  });

  it("REQ-EFFORT-001: sets the effort level only when asked, and lets nothing override it", () => {
    const input = { model: "sonnet", systemPrompt: "s", mcpConfigPath: "/m.json" };
    const args = claudeArgs({ ...input, effort: "xhigh" });
    expect(args[args.indexOf("--effort") + 1]).toBe("xhigh");
    expect(args.filter((a) => a !== "--effort" && a !== "xhigh")).toEqual(claudeArgs(input));
    expect(() => { checkEnvironment({ CLAUDE_CODE_EFFORT_LEVEL: "low" }); }).toThrow("override");
  });

  it("REQ-EXP-003: refuses to run on an API key", () => {
    expect(() => { checkEnvironment({ ANTHROPIC_API_KEY: "x" }); }).toThrow("CLAUDE_CODE_OAUTH_TOKEN only");
    expect(() => { checkEnvironment({}); }).not.toThrow();
  });

  it("reads the summary and what the session used", () => {
    expect(readClaudeStream([init(), "noise", result()].join("\n"))).toEqual({ model: "claude-x", summary: "Done.", turns: 3, durationMs: 9, tokens: { input: 5, cached: 30, output: 2 } });
  });

  it("REQ-BLIND-001: fails a session that had another tool, no browser, an error or no end", () => {
    expect(() => readClaudeStream([init(["mcp__browser__use_app", "Read"]), result()].join("\n"))).toThrow("must not have: Read");
    expect(() => readClaudeStream([init(undefined, "failed"), result()].join("\n"))).toThrow("failed");
    expect(() => readClaudeStream([init(), result(true)].join("\n"))).toThrow("returned an error");
    expect(() => readClaudeStream(init())).toThrow("no result");
  });

  it("REQ-BLIND-003: finds answer-key text in what the explorer was sent, not in what it wrote", () => {
    const sent = JSON.stringify({ type: "user", message: "saved-lost" });
    const wrote = JSON.stringify({ type: "assistant", message: "Search is broken" });
    expect(leaks([sent, wrote].join("\n"), ["Search is broken"])).toEqual(["saved-lost"]);
  });
});

describe("the brief", () => {
  it("REQ-EXP-001: gives the rules and never mentions planted bugs", () => {
    for (const charter of CHARTERS) {
      const text = `${SYSTEM_PROMPT}\n${charterPrompt(charter)}`;
      expect(text).toContain("Tax is 12% of everything you pay");
      expect(text).toContain("many bugs or none");
      expect(text).not.toMatch(/plant|on purpose|answer key|seeded/i);
      expect(BUG_IDS.filter((id) => text.includes(id))).toEqual([]);
    }
  });
});
