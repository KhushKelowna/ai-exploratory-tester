/**
 * Compares the effort levels from the saved sessions (REQ-EFFORT-006). With --check it also replays the
 * reports and fails if a saved verdict no longer holds; --level and --half check a part, so CI can share it out.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { Driver } from "../src/browser/driver.ts";
import { judgeReport } from "../src/browser/judge-report.ts";
import { compareLevels, effortText, jobName } from "../src/lib/effort.ts";
import { at, readAnswerKey, readEffortSessions, readTitles } from "./files.ts";

const { values } = parseArgs({ options: { check: { type: "boolean", default: false }, level: { type: "string" }, half: { type: "string" } } });
const sessions = await readEffortSessions();
if (values.check) {
  const shared = await Driver.launch();
  try {
    for (const s of sessions.filter((x) => (!values.level || x.effort === values.level) && (!values.half || x.repeat % 2 === Number(values.half) % 2))) {
      const again = await Promise.all(s.session.reports.map(async (r) => ({ id: `${s.build}/${s.session.charter}/${r.n}`, verdict: await judgeReport(shared, s.build, r) })));
      if (JSON.stringify(again) === JSON.stringify(s.verdicts)) continue;
      console.error(`${jobName({ ...s, charter: s.session.charter })}: the saved verdicts don't match what the replays show`);
      process.exitCode = 1;
    }
  } finally {
    await shared.browser.close();
  }
}
const text = effortText(compareLevels(sessions, await readAnswerKey(), await readTitles()));
await mkdir(at("reports"), { recursive: true });
await writeFile(at("reports/effort.md"), text);
console.log(text);
