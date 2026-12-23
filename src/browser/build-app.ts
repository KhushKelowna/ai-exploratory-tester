/** Bundles the demo app into one HTML file. */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const at = (name: string) => fileURLToPath(new URL(`../app/${name}`, import.meta.url));

export async function buildApp(): Promise<string> {
  const bundle = await build({ entryPoints: [at("main.ts")], bundle: true, write: false, format: "esm", target: "es2022", charset: "utf8" });
  const script = (bundle.outputFiles[0]?.text ?? "").replace(/<\/script/g, "<\\/script");
  const [html, style] = await Promise.all([readFile(at("index.html"), "utf8"), readFile(at("style.css"), "utf8")]);
  return html.replace("/*STYLE*/", () => style).replace("/*SCRIPT*/", () => script);
}
