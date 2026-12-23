import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { BUG_IDS } from "../app/bugs.ts";
import { parseAnswerKey } from "./answer-key.ts";

const raw = parse(readFileSync(new URL("../../answer-key/bugs.yaml", import.meta.url), "utf8")) as unknown[];

describe("answer key", () => {
  it("REQ-KEY-001: lists every switch in the app once", () => {
    expect(parseAnswerKey(raw).map((b) => b.id).sort()).toEqual([...BUG_IDS].sort());
    expect(() => parseAnswerKey(raw.slice(1))).toThrow("Not in the answer key");
    expect(() => parseAnswerKey([...raw, raw[0]])).toThrow("Listed twice");
  });
});
