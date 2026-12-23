/**
 * Judges every report in every round by replay and writes runs/<round>/verdicts.json (REQ-SCORE-002).
 * With --check it writes nothing and fails if a committed verdict no longer holds.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { Driver } from "../src/browser/driver.ts";
import { judgeReport } from "../src/browser/judge-report.ts";
import { scoreRound, scoreText, type Judged } from "../src/lib/score.ts";
import { at, listRounds, readAnswerKey, readRulings, readRuns, readVerdicts } from "./files.ts";

const check = process.argv.includes("--check");
const key = await readAnswerKey();
const shared = await Driver.launch();
const summaries: string[] = [];
try {
  for (const round of await listRounds()) {
    const claims = (await readRuns(round)).flatMap((run) =>
      run.sessions.flatMap((s) => s.reports.map((r) => ({ id: `${run.build}/${s.charter}/${r.n}`, build: run.build, report: r }))),
    );
    const judged: Judged[] = await Promise.all(claims.map(async ({ id, build, report }) => ({ id, verdict: await judgeReport(shared, build, report) })));
    if (check) {
      const same = JSON.stringify(await readVerdicts(round)) === JSON.stringify(judged);
      if (!same) {
        console.error(`runs/${round}/verdicts.json doesn't match what the replays show. Run npm run score.`);
        process.exitCode = 1;
      }
    } else await writeFile(at(`runs/${round}/verdicts.json`), `${JSON.stringify(judged, null, 2)}\n`);
    summaries.push(scoreText(round, scoreRound(judged, await readRulings(round), key)));
  }
} finally {
  await shared.browser.close();
}
await mkdir(at("reports"), { recursive: true });
const text = summaries.join("\n") || "No rounds recorded yet.\n";
await writeFile(at("reports/summary.md"), text);
console.log(text);
