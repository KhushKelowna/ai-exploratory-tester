/** Renders the effort comparison page (REQ-EFFORT-007, REQ-EFFORT-008). Pure: numbers in, HTML out. */
import type { PlantedBug } from "./answer-key.ts";
import type { LevelResult } from "./effort.ts";
import { esc, modelName, plural, REPO } from "./site.ts";

export interface Finding {
  title: string;
  /** Paragraphs under the title. */
  text: readonly string[];
}

const one = (n: number) => n.toFixed(1);
const usd = (n: number) => `$${n.toFixed(2)}`;
const percent = (share: number) => `${(share * 100).toFixed(2)}%`;

/** A dot for every repeat, piled up where repeats tie, and a line at the average. */
function dots(level: LevelResult, from: number, planted: number): string {
  const place = (n: number) => percent((n - from) / (planted - from));
  const counts = new Map<number, number>();
  for (const r of level.repeats) counts.set(r.score.caught.length, (counts.get(r.score.caught.length) ?? 0) + 1);
  const piles = [...counts].sort(([a], [b]) => a - b).map(([caught, times]) => {
    const tip = `${caught} of ${planted} proved in ${plural(times, "repeat")}`;
    return `<span class="pile" style="left:${place(caught)}" tabindex="0" role="img" aria-label="${tip}" data-tip="${tip}">${"<i></i>".repeat(times)}</span>`;
  });
  return `<div class="dots">${piles.join("")}<b class="avg" style="left:${place(level.mean.caught)}"></b></div>`;
}

function chart(levels: readonly LevelResult[], planted: number): string {
  const lowest = Math.min(...levels.flatMap((l) => l.repeats.map((r) => r.score.caught.length)));
  const from = Math.max(0, Math.floor((lowest - 1) / 5) * 5);
  const most = Math.max(...levels.map((l) => l.mean.listPriceUsd));
  const ticks = Array.from({ length: (planted - from) / 5 + 1 }, (_, i) => from + i * 5);
  const rows = levels.map((l) => `<div class="level"><h3>${l.effort}</h3>${dots(l, from, planted)}<p class="value"><b>${one(l.mean.caught)}</b></p>
<div class="use"><span style="width:${percent(l.mean.listPriceUsd / most)}"></span></div><p class="value"><b>${usd(l.mean.listPriceUsd)}</b></p></div>`);
  return `<div class="chart">
<div class="level heads"><span></span><p>Bugs proved, of ${planted}. One dot per repeat, line at the average</p><span></span><p>Usage of one repeat</p><span></span></div>
${rows.join("\n")}
<div class="level axis" aria-hidden="true"><span></span><div class="dots">${ticks.map((t) => `<span style="left:${percent((t - from) / (planted - from))}">${t}</span>`).join("")}</div><span></span><span></span><span></span></div>
</div>`;
}

