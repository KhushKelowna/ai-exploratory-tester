/** Reads and checks the answer key (REQ-KEY). Only the scorer and the results page use it. */
import { z } from "zod";
import { BUG_IDS } from "../app/bugs.ts";
import type { Action } from "./snapshot.ts";

const Pair = z.tuple([z.string(), z.string()]);
const Triple = z.tuple([z.string(), z.string(), z.string()]);
const Step = z.union([
  z.strictObject({ open: z.string() }),
  z.strictObject({ reload: z.literal(true) }),
  z.strictObject({ click: Pair }),
  z.strictObject({ fill: Triple }),
  z.strictObject({ choose: Triple }),
]);

const target = ([role, name]: readonly string[]) => ({ role: role ?? "", name: name ?? "", nth: 0 });

const StepAction = Step.transform((step): Action => {
  if ("open" in step) return { do: "open", route: step.open };
  if ("reload" in step) return { do: "reload" };
  if ("click" in step) return { do: "click", target: target(step.click) };
  if ("fill" in step) return { do: "fill", target: target(step.fill), value: step.fill[2] };
  return { do: "choose", target: target(step.choose), value: step.choose[2] };
});

export const PlantedBugSchema = z.strictObject({
  id: z.enum(BUG_IDS),
  title: z.string().min(1),
  area: z.string().min(1),
  difficulty: z.enum(["easy", "medium", "hard"]),
  rule: z.string().min(1),
  proof: z.strictObject({ steps: z.array(StepAction).min(1), evidence: z.array(z.string().min(3)).min(1) }),
});
export type PlantedBug = z.infer<typeof PlantedBugSchema>;

/** Every switch in the app has exactly one entry in the key. */
export function parseAnswerKey(data: unknown): PlantedBug[] {
  const key = z.array(PlantedBugSchema).parse(data);
  const ids = key.map((b) => b.id);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  const missing = BUG_IDS.filter((id) => !ids.includes(id));
  if (twice.length > 0) throw new Error(`Listed twice: ${twice.join(", ")}`);
  if (missing.length > 0) throw new Error(`Not in the answer key: ${missing.join(", ")}`);
  return key;
}
