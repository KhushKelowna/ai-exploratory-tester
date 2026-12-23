import { describe, expect, it } from "vitest";
import type { BugId } from "../app/bugs.ts";
import { judge, type ReplayResult } from "./judge.ts";

const page = (text: string, failed = 0): ReplayResult => ({ lines: [text], failed });
const BUGS: BugId[] = ["past-date", "saved-lost", "keep-cancels"];
const run = (reported: ReplayResult, clean: ReplayResult, fixes: Partial<Record<BugId, ReplayResult>> = {}) =>
  judge(["bad"], { reported, clean, without: (bug) => Promise.resolve(fixes[bug] ?? reported) }, BUGS);

describe("judge", () => {
  it("REQ-SCORE-003: credits the one bug whose fix removes the evidence", async () => {
    expect(await run(page("bad"), page("good"), { "saved-lost": page("good") })).toEqual({ kind: "caught", bug: "saved-lost" });
  });

  it("REQ-SCORE-004: calls it a false alarm when the clean app shows the same", async () => {
    expect(await run(page("bad"), page("bad"), { "saved-lost": page("good") })).toEqual({ kind: "false-alarm", why: "same-in-clean-app" });
  });

  it("REQ-SCORE-004: calls it a false alarm when it can't be reproduced", async () => {
    expect(await run(page("good"), page("good"))).toEqual({ kind: "false-alarm", why: "not-reproduced" });
  });

  it("REQ-SCORE-005: leaves it undecided when no single fix, or several, remove the evidence", async () => {
    expect(await run(page("bad"), page("good"))).toMatchObject({ kind: "undecided", why: "no-single-bug" });
    expect(await run(page("bad"), page("good"), { "past-date": page("good"), "saved-lost": page("good") })).toMatchObject({ why: "several-bugs", bugs: ["past-date", "saved-lost"] });
  });

  it("REQ-SCORE-005: leaves it undecided when the fixed build never reached the page", async () => {
    expect(await run(page("bad"), page("good"), { "past-date": page("other", 2) })).toMatchObject({ kind: "undecided", why: "paths-split", bugs: ["past-date"] });
  });

  it("REQ-SCORE-006: never guesses between a bug that changes an amount and one that opens the page", async () => {
    // Both are needed for "Cart (1)" on a booking made with a bad email, whichever one the report is about.
    expect(await run(page("bad"), page("good"), { "saved-lost": page("Cart (0)"), "past-date": page("Checkout") })).toMatchObject({ kind: "undecided", why: "several-bugs" });
  });
});
