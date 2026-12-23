/** Turns verdicts into the round's result (REQ-RESULT). Pure. */
import { z } from "zod";
import { BUG_IDS, type BugId } from "../app/bugs.ts";
import type { PlantedBug } from "./answer-key.ts";

const Bug = z.enum(BUG_IDS);
export const VerdictSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("caught"), bug: Bug }),
  z.strictObject({ kind: z.literal("false-alarm"), why: z.enum(["same-in-clean-app", "not-reproduced"]) }),
  z.strictObject({ kind: z.literal("undecided"), why: z.enum(["several-bugs", "no-single-bug", "paths-split"]), bugs: z.array(Bug) }),
]);

/** One report's verdict. `id` is <build>/<charter>/<n>. */
export const JudgedSchema = z.strictObject({ id: z.string(), verdict: VerdictSchema });
export type Judged = z.infer<typeof JudgedSchema>;

/** A person's ruling on a report, always with a reason (REQ-RESULT-004). */
export const RulingSchema = z.strictObject({
  report: z.string(),
  ruling: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("caught"), bug: Bug }),
    z.strictObject({ kind: z.literal("false-alarm") }),
    /** A real defect in the app that nobody planted. */
    z.strictObject({ kind: z.literal("unplanted-bug") }),
  ]),
  why: z.string().min(10),
  by: z.string().min(1),
});
export type Ruling = z.infer<typeof RulingSchema>;

export type Outcome = "caught" | "duplicate" | "false-alarm" | "undecided" | "unplanted-bug";
export interface ScoredReport {
  id: string;
  outcome: Outcome;
  bug?: BugId;
  ruling?: Ruling;
}

export interface Score {
  planted: number;
  caught: BugId[];
  missed: BugId[];
  byDifficulty: Record<PlantedBug["difficulty"], { caught: number; planted: number }>;
  falseAlarms: number;
  undecided: number;
  duplicates: number;
  unplanted: number;
  /** Reports on the bug-free copy that were wrong. */
  cleanFalseAlarms: number;
  cleanReports: number;
  reports: ScoredReport[];
}

export function scoreRound(judged: readonly Judged[], rulings: readonly Ruling[], key: readonly PlantedBug[]): Score {
  const unknown = rulings.find((r) => !judged.some((j) => j.id === r.report));
  if (unknown) throw new Error(`A ruling is about ${unknown.report}, which is not in this round`);

  const caught = new Set<BugId>();
  const reports = judged.map(({ id, verdict }): ScoredReport => {
    const ruling = rulings.find((r) => r.report === id);
    const final = ruling?.ruling ?? verdict;
    const extra = ruling ? { ruling } : {};
    if (final.kind !== "caught") return { id, outcome: final.kind, ...extra };
    const outcome = caught.has(final.bug) ? "duplicate" : "caught";
    caught.add(final.bug);
    return { id, outcome, bug: final.bug, ...extra };
  });
  const onPlanted = reports.filter((r) => r.id.startsWith("planted/"));
  const onClean = reports.filter((r) => r.id.startsWith("clean/"));
  const count = (list: readonly ScoredReport[], outcome: Outcome) => list.filter((r) => r.outcome === outcome).length;
  const level = (difficulty: PlantedBug["difficulty"]) => {
    const bugs = key.filter((b) => b.difficulty === difficulty);
    return { planted: bugs.length, caught: bugs.filter((b) => caught.has(b.id)).length };
  };
  return {
    planted: key.length,
    caught: key.filter((b) => caught.has(b.id)).map((b) => b.id),
    missed: key.filter((b) => !caught.has(b.id)).map((b) => b.id),
    byDifficulty: { easy: level("easy"), medium: level("medium"), hard: level("hard") },
    falseAlarms: count(onPlanted, "false-alarm"),
    undecided: count(reports, "undecided"),
    duplicates: count(reports, "duplicate"),
    unplanted: count(reports, "unplanted-bug"),
    cleanFalseAlarms: count(onClean, "false-alarm"),
    cleanReports: onClean.length,
    reports,
  };
}

export function scoreText(round: string, score: Score): string {
  return [
    `# ${round}`,
    "",
    `- Caught **${score.caught.length} of ${score.planted}** planted bugs (easy ${score.byDifficulty.easy.caught}/${score.byDifficulty.easy.planted}, medium ${score.byDifficulty.medium.caught}/${score.byDifficulty.medium.planted}, hard ${score.byDifficulty.hard.caught}/${score.byDifficulty.hard.planted})`,
    `- False alarms: **${score.falseAlarms}** on the app with bugs, **${score.cleanFalseAlarms}** on the bug-free copy`,
    `- Undecided: ${score.undecided}. Repeats of a bug already caught: ${score.duplicates}. Real bugs nobody planted: ${score.unplanted}`,
    `- Missed: ${score.missed.join(", ") || "none"}`,
    "",
    ...score.reports.map((r) => `- ${r.id}: ${r.outcome}${r.bug ? ` (${r.bug})` : ""}${r.ruling ? ", ruled by a person" : ""}`),
    "",
  ].join("\n");
}
