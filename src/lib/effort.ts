/** Compares the effort levels (REQ-EFFORT). Pure: recorded sessions in, numbers out. */
import { z } from "zod";
import type { BugId } from "../app/bugs.ts";
import type { PlantedBug } from "./answer-key.ts";
import { CHARTERS } from "./charters.ts";
import { EFFORTS, type Effort } from "./claude-run.ts";
import { SessionSchema } from "./run-file.ts";
import { JudgedSchema, scoreRound, type Score } from "./score.ts";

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

export interface RepeatResult {
  repeat: number;
  score: Score;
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
  mean: { caught: number; falseAlarms: number; undecided: number; listPriceUsd: number; outputTokens: number; minutes: number; calls: number };
  /** In how many repeats each planted bug was caught. */
  caughtIn: Record<BugId, number>;
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const mean = (values: readonly number[]) => sum(values) / values.length;

export function compareLevels(sessions: readonly EffortSession[], key: readonly PlantedBug[]): LevelResult[] {
  const complete = completeRepeats(sessions);
  if (complete.length === 0) return [];
  const order = planJobs(1).map((job) => `${job.build}-${job.charter}`);
  const place = (s: EffortSession) => order.indexOf(`${s.build}-${s.session.charter}`);

  return EFFORTS.map((effort) => {
    const repeats = complete.map((repeat): RepeatResult => {
      const mine = sessions.filter((s) => s.effort === effort && s.repeat === repeat).sort((a, b) => place(a) - place(b));
      return {
        repeat,
        score: scoreRound(mine.flatMap((s) => s.verdicts), [], key),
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
        falseAlarms: over((r) => r.score.falseAlarms + r.score.cleanFalseAlarms),
        undecided: over((r) => r.score.undecided),
        listPriceUsd: over((r) => r.listPriceUsd),
        outputTokens: over((r) => r.outputTokens),
        minutes: over((r) => r.minutes),
        calls: over((r) => r.calls),
      },
      caughtIn: Object.fromEntries(key.map((b) => [b.id, repeats.filter((r) => r.score.caught.includes(b.id)).length])) as Record<BugId, number>,
    };
  });
}

export function effortText(levels: readonly LevelResult[]): string {
  if (levels.length === 0) return "No repeat is complete at every level yet.\n";
  return [
    `# Effort levels, ${levels[0]?.repeats.length} complete repeat(s)`,
    "",
    "| Effort | Bugs caught (each repeat) | Average | False alarms | Undecided | List price | Output tokens | Minutes | Uses of the app |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...levels.map(({ effort, repeats, mean: m }) => `| ${effort} | ${repeats.map((r) => r.score.caught.length).join(", ")} | ${m.caught.toFixed(1)} | ${m.falseAlarms.toFixed(1)} | ${m.undecided.toFixed(1)} | $${m.listPriceUsd.toFixed(2)} | ${Math.round(m.outputTokens / 1000)}k | ${m.minutes.toFixed(1)} | ${Math.round(m.calls)} |`),
    "",
  ].join("\n");
}
