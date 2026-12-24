/** The recording of one build's sessions, as committed under runs/<round>/<build>/run.json (REQ-EXP-005). */
import { z } from "zod";
import { ActionSchema } from "./snapshot.ts";
import { ReportSchema } from "./explorer-tools.ts";

export const RecordedReportSchema = ReportSchema.extend({
  n: z.number().int().min(1),
  actions: z.array(ActionSchema),
  afterCall: z.number().int().min(0),
});

export const SessionLogSchema = z.strictObject({ calls: z.number(), steps: z.number(), reports: z.array(RecordedReportSchema) });

export const SessionSchema = SessionLogSchema.extend({
  charter: z.string(),
  title: z.string(),
  summary: z.string(),
  /** Set when the session broke off. What it filed before that still counts. */
  error: z.string().optional(),
  turns: z.number(),
  durationMs: z.number(),
  tokens: z.strictObject({ input: z.number(), cached: z.number(), output: z.number() }),
  /** At API list prices. Rounds before the effort comparison didn't record it. */
  listPriceUsd: z.number().optional(),
});
export type RecordedSession = z.infer<typeof SessionSchema>;

export const RunSchema = z.strictObject({
  round: z.string(),
  build: z.enum(["planted", "clean"]),
  model: z.string(),
  startedAt: z.string(),
  appCommit: z.string(),
  /** The version of the brief and tools (REQ-EXP-007). The first round came before it was recorded. */
  brief: z.number().int().default(1),
  sessions: z.array(SessionSchema).min(1),
});
export type Run = z.infer<typeof RunSchema>;
export type RecordedReport = z.infer<typeof RecordedReportSchema>;
