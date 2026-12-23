/** Writes the demo app to dist/app.html. Open it as is for the planted bugs, or with ?build=clean. */
import { mkdir, writeFile } from "node:fs/promises";
import { buildApp } from "../src/browser/build-app.ts";
import { at } from "./files.ts";

await mkdir(at("dist"), { recursive: true });
await writeFile(at("dist/app.html"), await buildApp());
console.log("Wrote dist/app.html");
