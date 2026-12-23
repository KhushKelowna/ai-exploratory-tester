/** Runs the replays a verdict needs. */
import type { Browser } from "playwright";
import { BUG_IDS } from "../app/bugs.ts";
import { judge, type Verdict } from "../lib/judge.ts";
import type { Action } from "../lib/snapshot.ts";
import { replay } from "./driver.ts";

export interface Claim {
  actions: readonly Action[];
  evidence: readonly string[];
}

export async function judgeReport(shared: { browser: Browser; html: string }, build: string, claim: Claim): Promise<Verdict> {
  const [reported, clean] = await Promise.all([replay(shared, build, claim.actions), replay(shared, "clean", claim.actions)]);
  return judge(claim.evidence, { reported, clean, without: (bug) => replay(shared, `planted-without:${bug}`, claim.actions) }, BUG_IDS);
}
