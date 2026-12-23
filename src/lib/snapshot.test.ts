import { describe, expect, it } from "vitest";
import { findTarget, formatNode, hasEvidence, ROUTE, type PageNode } from "./snapshot.ts";

const node = (role: string, name: string, ref?: string): PageNode => ({ role, name, states: [], ...(ref ? { ref } : {}) });

describe("page view", () => {
  it("REQ-SNAP-001: shows role, label, value, state and options", () => {
    expect(formatNode(node("text", "Total $5.00"))).toBe("Total $5.00");
    expect(formatNode({ role: "textbox", name: "", value: "", states: ["invalid"], ref: "e1" })).toBe('textbox "" = "" (invalid)');
    expect(formatNode({ role: "combobox", name: "Sort", value: "A", states: [], options: ["A", "B"], ref: "e1" })).toBe('combobox "Sort" = "A" options: A | B');
  });

  it("REQ-REC-002: finds a target by role, label and place", () => {
    const nodes = [node("heading", "Tent"), node("button", "Remove Tent", "e1"), node("button", "Remove Tent", "e2")];
    expect(findTarget(nodes, { role: "button", name: "Remove Tent", nth: 1 })?.ref).toBe("e2");
    expect(findTarget(nodes, { role: "button", name: "Remove Tent", nth: 2 })).toBeNull();
    expect(findTarget(nodes, { role: "heading", name: "Tent", nth: 0 })).toBeNull();
  });

  it("REQ-REC-003: finds an unlabelled field that gained a label", () => {
    expect(findTarget([node("textbox", "Promo code", "e1")], { role: "textbox", name: "", nth: 0 })?.ref).toBe("e1");
  });

  it("REQ-BLIND-002: only allows the app's own routes", () => {
    expect(["#/", "#/item/cedar-tent", "#/cart"].every((r) => ROUTE.test(r))).toBe(true);
    expect(["", "/", "http://x.y", "view-source:#/", "#/../x", "#/?a", "file:///etc"].some((r) => ROUTE.test(r))).toBe(false);
  });
});

describe("evidence", () => {
  const page = ["$110.00 a day", "Cart (1)", "$12.00  a day"];
  it("REQ-SCORE-001: needs every line, in order", () => {
    expect(hasEvidence(page, ["$110.00 a day", "- $12.00 a day"])).toBe(true);
    expect(hasEvidence(page, ["$12.00 a day", "$110.00 a day"])).toBe(false);
    expect(hasEvidence(page, ["Cart (1)", "Cart (1)"])).toBe(false);
    expect(hasEvidence(page, [])).toBe(false);
    expect(hasEvidence(page, [" "])).toBe(false);
  });
});
