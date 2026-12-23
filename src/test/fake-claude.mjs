#!/usr/bin/env node
// Stands in for the Claude Code CLI: starts the real browser server and plays a fixed session.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";

const args = process.argv.slice(2);
const { command, args: serverArgs, env } = JSON.parse(readFileSync(args[args.indexOf("--mcp-config") + 1], "utf8")).mcpServers.browser;
const server = spawn(command, serverArgs, { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "inherit"] });
const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
let id = 0;
const send = async (method, params) => {
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params })}\n`);
  return JSON.parse((await lines.next()).value).result;
};
const say = (event) => console.log(JSON.stringify(event));

await send("initialize", {});
const { tools } = await send("tools/list");
say({ type: "system", subtype: "init", model: "fake", tools: tools.map((t) => `mcp__browser__${t.name}`), mcp_servers: [{ name: "browser", status: "connected" }] });
const call = async (name, input) => say({ type: "user", result: (await send("tools/call", { name, arguments: input })).content[0].text });
const report = (title, evidence) => call("report_bug", { title, severity: "low", expected: "As the rules say.", actual: "Something else.", evidence });

await call("use_app", { start_over: true, steps: [{ do: "click", on: "Save Cedar Tent" }, { do: "reload" }] });
await report("Saved items are lost", ["Saved (0)"]);
await report("Never on the page", ["Saved (7)"]);
await report("Not a bug", ["14 items found"]);
server.stdin.end();
say({ type: "result", is_error: false, result: "Tested saving.", num_turns: 4, duration_ms: 5, usage: { input_tokens: 1, output_tokens: 1 } });
