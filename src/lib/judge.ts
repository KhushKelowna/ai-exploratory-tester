/**
 * Decides what a bug report found, from replays alone (REQ-SCORE). No model takes part: a report is a
 * catch only if fixing one planted bug makes its evidence go away.
 */
import type { BugId } from "../app/bugs.ts";
import { hasEvidence } from "./snapshot.ts";

export interface ReplayResult {
  lines: readonly string[];
  failed: number;
}

export type Verdict =
  | { kind: "caught"; bug: BugId }
  /** The bug-free app shows the same evidence, so the report describes correct behaviour. */
  | { kind: "false-alarm"; why: "same-in-clean-app" | "not-reproduced" }
  /** Replays can't settle it: several fixes remove the evidence, none does alone, or the paths split. */
  | { kind: "undecided"; why: "several-bugs" | "no-single-bug" | "paths-split"; bugs: BugId[] };

export interface Replays {
  /** The build the report was made on. */
  reported: ReplayResult;
  clean: ReplayResult;
  /** The planted build with one bug fixed. Asked for only when needed, since each is a browser run. */
  without: (bug: BugId) => Promise<ReplayResult>;
}

export async function judge(evidence: readonly string[], replays: Replays, bugs: readonly BugId[]): Promise<Verdict> {
  const { reported, clean } = replays;
  if (!hasEvidence(reported.lines, evidence)) return { kind: "false-alarm", why: "not-reproduced" };
  if (hasEvidence(clean.lines, evidence)) return { kind: "false-alarm", why: "same-in-clean-app" };

  const causes: BugId[] = [];
  let split = false;
  const fixes = await Promise.all(bugs.map(async (bug) => ({ bug, fixed: await replays.without(bug) })));
  for (const { bug, fixed } of fixes) {
    if (hasEvidence(fixed.lines, evidence)) continue;
    causes.push(bug);
    // An earlier step no longer worked, so the evidence may be gone only because the page was never reached.
    if (fixed.failed > reported.failed) split = true;
  }
  const [first] = causes;
  if (first === undefined) return { kind: "undecided", why: "no-single-bug", bugs: [] };
  if (causes.length > 1) return { kind: "undecided", why: "several-bugs", bugs: causes };
  if (split) return { kind: "undecided", why: "paths-split", bugs: causes };
  return { kind: "caught", bug: first };
}
