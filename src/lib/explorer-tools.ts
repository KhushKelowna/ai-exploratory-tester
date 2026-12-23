/** What the explorer can do, and the checks on what it asks for (REQ-EXP). Pure: no browser here. */
import { z } from "zod";
import { formatNode, hasEvidence, ROUTE, type Action, type PageNode } from "./snapshot.ts";

export const MAX_CALLS = 40;
export const MAX_STEPS = 10;
/** A report with a longer recording is sent back: replay can only settle short, direct ones (REQ-EXP-006). */
export const MAX_REPORT_STEPS = 15;

const StepSchema = z.strictObject({
  do: z.enum(["open", "reload", "click", "fill", "choose"]),
  on: z.string().optional(),
  role: z.string().optional(),
  nth: z.number().int().min(1).optional(),
  value: z.string().optional(),
});
export type Step = z.infer<typeof StepSchema>;
export const UseAppSchema = z.strictObject({ steps: z.array(StepSchema).min(1).max(MAX_STEPS), start_over: z.boolean().optional() });

export const ReportSchema = z.strictObject({
  title: z.string().min(5).max(140),
  severity: z.enum(["low", "medium", "high"]),
  expected: z.string().min(5).max(500),
  actual: z.string().min(5).max(500),
  evidence: z.array(z.string().min(3)).min(1).max(4),
});
export type ReportInput = z.infer<typeof ReportSchema>;

const FIELD_ROLES = ["textbox", "searchbox", "spinbutton", "date"];

/** Turns a step into an action on this page, or says what is wrong with it. */
export function resolveStep(step: Step, nodes: readonly PageNode[]): { action: Action } | { problem: string } {
  if (step.do === "reload") return { action: { do: "reload" } };
  if (step.do === "open") {
    if (!ROUTE.test(step.value ?? "")) return { problem: 'open needs a value such as "#/cart": the app\'s own pages only.' };
    return { action: { do: "open", route: step.value ?? "" } };
  }
  if (step.on === undefined) return { problem: `${step.do} needs "on": the label of the control.` };
  const fits = (n: PageNode) => {
    if (step.role) return n.role === step.role;
    if (step.do === "fill") return FIELD_ROLES.includes(n.role);
    return step.do !== "choose" || n.role === "combobox";
  };
  const found = nodes.filter((n) => n.ref && n.name === step.on && fits(n));
  const nth = step.nth ?? 1;
  const node = found[nth - 1];
  if (!node) return { problem: `There is no ${step.role ?? "control"} called "${step.on}"${nth > 1 ? ` number ${nth}` : ""} to ${step.do} on this page.` };
  if (found.length > 1 && step.nth === undefined) return { problem: `${found.length} controls are called "${step.on}" (${found.map((n) => n.role).join(", ")}). Add "nth": 1 to ${found.length}, or a role.` };
  const sameRole = nodes.filter((n) => n.ref && n.role === node.role && n.name === node.name);
  const target = { role: node.role, name: node.name, nth: sameRole.indexOf(node) };
  if (step.do === "click") return { action: { do: "click", target } };
  if (step.value === undefined) return { problem: `${step.do} needs a value.` };
  if (step.do === "choose" && !node.options?.includes(step.value)) return { problem: `"${step.value}" isn't an option of ${formatNode(node)}` };
  return { action: { do: step.do, target, value: step.value } };
}

/** A report must quote what is on the page right now, so nothing can be reported from memory (REQ-EXP-004). */
export function evidenceProblem(page: readonly string[], evidence: readonly string[]): string | null {
  if (hasEvidence(page, evidence)) return null;
  return "Not filed: the evidence isn't on the current page, in that order. Copy whole lines from the page as it is now, top to bottom. If the page has moved on, repeat the steps first.";
}

/** The recording since the last fresh start is the repro, so it has to be short (REQ-EXP-006). */
export function recordingProblem(steps: number): string | null {
  if (steps <= MAX_REPORT_STEPS) return null;
  return `Not filed: ${steps} steps are recorded since you last started over, and a report can have at most ${MAX_REPORT_STEPS}. Call use_app with start_over and only the steps that show this bug, then file it.`;
}

const text = (description: string) => ({ type: "string", description });

export const TOOLS = [
  {
    name: "use_app",
    description:
      `Do up to ${MAX_STEPS} steps in the app and get the page you end on, as text. Steps stop at the first one that can't be done. ` +
      "Set start_over to begin again as a new visitor with an empty cart and nothing saved.",
    inputSchema: {
      type: "object",
      required: ["steps"],
      additionalProperties: false,
      properties: {
        start_over: { type: "boolean", description: "Begin as a new visitor before the first step." },
        steps: {
          type: "array",
          minItems: 1,
          maxItems: MAX_STEPS,
          items: {
            type: "object",
            required: ["do"],
            additionalProperties: false,
            properties: {
              do: { type: "string", enum: ["open", "reload", "click", "fill", "choose"], description: "open goes to a page, choose picks an option of a combobox." },
              on: text('The label of the control, exactly as shown, for example "Add to cart". Use "" for a control with no label.'),
              role: text("Only needed when two kinds of control share a label."),
              nth: { type: "integer", minimum: 1, description: "Which one, when several share a label. Starts at 1." },
              value: text('For open, a page such as "#/cart". For fill, the text (dates as 2026-06-15). For choose, the option.'),
            },
          },
        },
      },
    },
  },
  {
    name: "report_bug",
    description:
      `File one bug, while the page that shows it is open. If you see two problems, file two reports. Your steps since you last started over are attached for you (at most ${MAX_REPORT_STEPS}), so start over and repeat only what is needed first.`,
    inputSchema: {
      type: "object",
      required: ["title", "severity", "expected", "actual", "evidence"],
      additionalProperties: false,
      properties: {
        title: text("One line: what is wrong and where."),
        severity: { type: "string", enum: ["low", "medium", "high"] },
        expected: text("What the shop's rules say should happen."),
        actual: text("What happened."),
        evidence: {
          type: "array",
          minItems: 1,
          maxItems: 4,
          items: { type: "string" },
          description: "1 to 4 lines copied from the current page, top to bottom, that would not be there if the app worked. Quote as few as you can, and none that show a different problem.",
        },
      },
    },
  },
] as const;
