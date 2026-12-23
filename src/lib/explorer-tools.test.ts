import { describe, expect, it } from "vitest";
import { evidenceProblem, MAX_REPORT_STEPS, recordingProblem, resolveStep, type Step } from "./explorer-tools.ts";
import type { PageNode } from "./snapshot.ts";

const nodes: PageNode[] = [
  { role: "heading", name: "Save", states: [] },
  { role: "button", name: "Save", states: [], ref: "e1" },
  { role: "button", name: "Save", states: [], ref: "e2" },
  { role: "textbox", name: "", value: "", states: [], ref: "e3" },
  { role: "combobox", name: "Sort", value: "A", states: [], options: ["A", "B"], ref: "e4" },
];
const problem = (step: Step) => {
  const r = resolveStep(step, nodes);
  return "problem" in r ? r.problem : null;
};

describe("steps", () => {
  it("REQ-EXP-002: turns a step into a recorded action", () => {
    expect(resolveStep({ do: "click", on: "Save", nth: 2 }, nodes)).toEqual({ action: { do: "click", target: { role: "button", name: "Save", nth: 1 } } });
    expect(resolveStep({ do: "fill", on: "", value: "x" }, nodes)).toEqual({ action: { do: "fill", target: { role: "textbox", name: "", nth: 0 }, value: "x" } });
    expect(resolveStep({ do: "choose", on: "Sort", value: "B" }, nodes)).toMatchObject({ action: { do: "choose", value: "B" } });
    expect(resolveStep({ do: "reload" }, nodes)).toEqual({ action: { do: "reload" } });
  });

  it("REQ-EXP-002: explains a step that can't be done", () => {
    expect(problem({ do: "click", on: "Save" })).toContain("2 controls");
    expect(problem({ do: "click", on: "Nope" })).toContain("There is no control");
    expect(problem({ do: "click" })).toContain('needs "on"');
    expect(problem({ do: "fill", on: "" })).toContain("needs a value");
    expect(problem({ do: "choose", on: "Sort", value: "C" })).toContain("isn't an option");
  });

  it("REQ-BLIND-002: opens only the app's own pages", () => {
    expect(resolveStep({ do: "open", value: "#/cart" }, nodes)).toEqual({ action: { do: "open", route: "#/cart" } });
    expect(problem({ do: "open", value: "view-source:http://lakeside.test/" })).toContain("own pages only");
    expect(problem({ do: "open" })).toContain("own pages only");
  });

  it("REQ-EXP-004: refuses evidence that isn't on the page", () => {
    expect(evidenceProblem(["Cart (1)"], ["Cart (1)"])).toBeNull();
    expect(evidenceProblem(["Cart (1)"], ["Cart (2)"])).toContain("Not filed");
  });

  it("REQ-EXP-006: sends back a report with a long recording", () => {
    expect(recordingProblem(MAX_REPORT_STEPS)).toBeNull();
    expect(recordingProblem(MAX_REPORT_STEPS + 1)).toContain("start_over");
  });
});
