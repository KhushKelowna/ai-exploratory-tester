/** Paths and small file helpers shared by the scripts. */
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { z } from "zod";
import { parseAnswerKey, type PlantedBug } from "../src/lib/answer-key.ts";
import { EffortSessionSchema, TitlesSchema, type EffortSession, type Titles } from "../src/lib/effort.ts";
import { RunSchema, type Run } from "../src/lib/run-file.ts";
import { JudgedSchema, RulingSchema, type Judged, type Ruling } from "../src/lib/score.ts";

export const at = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export async function readAnswerKey(): Promise<PlantedBug[]> {
  return parseAnswerKey(parse(await readFile(at("answer-key/bugs.yaml"), "utf8")));
}

const orNull = (path: string) => readFile(at(path), "utf8").catch(() => null);

/** The rounds under runs/, oldest first. */
export async function listRounds(): Promise<string[]> {
  const found = await readdir(at("runs"), { withFileTypes: true }).catch(() => []);
  return found.filter((d) => d.isDirectory()).map((d) => d.name).sort();
}

export async function readRuns(round: string): Promise<Run[]> {
  const texts = await Promise.all(["planted", "clean"].map((build) => orNull(`runs/${round}/${build}/run.json`)));
  return texts.filter((t) => t !== null).map((t) => RunSchema.parse(JSON.parse(t)));
}

export async function readRulings(round: string): Promise<Ruling[]> {
  const text = await orNull(`runs/${round}/rulings.yaml`);
  return text === null ? [] : z.array(RulingSchema).parse(parse(text));
}

export async function readVerdicts(round: string): Promise<Judged[] | null> {
  const text = await orNull(`runs/${round}/verdicts.json`);
  return text === null ? null : z.array(JudgedSchema).parse(JSON.parse(text));
}

/** Every saved session of the effort comparison. */
export async function readEffortSessions(): Promise<EffortSession[]> {
  const names = (await readdir(at("effort/sessions")).catch(() => [])).filter((n) => n.endsWith(".json")).sort();
  return Promise.all(names.map(async (n) => EffortSessionSchema.parse(JSON.parse(await readFile(at(`effort/sessions/${n}`), "utf8")))));
}

const FindingSchema = z.strictObject({ title: z.string().min(1), text: z.array(z.string().min(1)).min(1) });

/** What the effort comparison found, written by a person or Claude after reading the numbers. */
export async function readFinding(): Promise<z.infer<typeof FindingSchema>> {
  return FindingSchema.parse(parse(await readFile(at("effort/finding.yaml"), "utf8")));
}

/** The patterns that say which bug a report's title names (REQ-EFFORT-009). */
export async function readTitles(): Promise<Titles> {
  return TitlesSchema.parse(parse(await readFile(at("effort/titles.yaml"), "utf8")));
}
