import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { parseAnswerKey } from "./answer-key.ts";
import { scoreRound, scoreText, type Judged } from "./score.ts";

const key = parseAnswerKey(parse(readFileSync(new URL("../../answer-key/bugs.yaml", import.meta.url), "utf8")));
const judged: Judged[] = [
  { id: "planted/finding/1", verdict: { kind: "caught", bug: "search-case" } },
  { id: "planted/finding/2", verdict: { kind: "false-alarm", why: "same-in-clean-app" } },
  { id: "planted/cart/1", verdict: { kind: "caught", bug: "search-case" } },
  { id: "planted/cart/2", verdict: { kind: "undecided", why: "several-bugs", bugs: ["promo-stacks", "delivery-untaxed"] } },
  { id: "clean/cart/1", verdict: { kind: "false-alarm", why: "same-in-clean-app" } },
];

describe("a round's result", () => {
  it("REQ-RESULT-001, REQ-RESULT-002: counts catches, misses, alarms and repeats", () => {
    const score = scoreRound(judged, [], key);
    expect(score).toMatchObject({ planted: 20, caught: ["search-case"], falseAlarms: 1, cleanFalseAlarms: 1, cleanReports: 1, duplicates: 1, undecided: 1, unplanted: 0 });
    expect(score.missed).toHaveLength(19);
    expect(score.byDifficulty.easy).toEqual({ caught: 1, planted: 5 });
    expect(scoreText("r", score)).toContain("Caught **1 of 20**");
  });

  it("REQ-RESULT-004: a person's ruling replaces the verdict and is shown", () => {
    const by = { why: "Shown by hand in the app.", by: "Harry" };
    const score = scoreRound(judged, [
      { report: "planted/cart/2", ruling: { kind: "caught", bug: "promo-stacks" }, ...by },
      { report: "clean/cart/1", ruling: { kind: "unplanted-bug" }, ...by },
    ], key);
    expect(score.caught).toEqual(["search-case", "promo-stacks"]);
    expect(score).toMatchObject({ undecided: 0, unplanted: 1, cleanFalseAlarms: 0 });
    expect(scoreText("r", score)).toContain("ruled by a person");
    expect(() => scoreRound(judged, [{ report: "planted/x/9", ruling: { kind: "false-alarm" }, ...by }], key)).toThrow("not in this round");
  });
});
