/** Renders the results page (REQ-SITE). Pure: rounds in, HTML out. */
import type { PlantedBug } from "./answer-key.ts";
import type { RecordedReport, Run } from "./run-file.ts";
import type { Score, ScoredReport } from "./score.ts";
import type { Action } from "./snapshot.ts";

export interface Round {
  name: string;
  runs: readonly Run[];
  score: Score;
  /** Why replay couldn't settle a report, by report. */
  undecided: Readonly<Record<string, keyof typeof UNDECIDED>>;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const REPO = "https://github.com/KhushKelowna/ai-exploratory-tester";

/** "claude-sonnet-5-6" becomes "Claude Sonnet 5.6". */
export function modelName(id: string): string {
  const [, family, version] = /^claude-([a-z]+)-(\d+(?:-\d{1,2})?)(?:-\d{8})?$/.exec(id) ?? [];
  return family && version ? `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)} ${version.replace("-", ".")}` : id;
}

export function describeAction(action: Action): string {
  if (action.do === "reload") return "Reload the page";
  if (action.do === "open") return `Open ${action.route}`;
  const { name, role, nth } = action.target;
  const what = `${name === "" ? `the ${role} with no label` : `“${name}”`}${nth > 0 ? ` (number ${nth + 1})` : ""}`;
  if (action.do === "click") return `Click ${what}`;
  if (action.do === "choose") return `Choose “${action.value}” in ${what}`;
  return action.value === "" ? `Clear ${what}` : `Type “${action.value}” in ${what}`;
}

interface Found {
  scored: ScoredReport;
  report: RecordedReport;
}

function allReports(round: Round): Found[] {
  const byId = new Map<string, RecordedReport>(round.runs.flatMap((run) => run.sessions.flatMap((s) => s.reports.map((r) => [`${run.build}/${s.charter}/${r.n}`, r] as const))));
  return round.score.reports.flatMap((scored) => {
    const report = byId.get(scored.id);
    return report ? [{ scored, report }] : [];
  });
}

const anchor = (id: string) => id.replaceAll("/", "-");
const shot = (round: Round, id: string) => {
  const [build = "", charter = "", n = ""] = id.split("/");
  return `runs/${round.name}/${build}/${charter}-${n}.jpg`;
};

function reportHtml(round: Round, { scored, report }: Found, note: string): string {
  const ruling = scored.ruling ? `<p class="ruling"><b>Ruled by ${esc(scored.ruling.by)}:</b> ${esc(scored.ruling.why)}</p>` : "";
  return `<article class="report" id="${anchor(scored.id)}">
  <a class="shot" href="${shot(round, scored.id)}"><img src="${shot(round, scored.id)}" alt="The app when Claude filed this report" width="1100" height="900" loading="lazy"></a>
  <div>
    <h3>${esc(report.title)}</h3>
    ${note}
    <dl><dt>Expected</dt><dd>${esc(report.expected)}</dd><dt>What happened</dt><dd>${esc(report.actual)}</dd></dl>
    <p class="quoted">Evidence quoted from the page</p>
    <pre>${report.evidence.map(esc).join("\n")}</pre>
    ${ruling}
    <details><summary>${plural(report.actions.length, "recorded step")}</summary><ol>${report.actions.map((a) => `<li>${esc(describeAction(a))}</li>`).join("")}</ol></details>
  </div>
</article>`;
}

function board(round: Round, key: readonly PlantedBug[]): string {
  const levels = [
    ["easy", "Easy", "Seen by using the page once"],
    ["medium", "Medium", "Needs a deliberate second step"],
    ["hard", "Hard", "Needs a limit or a sum worked out"],
  ] as const;
  return `<div class="board">${levels
    .map(([level, name, meaning]) => {
      const { caught, planted } = round.score.byDifficulty[level];
      const rows = key.filter((b) => b.difficulty === level).map((bug) => {
        const by = round.score.reports.find((r) => r.outcome === "caught" && r.bug === bug.id);
        return by
          ? `<li class="caught"><a href="#${anchor(by.id)}">${esc(bug.title)}</a></li>`
          : `<li class="missed"><span>${esc(bug.title)}</span> <em>missed</em></li>`;
      });
      return `<section><h3>${name} <b>${caught} of ${planted}</b></h3><p>${meaning}</p><ul>${rows.join("")}</ul></section>`;
    })
    .join("")}</div>`;
}

function group(title: string, intro: string, items: readonly string[]): string {
  return items.length === 0 ? "" : `<section class="group"><h2>${title}</h2><p class="intro">${intro}</p>${items.join("")}</section>`;
}

/** The model's summary as plain paragraphs: its Markdown marks are dropped, its words kept. */
const summaryHtml = (summary: string) =>
  summary.split(/\n+/).map((line) => line.replace(/\*\*|`|^#+\s*/g, "").replace(/^\s*[-*]\s+/, "• ").trim()).filter(Boolean).map((line) => `<p>${esc(line)}</p>`).join("");

function sessionsHtml(round: Round): string {
  const rows = round.runs.flatMap((run) =>
    run.sessions.map((s) => `<tr><td>${esc(s.title)}${s.error ? "<br><b>Broke off early</b>" : ""}</td><td>${run.build === "clean" ? "Bug-free copy" : "App with bugs"}</td><td class="n">${s.steps}</td><td class="n">${s.reports.length}</td><td class="n">${Math.round(s.durationMs / 1000)}</td><td><details><summary>Read it</summary>${summaryHtml(s.summary || "None.")}</details></td></tr>`),
  );
  return `<section class="group"><h2>What each session did</h2>
<p class="intro">Claude worked through four missions on each build, with the same brief both times. Its summaries are in its own words.</p>
<div class="scroll"><table><thead><tr><th>Mission</th><th>Build</th><th class="n">Steps</th><th class="n">Reports</th><th class="n">Seconds</th><th>Claude's summary</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></section>`;
}

function roundsHtml(rounds: readonly Round[]): string {
  if (rounds.length < 2) return "";
  const rows = rounds.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(modelName(r.runs[0]?.model ?? ""))}</td><td class="n">${r.runs[0]?.brief ?? 1}</td><td class="n">${r.score.caught.length} of ${r.score.planted}</td><td class="n">${r.score.falseAlarms}</td><td class="n">${r.score.cleanFalseAlarms}</td><td class="n">${r.score.undecided}</td></tr>`);
  return `<section class="group"><h2>Every round</h2><p class="intro">All recorded rounds, good and bad. The page above shows the latest. Brief is the version of the instructions and tools Claude was given.</p><div class="scroll"><table><thead><tr><th>Round</th><th>Model</th><th class="n">Brief</th><th class="n">Caught</th><th class="n">False alarms</th><th class="n">On the bug-free copy</th><th class="n">Undecided</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></section>`;
}

const UNDECIDED = {
  "several-bugs": "Fixing any one of several planted bugs makes this evidence go away, so replay can't say which one the report is about.",
  "no-single-bug": "The bug-free copy doesn't show this, but no single fix removes it either.",
  "paths-split": "With the bug fixed, the recorded steps no longer lead to this page, so replay can't compare them.",
} as const;

export function resultsPage(rounds: readonly Round[], key: readonly PlantedBug[], style: string, effort = false): string {
  const round = rounds.at(-1);
  if (!round) throw new Error("There is no round to show");
  const { score } = round;
  const found = allReports(round);
  const pick = (outcome: ScoredReport["outcome"], build?: string) => found.filter((f) => f.scored.outcome === outcome && (!build || f.scored.id.startsWith(`${build}/`)));
  const bugOf = (id: string | undefined) => key.find((b) => b.id === id);
  const planted = (f: Found) => `<p class="planted"><b>Planted bug:</b> ${esc(bugOf(f.scored.bug)?.title ?? "")}</p>`;
  const model = modelName(round.runs[0]?.model ?? "Claude");
  const stat = (n: number, text: string) => `<li><b>${n}</b> ${text}</li>`;

  const [first] = pick("caught");
  const hero = first
    ? `<figure><img src="${shot(round, first.scored.id)}" alt="The rental shop as Claude saw it when it filed a report" width="1100" height="900"><figcaption>One of its reports: “<a href="#${anchor(first.scored.id)}">${esc(first.report.title)}</a>”</figcaption></figure>`
    : "";

  const missed = score.missed.map((id) => {
    const bug = bugOf(id);
    return bug ? `<li><b>${esc(bug.title)}.</b> The rule: ${esc(bug.rule)}</li>` : "";
  });

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI exploratory tester: ${score.caught.length} of ${score.planted} planted bugs found</title>
<meta name="description" content="Claude explores a demo app with ${score.planted} planted bugs. See what it caught, what it missed and its false alarms.">
<style>${style}</style>
</head>
<body>
<header><div>
  <h1>Claude found ${score.caught.length} of ${score.planted} bugs we hid in an app</h1>
  <p>${esc(model)} explored a small rental shop through a browser, with the shop's rules in hand. It wasn't told whether the app had any bugs. Every report it filed was then checked by replay.</p>
  <ul class="stats">
    ${stat(score.missed.length, `planted ${score.missed.length === 1 ? "bug" : "bugs"} missed`)}
    ${stat(score.falseAlarms, `false ${score.falseAlarms === 1 ? "alarm" : "alarms"} on the app with bugs`)}
    ${stat(score.cleanFalseAlarms, `false ${score.cleanFalseAlarms === 1 ? "alarm" : "alarms"} on a bug-free copy`)}
  </ul>
  <p class="links"><a class="main" href="app/">Try the app with the bugs</a><a href="app/?build=clean">Bug-free copy</a>${effort ? '<a href="effort/">Effort levels compared</a>' : ""}<a href="${REPO}">Source on GitHub</a></p>
</div>${hero}</header>
<main>
<section class="group"><h2>The planted bugs</h2>${board(round, key)}</section>
<section class="group how"><h2>How a report is judged</h2>
<p>No model marks this work. The steps of each report are recorded by the browser, then replayed on other builds of the same app:</p>
<ul><li>If fixing exactly one planted bug makes the evidence disappear, that bug was <b>caught</b>.</li>
<li>If the bug-free copy shows the same thing, the report was a <b>false alarm</b>.</li>
<li>If replay can't pin it on one bug, the report is <b>undecided</b> and counts as neither.</li></ul></section>
${group("What Claude caught", "Its first report of each planted bug, in its own words.", pick("caught").map((f) => reportHtml(round, f, planted(f))))}
${missed.length > 0 ? `<section class="group"><h2>What Claude missed</h2><ul class="plain">${missed.join("")}</ul></section>` : ""}
${group("False alarms", "Reports whose evidence the bug-free app shows too, or that couldn't be reproduced.", [...pick("false-alarm", "planted"), ...pick("false-alarm", "clean")].map((f) => reportHtml(round, f, `<p class="planted">${f.scored.id.startsWith("clean/") ? "Filed on the bug-free copy." : "Filed on the app with bugs."}</p>`)))}
${group("Real bugs nobody planted", "Defects in the demo app itself, confirmed by a person.", pick("unplanted-bug").map((f) => reportHtml(round, f, "")))}
${group("Undecided", "Replay couldn't pin these on one bug, usually because the evidence depends on two bugs at once.", pick("undecided").map((f) => {
    const why = round.undecided[f.scored.id];
    return reportHtml(round, f, why ? `<p class="planted">${UNDECIDED[why]}</p>` : "");
  }))}
${group("Repeats", "Further reports of a bug that was already caught. The four sessions don't know about each other.", pick("duplicate").map((f) => reportHtml(round, f, planted(f))))}
${sessionsHtml(round)}
${roundsHtml(rounds)}
</main>
<footer><p>The shop, its data and its bugs are made up. Built with <a href="${REPO}">Claude Code</a>.</p></footer>
</body>
</html>
`;
}
