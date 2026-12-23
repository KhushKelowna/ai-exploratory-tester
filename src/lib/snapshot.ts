/**
 * The text view of a page that the explorer reads, and the evidence match that scoring rests on
 * (REQ-SNAP). Pure: the browser side is in src/browser/.
 */
import { z } from "zod";

export interface PageNode {
  /** "text", "heading", or an ARIA role such as "button". */
  role: string;
  name: string;
  value?: string;
  states: string[];
  options?: string[];
  /** Set on things that can be used: "e1", "e2", … in page order. For the driver only, never shown. */
  ref?: string;
}

/** Finds an element again in another build: its role, its name and its place among equals (REQ-REC-002). */
export const TargetSchema = z.strictObject({ role: z.string(), name: z.string(), nth: z.number().int().min(0).default(0) });
export type Target = z.infer<typeof TargetSchema>;

export const ActionSchema = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("open"), route: z.string() }),
  z.strictObject({ do: z.literal("reload") }),
  z.strictObject({ do: z.literal("click"), target: TargetSchema }),
  z.strictObject({ do: z.literal("fill"), target: TargetSchema, value: z.string() }),
  z.strictObject({ do: z.literal("choose"), target: TargetSchema, value: z.string() }),
]);
export type Action = z.infer<typeof ActionSchema>;

/** Only the app's own hash routes, so the page source can never be opened (REQ-BLIND-002). */
export const ROUTE = /^#\/[a-z0-9/-]*$/i;

export function formatNode(node: PageNode): string {
  if (node.role === "text") return node.name;
  const parts = [`${node.role} "${node.name}"`];
  if (node.value !== undefined) parts.push(`= "${node.value}"`);
  if (node.states.length > 0) parts.push(`(${node.states.join(", ")})`);
  if (node.options) parts.push(`options: ${node.options.join(" | ")}`);
  return parts.join(" ");
}

export function findTarget(nodes: readonly PageNode[], target: Target): PageNode | null {
  const sameRole = nodes.filter((n) => n.ref && n.role === target.role);
  const exact = sameRole.filter((n) => n.name === target.name)[target.nth];
  // A field recorded with no label may have one in the build it is replayed on (REQ-REC-003).
  return exact ?? (target.name === "" ? sameRole[target.nth] : undefined) ?? null;
}

/** Spacing and list dashes don't count when lines are compared. */
export const normalise = (line: string) => line.replace(/\s+/g, " ").replace(/^\s*-\s+/, "").trim();

/** True when every evidence line is on the page, in the given order (REQ-SCORE-001). */
export function hasEvidence(page: readonly string[], evidence: readonly string[]): boolean {
  let from = 0;
  const lines = page.map(normalise);
  for (const wanted of evidence.map(normalise)) {
    const at = lines.findIndex((line, i) => i >= from && line.includes(wanted));
    if (wanted === "" || at === -1) return false;
    from = at + 1;
  }
  return evidence.length > 0;
}

/** The line with every number replaced, to tell a changed amount from a line that is gone (REQ-SCORE-006). */
export const maskNumbers = (line: string) => line.replace(/\d[\d,.]*\d|\d/g, "#");