function averages(levels: readonly LevelResult[]): string {
  const rows = levels.map(({ effort, repeats, mean: m, provedShare }) => {
    const caught = repeats.map((r) => r.score.caught.length);
    return `<tr><th scope="row">${effort}</th><td class="n">${one(m.caught)}</td><td class="n">${Math.min(...caught)} to ${Math.max(...caught)}</td><td class="n">${one(m.described)}</td><td class="n">${Math.round(provedShare * 100)}%</td><td class="n">${one(m.cleanReports)}</td><td class="n">${usd(m.listPriceUsd)}</td><td class="n">${Math.round(m.outputTokens / 1000)}k</td><td class="n">${one(m.minutes)}</td><td class="n">${Math.round(m.calls)}</td></tr>`;
  });
  return `<div class="scroll"><table class="numbers"><thead><tr><th>Effort</th><th class="n">Bugs proved</th><th class="n">Lowest to highest</th><th class="n">Bugs described</th><th class="n">Reports proved</th><th class="n">Reports on the bug-free copy</th><th class="n">Usage at list price</th><th class="n">Tokens written</th><th class="n">Minutes</th><th class="n">Uses of the app, of 320</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function byBug(levels: readonly LevelResult[], key: readonly PlantedBug[]): string {
  const total = levels[0]?.repeats.length ?? 0;
  const all = (bug: PlantedBug) => levels.reduce((n, l) => n + l.caughtIn[bug.id], 0);
  const rows = [...key].sort((a, b) => all(a) - all(b)).map((bug) => {
    const cells = levels.map((l) => {
      const n = l.caughtIn[bug.id];
      return `<td class="heat${n / total > 0.55 ? " strong" : ""}" style="--share:${percent(n / total)}">${n}</td>`;
    });
    return `<tr><th scope="row">${esc(bug.title)}</th><td>${bug.difficulty}</td>${cells.join("")}</tr>`;
  });
  return `<div class="scroll"><table class="bugs"><thead><tr><th>Planted bug</th><th>Difficulty</th>${levels.map((l) => `<th class="c">${l.effort}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

export function effortPage(levels: readonly LevelResult[], key: readonly PlantedBug[], model: string, finding: Finding, style: string): string {
  const total = levels[0]?.repeats.length ?? 0;
  if (total === 0) throw new Error("No repeat is complete at every level");
  const sessions = total * levels.length * 8;
  const everyRepeat = levels.map((l) => `<tr><th scope="row">${l.effort}</th>${l.repeats.map((r) => `<td class="n">${r.score.caught.length}</td>`).join("")}</tr>`).join("");
  const brokeOff = levels.flatMap((l) => l.repeats).reduce((n, r) => n + r.brokeOff, 0);
  const unexplained = levels.reduce((n, l) => n + l.unexplained, 0);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Claude's effort levels compared on 20 planted bugs</title>
<meta name="description" content="${esc(finding.title)}. The same test at five effort levels, ${total} times each.">
<style>${style}</style>
</head>
<body>
<header class="plain-head"><div>
  <h1>${esc(finding.title)}</h1>
  ${finding.text.map((t) => `<p>${esc(t)}</p>`).join("\n  ")}
  <p class="links"><a href="../">The exploratory tester</a><a href="${REPO}">Source on GitHub</a></p>
</div></header>
<main>
<section class="group"><h2>What more effort buys</h2>
${chart(levels, key.length)}
</section>
<section class="group"><h2>The averages</h2><p class="intro">For one repeat: four missions on the app with bugs and four on the bug-free copy. Usage is what the sessions would cost at API list prices. They ran on a Claude plan and weren't billed that way.</p>
<p class="intro">A bug is <b>proved</b> when replaying a report shows that fixing that one bug makes the evidence go away. It is <b>described</b> when it was proved, or when a report's title names it but its evidence can't settle it, for example because two bugs show on the same page.</p>${averages(levels)}</section>
<section class="group"><h2>Which bugs each level proves</h2><p class="intro">Repeats out of ${total} in which each planted bug was proved, hardest to catch first.</p>${byBug(levels, key)}</section>
<section class="group"><h2>Every repeat</h2><p class="intro">Planted bugs proved in each one.</p><div class="scroll"><table class="numbers"><thead><tr><th>Effort</th>${levels[0]?.repeats.map((r) => `<th class="n">${r.repeat}</th>`).join("") ?? ""}</tr></thead><tbody>${everyRepeat}</tbody></table></div></section>
<section class="group how"><h2>How the test was kept fair</h2>
<ul><li>${esc(modelName(model))} got the same brief, tools, app and limit of 40 uses at every level. Only the effort setting changed.</li>
<li>The levels took turns through the day, for ${sessions} sessions in all.</li>
<li>No model marks the work. Every report is replayed with each bug fixed in turn.</li>
<li>Claude wasn't told whether the app had bugs.${brokeOff > 0 ? ` ${plural(brokeOff, "session")} broke off early and still count.` : ""}</li></ul>
<h2 class="limits">What it doesn't show</h2>
<ul><li>This is one small app with clear written rules, and one model. A harder job could reward more effort.</li>
<li>The limit of 40 uses holds back the higher levels most, because they would test for longer.</li>
<li>Which bug an unproved report describes was read from its title by patterns Claude wrote, not by replay. ${unexplained === 0 ? "Every report named a real planted bug." : `${plural(unexplained, "report")} named no planted bug.`}</li></ul></section>
</main>
<footer><p>The shop, its data and its bugs are made up. Built with <a href="${REPO}">Claude Code</a>.</p></footer>
</body>
</html>
`;
}
