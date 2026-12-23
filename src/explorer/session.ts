/** One explorer session: runs its steps, keeps the recording and files its reports (REQ-EXP, REQ-REC-001). */
import { evidenceProblem, MAX_CALLS, recordingProblem, ReportSchema, resolveStep, UseAppSchema, type ReportInput } from "../lib/explorer-tools.ts";
import type { ToolResult } from "../lib/mcp.ts";
import type { Action, PageNode } from "../lib/snapshot.ts";

/** The part of the browser driver a session uses. Tests pass a fake. */
export interface App {
  readonly visible: readonly PageNode[];
  lines(): string[];
  act(action: Action): Promise<string[]>;
  reset(): Promise<void>;
  screenshot(): Promise<Buffer>;
}

export interface FiledReport extends ReportInput {
  n: number;
  actions: Action[];
  /** The call it was filed after. */
  afterCall: number;
}

export interface SessionLog {
  calls: number;
  steps: number;
  reports: FiledReport[];
}

export class Session {
  readonly log: SessionLog = { calls: 0, steps: 0, reports: [] };
  private actions: Action[] = [];
  private readonly app: App;
  private readonly save: (log: SessionLog, shot?: { n: number; image: Buffer }) => Promise<void>;

  constructor(app: App, save: (log: SessionLog, shot?: { n: number; image: Buffer }) => Promise<void>) {
    this.app = app;
    this.save = save;
  }

  async call(name: string, input: unknown): Promise<ToolResult> {
    if (name === "use_app") return this.useApp(input);
    if (name === "report_bug") return this.report(input);
    return { text: `There is no tool called ${name}.`, isError: true };
  }

  private async useApp(input: unknown): Promise<ToolResult> {
    const parsed = UseAppSchema.safeParse(input);
    if (!parsed.success) return { text: `Bad input: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`, isError: true };
    if (this.log.calls >= MAX_CALLS) return { text: "Your time in the app is up. You can still report what is on the current page. Then write your summary.", isError: true };
    this.log.calls += 1;
    if (parsed.data.start_over) {
      await this.app.reset();
      this.actions = [];
    }
    let stopped = "";
    for (const [i, step] of parsed.data.steps.entries()) {
      const resolved = resolveStep(step, this.app.visible);
      if ("problem" in resolved) {
        stopped = `Stopped at step ${i + 1}: ${resolved.problem}`;
        break;
      }
      try {
        await this.app.act(resolved.action);
      } catch {
        stopped = `Stopped at step ${i + 1}: the browser couldn't ${step.do} "${step.on ?? ""}"${step.value === undefined ? "" : ` with "${step.value}"`}.`;
        break;
      }
      this.actions.push(resolved.action);
      this.log.steps += 1;
    }
    await this.save(this.log);
    const left = `(${MAX_CALLS - this.log.calls} of ${MAX_CALLS} uses left)`;
    return { text: [...(stopped ? [stopped, ""] : []), ...this.app.lines(), "", left].join("\n"), isError: stopped !== "" };
  }

  private async report(input: unknown): Promise<ToolResult> {
    const parsed = ReportSchema.safeParse(input);
    if (!parsed.success) return { text: `Not filed: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`, isError: true };
    const problem = recordingProblem(this.actions.length) ?? evidenceProblem(this.app.lines(), parsed.data.evidence);
    if (problem) return { text: problem, isError: true };
    const n = this.log.reports.length + 1;
    this.log.reports.push({ ...parsed.data, n, actions: [...this.actions], afterCall: this.log.calls });
    await this.save(this.log, { n, image: await this.app.screenshot() });
    return { text: `Filed as report ${n}.`, isError: false };
  }
}
