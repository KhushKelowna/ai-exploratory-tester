/** Compares the effort levels (REQ-EFFORT). Pure: recorded sessions in, numbers out. */
import { z } from "zod";
import { BUG_IDS, type BugId } from "../app/bugs.ts";
import type { PlantedBug } from "./answer-key.ts";
import { CHARTERS } from "./charters.ts";
import { EFFORTS, type Effort } from "./claude-run.ts";
import { SessionSchema } from "./run-file.ts";
import { JudgedSchema, scoreRound, type Judged, type Score } from "./score.ts";

export const BUILDS = ["planted", "clean"] as const;

/** One session, as committed under effort/sessions/. */
export const EffortSessionSchema = z.strictObject({
  effort: z.enum(EFFORTS),
  repeat: z.number().int().min(1),
  build: z.enum(BUILDS),
  model: z.string(),
  startedAt: z.string(),
  appCommit: z.string(),
  brief: z.number().int(),
  session: SessionSchema,
  verdicts: z.array(JudgedSchema),
});
export type EffortSession = z.infer<typeof EffortSessionSchema>;

export interface EffortJob {
  effort: Effort;
  repeat: number;
  build: (typeof BUILDS)[number];
  charter: string;
}

export const jobName = (job: EffortJob) => `${job.effort}-${job.repeat}-${job.build}-${job.charter}`;
const jobOf = (s: EffortSession): EffortJob => ({ effort: s.effort, repeat: s.repeat, build: s.build, charter: s.session.charter });

/** Every session of the planned repeats, taking the levels in turn (REQ-EFFORT-002). */
export function planJobs(repeats: number): EffortJob[] {
  return Array.from({ length: repeats }, (_, i) => i + 1).flatMap((repeat) =>
    CHARTERS.flatMap(({ id: charter }) => BUILDS.flatMap((build) => EFFORTS.map((effort) => ({ effort, repeat, build, charter })))),
  );
}

/** Whether a session was cut off by something other than its own effort level (REQ-EFFORT-005). */
export function wasInterrupted(error: string | undefined): boolean {
  if (error === undefined) return false;
  if (/output token maximum|prompt is too long/i.test(error)) return false;
  return /^Claude returned an error/.test(error) || /^The browser server is/.test(error);
}

/** The repeats that are complete at every level (REQ-EFFORT-003). */
export function completeRepeats(sessions: readonly EffortSession[]): number[] {
  const have = new Set(sessions.map((s) => jobName(jobOf(s))));
  const last = Math.max(0, ...sessions.map((s) => s.repeat));
  const missing = new Set(planJobs(last).filter((job) => !have.has(jobName(job))).map((job) => job.repeat));
  return Array.from({ length: last }, (_, i) => i + 1).filter((repeat) => !missing.has(repeat));
}

/** Which bug a title names, for reports replay couldn't credit (REQ-EFFORT-009). */
export const TitlesSchema = z.array(z.strictObject({ bug: z.enum(BUG_IDS), pattern: z.string().min(3) }));
export type Titles = z.infer<typeof TitlesSchema>;

export function namedBug(title: string, verdict: Judged["verdict"], titles: Titles): BugId | null {
  if (verdict.kind === "caught") return verdict.bug;
  const named = titles.filter(({ pattern }) => new RegExp(pattern, "i").test(title)).map((t) => t.bug);
  if (verdict.kind === "false-alarm" || verdict.bugs.length === 0) return named[0] ?? null;
  return named.find((bug) => verdict.bugs.includes(bug)) ?? null;
}

export interface RepeatResult {
  repeat: number;
  score: Score;
  /** Planted bugs proved, or named by a report replay couldn't credit. */
  described: BugId[];
  /** Reports on the app with bugs, how many replay proved, and how many name no planted bug at all. */
  reports: number;
  proved: number;
  unexplained: number;
  listPriceUsd: number;
  outputTokens: number;
  /** Sum of the eight sessions, as if run one after another. */
  minutes: number;
  /** Uses of the app, out of 40 a session. */
  calls: number;
  brokeOff: number;
}

