/** Builds the public site into site/: the results page, the screenshots and the demo app (REQ-SITE). */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { buildApp } from "../src/browser/build-app.ts";
import { compareLevels } from "../src/lib/effort.ts";
import { effortPage } from "../src/lib/effort-page.ts";
import { scoreRound } from "../src/lib/score.ts";
import { resultsPage, type Round } from "../src/lib/site.ts";
import { at, listRounds, readAnswerKey, readEffortSessions, readFinding, readTitles, readRulings, readRuns, readVerdicts } from "./files.ts";

const key = await readAnswerKey();
const rounds: Round[] = [];
for (const name of await listRounds()) {
  const verdicts = await readVerdicts(name);
  if (!verdicts) throw new Error(`runs/${name} has no verdicts. Run npm run score.`);
  const undecided = Object.fromEntries(verdicts.flatMap((v) => (v.verdict.kind === "undecided" ? [[v.id, v.verdict.why] as const] : [])));
  rounds.push({ name, runs: await readRuns(name), score: scoreRound(verdicts, await readRulings(name), key), undecided });
}
rounds.sort((a, b) => (a.runs[0]?.startedAt ?? "").localeCompare(b.runs[0]?.startedAt ?? ""));

await rm(at("site"), { recursive: true, force: true });
await mkdir(at("site/app"), { recursive: true });
await writeFile(at("site/app/index.html"), await buildApp());
const style = await readFile(at("src/lib/site.css"), "utf8");
const sessions = await readEffortSessions();
const levels = compareLevels(sessions, key, await readTitles());
await writeFile(at("site/index.html"), resultsPage(rounds, key, style, levels.length > 0));
if (levels.length > 0) {
  await mkdir(at("site/effort"), { recursive: true });
  await writeFile(at("site/effort/index.html"), effortPage(levels, key, sessions[0]?.model ?? "Claude", await readFinding(), style));
}
const latest = rounds.at(-1);
if (latest) await cp(at(`runs/${latest.name}`), at(`site/runs/${latest.name}`), { recursive: true, filter: (path) => !/\.(json|yaml)$/.test(path) });
console.log(`Built site/ from ${rounds.length} round(s)`);
