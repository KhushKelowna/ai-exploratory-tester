import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { Driver } from "../browser/driver.ts";
import { judgeReport } from "../browser/judge-report.ts";
import { RunSchema } from "../lib/run-file.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const round = "test-round";
const readRun = (build: string) => RunSchema.parse(JSON.parse(readFileSync(`${root}runs/${round}/${build}/run.json`, "utf8")));

afterAll(() => rm(`${root}runs/${round}`, { recursive: true, force: true }));

describe("a whole round with a stand-in for Claude", () => {
  it("REQ-EXP-004, REQ-EXP-005, REQ-REC-001: records the steps, reports and screenshots", async () => {
    const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_BIN: `${root}src/test/fake-claude.mjs` };
    delete env["ANTHROPIC_API_KEY"];
    await promisify(execFile)(`${root}node_modules/.bin/tsx`, [`${root}scripts/explore.ts`, "--round", round, "--charters", "account"], { env });

    const [session] = readRun("planted").sessions;
    expect(session).toMatchObject({ charter: "account", calls: 1, steps: 2, summary: "Tested saving." });
    // The report whose evidence was never on the page was refused.
    expect(session?.reports.map((r) => r.title)).toEqual(["Saved items are lost", "Not a bug"]);
    expect(session?.reports[0]?.actions).toEqual([{ do: "click", target: { role: "button", name: "Save Cedar Tent", nth: 0 } }, { do: "reload" }]);
    expect(existsSync(`${root}runs/${round}/planted/account-1.jpg`)).toBe(true);
    // The same steps on the bug-free copy keep the saved item, so that evidence is refused there.
    expect(readRun("clean").sessions[0]?.reports.map((r) => r.title)).toEqual(["Not a bug"]);

    const shared = await Driver.launch();
    try {
      const verdicts = await Promise.all((session?.reports ?? []).map((r) => judgeReport(shared, "planted", r)));
      expect(verdicts).toEqual([{ kind: "caught", bug: "saved-lost" }, { kind: "false-alarm", why: "same-in-clean-app" }]);
    } finally {
      await shared.browser.close();
    }
  });
});

describe("blindness", () => {
  it("REQ-BLIND-004: nothing the browser server imports reads the answer key", () => {
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/readFile\([^)]*answer-key|bugs\.yaml"/);
      for (const [, path = ""] of source.matchAll(/from "(\.[^"]+)"/g)) visit(resolve(dirname(file), path));
    };
    visit(`${root}scripts/browser-server.ts`);
    const names = [...seen].map((f) => f.slice(root.length));
    expect(names).toContain("src/explorer/session.ts");
    expect(names.filter((f) => f.includes("answer-key") || f === "scripts/files.ts")).toEqual([]);
  });
});