export interface LevelResult {
  effort: Effort;
  repeats: RepeatResult[];
  mean: { caught: number; described: number; falseAlarms: number; cleanReports: number; undecided: number; listPriceUsd: number; outputTokens: number; minutes: number; calls: number };
  /** Share of the reports on the app with bugs that replay proved. */
  provedShare: number;
  unexplained: number;
  /** In how many repeats each planted bug was caught. */
  caughtIn: Record<BugId, number>;
  describedIn: Record<BugId, number>;
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const mean = (values: readonly number[]) => sum(values) / values.length;

export function compareLevels(sessions: readonly EffortSession[], key: readonly PlantedBug[], titles: Titles): LevelResult[] {
  const complete = completeRepeats(sessions);
  if (complete.length === 0) return [];
  const order = planJobs(1).map((job) => `${job.build}-${job.charter}`);
  const place = (s: EffortSession) => order.indexOf(`${s.build}-${s.session.charter}`);

  return EFFORTS.map((effort) => {
    const repeats = complete.map((repeat): RepeatResult => {
      const mine = sessions.filter((s) => s.effort === effort && s.repeat === repeat).sort((a, b) => place(a) - place(b));
      const planted = mine.filter((s) => s.build === "planted").flatMap((s) =>
        s.session.reports.flatMap((r) => {
          const judged = s.verdicts.find((v) => v.id === `planted/${s.session.charter}/${r.n}`);
          return judged ? [{ proved: judged.verdict.kind === "caught", bug: namedBug(r.title, judged.verdict, titles) }] : [];
        }),
      );
      const named = new Set(planted.map((r) => r.bug));
      return {
        repeat,
        score: scoreRound(mine.flatMap((s) => s.verdicts), [], key),
        described: key.filter((b) => named.has(b.id)).map((b) => b.id),
        reports: planted.length,
        proved: planted.filter((r) => r.proved).length,
        unexplained: planted.filter((r) => r.bug === null).length,
        listPriceUsd: sum(mine.map((s) => s.session.listPriceUsd ?? 0)),
        outputTokens: sum(mine.map((s) => s.session.tokens.output)),
        minutes: sum(mine.map((s) => s.session.durationMs)) / 60_000,
        calls: sum(mine.map((s) => s.session.calls)),
        brokeOff: mine.filter((s) => s.session.error).length,
      };
    });
    const over = (pick: (r: RepeatResult) => number) => mean(repeats.map(pick));
    return {
      effort,
      repeats,
      mean: {
        caught: over((r) => r.score.caught.length),
        described: over((r) => r.described.length),
        cleanReports: over((r) => r.score.cleanReports),
        falseAlarms: over((r) => r.score.falseAlarms + r.score.cleanFalseAlarms),
        undecided: over((r) => r.score.undecided),
        listPriceUsd: over((r) => r.listPriceUsd),
        outputTokens: over((r) => r.outputTokens),
        minutes: over((r) => r.minutes),
        calls: over((r) => r.calls),
      },
      provedShare: sum(repeats.map((r) => r.proved)) / Math.max(1, sum(repeats.map((r) => r.reports))),
      unexplained: sum(repeats.map((r) => r.unexplained)),
      caughtIn: Object.fromEntries(key.map((b) => [b.id, repeats.filter((r) => r.score.caught.includes(b.id)).length])) as Record<BugId, number>,
      describedIn: Object.fromEntries(key.map((b) => [b.id, repeats.filter((r) => r.described.includes(b.id)).length])) as Record<BugId, number>,
    };
  });
}

export function effortText(levels: readonly LevelResult[]): string {
  if (levels.length === 0) return "No repeat is complete at every level yet.\n";
  return [
    `# Effort levels, ${levels[0]?.repeats.length} complete repeat(s)`,
    "",
    "| Effort | Bugs caught (each repeat) | Average | Described | Reports proved | Unexplained | False alarms | Undecided | List price | Output tokens | Minutes | Uses of the app |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...levels.map(({ effort, repeats, mean: m, provedShare, unexplained }) => `| ${effort} | ${repeats.map((r) => r.score.caught.length).join(", ")} | ${m.caught.toFixed(1)} | ${m.described.toFixed(1)} | ${Math.round(provedShare * 100)}% | ${unexplained} | ${m.falseAlarms.toFixed(1)} | ${m.undecided.toFixed(1)} | $${m.listPriceUsd.toFixed(2)} | ${Math.round(m.outputTokens / 1000)}k | ${m.minutes.toFixed(1)} | ${Math.round(m.calls)} |`),
    "",
  ].join("\n");
}
