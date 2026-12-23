import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { parseAnswerKey } from "./answer-key.ts";
import type { Run } from "./run-file.ts";
import { scoreRound, type Judged } from "./score.ts";
import { describeAction, modelName, resultsPage, type Round } from "./site.ts";

const key = parseAnswerKey(parse(readFileSync(new URL("../../answer-key/bugs.yaml", import.meta.url), "utf8")));
const report = (n: number, title: string) => ({ n, title, severity: "low" as const, expected: "As the rules say.", actual: "Not that.", evidence: ["Cart (1)"], actions: [], afterCall: 1 });
const run = (build: Run["build"], reports: ReturnType<typeof report>[]): Run => ({
  round: "r1", build, model: "claude-sonnet-5-6", startedAt: "2026-12-23T00:00:00Z", appCommit: "abc", brief: 2,
  sessions: [{ charter: "cart", title: "Cart", summary: "**Tested** it.\n- One <i>thing</i>", calls: 1, steps: 2, turns: 3, durationMs: 1000, tokens: { input: 1, cached: 1, output: 1 }, reports }],
});
const judged: Judged[] = [
  { id: "planted/cart/1", verdict: { kind: "caught", bug: "badge-counts-lines" } },
  { id: "planted/cart/2", verdict: { kind: "undecided", why: "paths-split", bugs: ["past-date"] } },
  { id: "clean/cart/1", verdict: { kind: "false-alarm", why: "same-in-clean-app" } },
];
const round: Round = {
  name: "r1",
  runs: [run("planted", [report(1, "Badge is <b>wrong</b>"), report(2, "Odd page")]), run("clean", [report(1, "Not a bug")])],
  score: scoreRound(judged, [], key),
  undecided: { "planted/cart/2": "paths-split" },
};

describe("results page", () => {
  it("REQ-SITE-001: shows catches, misses, false alarms and undecided reports", () => {
    const html = resultsPage([round], key, "");
    expect(html).toContain("Claude found 1 of 20 bugs");
    expect(html).toContain("Claude Sonnet 5.6");
    expect(html.match(/class="missed"/g)).toHaveLength(19);
    expect(html).toContain("Filed on the bug-free copy.");
    expect(html).toContain("no longer lead to this page");
    expect(html).toContain('src="runs/r1/planted/cart-1.jpg"');
    expect(html).not.toContain("Every round");
  });

  it("REQ-SITE-002: escapes everything a model wrote", () => {
    const html = resultsPage([round], key, "");
    expect(html).toContain("Badge is &lt;b&gt;wrong&lt;/b&gt;");
    expect(html).not.toContain("<b>wrong</b>");
    expect(html).toContain("<p>Tested it.</p><p>• One &lt;i&gt;thing&lt;/i&gt;</p>");
  });

  it("REQ-SITE-003: lists every round once there is more than one", () => {
    expect(resultsPage([round, { ...round, name: "r2" }], key, "")).toMatch(/Every round[\s\S]*r1[\s\S]*r2/);
    expect(() => resultsPage([], key, "")).toThrow("no round");
  });

  it("writes steps and model names in words", () => {
    const target = { role: "textbox", name: "", nth: 0 };
    expect(describeAction({ do: "fill", target, value: "LAKE10" })).toBe("Type “LAKE10” in the textbox with no label");
    expect(describeAction({ do: "click", target: { role: "button", name: "Remove", nth: 1 } })).toBe("Click “Remove” (number 2)");
    expect(modelName("claude-haiku-5-5")).toBe("Claude Haiku 5.5");
    expect(modelName("fake")).toBe("fake");
  });
});
