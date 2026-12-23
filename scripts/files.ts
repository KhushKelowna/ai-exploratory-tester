/** Paths and small file helpers shared by the scripts. */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { parseAnswerKey, type PlantedBug } from "../src/lib/answer-key.ts";

export const at = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export async function readAnswerKey(): Promise<PlantedBug[]> {
  return parseAnswerKey(parse(await readFile(at("answer-key/bugs.yaml"), "utf8")));
}
