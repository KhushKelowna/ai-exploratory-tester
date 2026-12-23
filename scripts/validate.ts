/** Checks the answer key and proves every planted bug by replay (REQ-KEY-003). */
import { Driver } from "../src/browser/driver.ts";
import { judgeReport } from "../src/browser/judge-report.ts";
import { readAnswerKey } from "./files.ts";

const key = await readAnswerKey();
const shared = await Driver.launch();
let wrong = 0;
try {
  const results = await Promise.all(
    key.map(async (bug) => ({ bug, verdict: await judgeReport(shared, "planted", { actions: bug.proof.steps, evidence: bug.proof.evidence }) })),
  );
  for (const { bug, verdict } of results) {
    const ok = verdict.kind === "caught" && verdict.bug === bug.id;
    if (!ok) wrong += 1;
    console.log(`${ok ? "ok   " : "WRONG"} ${bug.id}${ok ? "" : ` -> ${JSON.stringify(verdict)}`}`);
  }
} finally {
  await shared.browser.close();
}
console.log(wrong === 0 ? `All ${key.length} planted bugs are proved.` : `${wrong} of ${key.length} proofs are wrong.`);
process.exitCode = wrong === 0 ? 0 : 1;
