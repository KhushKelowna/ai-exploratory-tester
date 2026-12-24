import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { parseAnswerKey } from "./answer-key.ts";
import { EFFORTS } from "./claude-run.ts";
import { effortPage } from "./effort-page.ts";
import { compareLevels, completeRepeats, effortText, namedBug, planJobs, wasInterrupted, type EffortJob, type EffortSession } from "./effort.ts";

const key = parseAnswerKey(parse(readFileSync(new URL("../../answer-key/bugs.yaml", import.meta.url), "utf8")));
const session = (job: EffortJob, extra: Partial<EffortSession> = {}): EffortSession => ({
  effort: job.effort, repeat: job.repeat, build: job.build, model: "claude-x", startedAt: "2026-12-24T00:00:00Z", appCommit: "abc", brief: 2, verdicts: [],
  session: { charter: job.charter, title: "T", summary: "", calls: 10, steps: 20, reports: [], turns: 3, durationMs: 60_000, tokens: { input: 1, cached: 1, output: 1000 }, listPriceUsd: 0.5 },
  ...extra,
});

describe("the plan", () => {
  it("REQ-EFFORT-002: gives each level the same sessions and takes the levels in turn", () => {
    const jobs = planJobs(3);
    expect(jobs).toHaveLength(3 * 5 * 8);
    expect(jobs.slice(0, 5).map((j) => j.effort)).toEqual([...EFFORTS]);
    expect(new Set(jobs.slice(0, 5).map((j) => `${j.build}/${j.charter}/${j.repeat}`)).size).toBe(1);
    expect(jobs.slice(0, 40).every((j) => j.repeat === 1)).toBe(true);
  });

  it("REQ-EFFORT-003: leaves out a repeat that lacks a session at any level", () => {
    const all = planJobs(2).map((j) => session(j));
    expect(completeRepeats(all)).toEqual([1, 2]);
    expect(completeRepeats(all.slice(0, -1))).toEqual([1]);
    expect(completeRepeats([])).toEqual([]);
    expect(compareLevels([], key, [])).toEqual([]);
  });
});

describe("cut-off sessions", () => {
  it("REQ-EFFORT-005: runs again after a limit or outage, and keeps what the level itself caused", () => {
    expect(wasInterrupted("Claude returned an error: You've hit your session limit")).toBe(true);
    expect(wasInterrupted("Claude returned an error: API Error: 529 Overloaded")).toBe(true);
    expect(wasInterrupted("Claude returned an error: response exceeded the 32000 output token maximum")).toBe(false);
    expect(wasInterrupted("Claude's output has no start or no result")).toBe(false);
    expect(wasInterrupted(undefined)).toBe(false);
  });
});

describe("the comparison", () => {
  it("REQ-EFFORT-007, REQ-EFFORT-008: averages the repeats and keeps each one", () => {
    const all = planJobs(2).map((j) =>
      session(j, j.effort === "max" && j.build === "planted" && j.charter === "cart" && j.repeat === 2
        ? { verdicts: [{ id: "planted/cart/1", verdict: { kind: "caught", bug: "past-date" } }, { id: "planted/cart/2", verdict: { kind: "caught", bug: "past-date" } }, { id: "planted/cart/3", verdict: { kind: "false-alarm", why: "same-in-clean-app" } }] }
        : {}),
    );
    const levels = compareLevels(all, key, []);
    expect(levels.map((l) => l.effort)).toEqual([...EFFORTS]);
    const max = levels.at(-1);
    expect(max?.repeats.map((r) => r.score.caught.length)).toEqual([0, 1]);
    expect(max?.mean).toMatchObject({ caught: 0.5, falseAlarms: 0.5, listPriceUsd: 4, outputTokens: 8000, minutes: 8, calls: 80 });
    expect(max?.caughtIn["past-date"]).toBe(1);
    expect(effortText(levels)).toContain("| max | 0, 1 | 0.5 |");
    expect(effortText([])).toContain("No repeat");
  });
});

describe("the page", () => {
  it("REQ-EFFORT-007, REQ-EFFORT-008: shows every repeat and says usage wasn't billed", () => {
    const levels = compareLevels(planJobs(2).map((j) => session(j)), key, []);
    const html = effortPage(levels, key, "claude-sonnet-5-6", { title: "A <b>finding</b>", text: ["Why."] }, "");
    expect(html).toContain("A &lt;b&gt;finding&lt;/b&gt;");
    expect(html).toContain("0 of 20 proved in 2 repeats");
    expect(html).toContain("weren't billed that way");
    expect(html).toContain("80 sessions in all");
    expect(html.match(/<i><\/i>/g)).toHaveLength(10);
    expect(() => effortPage([], key, "x", { title: "t", text: ["t"] }, "")).toThrow("No repeat");
  });
});

describe("bugs a report describes", () => {
  it("REQ-EFFORT-009: credits a title only when replay still suspects that bug", () => {
    const titles = [{ bug: "address-optional" as const, pattern: "address" }];
    const undecided = (bugs: ("address-optional" | "past-date")[]) => ({ kind: "undecided" as const, why: "several-bugs" as const, bugs });
    expect(namedBug("Booked with no Address", undecided(["past-date", "address-optional"]), titles)).toBe("address-optional");
    expect(namedBug("Booked with no address", undecided(["past-date"]), titles)).toBeNull();
    expect(namedBug("Booked with no address", { kind: "false-alarm", why: "same-in-clean-app" }, titles)).toBe("address-optional");
    expect(namedBug("Something else", { kind: "false-alarm", why: "same-in-clean-app" }, titles)).toBeNull();
    expect(namedBug("Something else", { kind: "caught", bug: "past-date" }, titles)).toBe("past-date");
  });
});
