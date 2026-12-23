import { describe, expect, it } from "vitest";
import { handleLine } from "./mcp.ts";

const send = async (message: unknown) => {
  const line = await handleLine(typeof message === "string" ? message : JSON.stringify(message), [{ name: "t" }], (name) => Promise.resolve({ text: `ran ${name}`, isError: false }));
  return line === null ? null : (JSON.parse(line) as { result?: unknown; error?: { code: number } });
};

describe("browser server protocol", () => {
  it("REQ-EXP-002: starts, lists tools and calls them", async () => {
    expect((await send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25" } }))?.result).toMatchObject({ protocolVersion: "2025-11-25" });
    expect((await send({ jsonrpc: "2.0", id: 2, method: "tools/list" }))?.result).toEqual({ tools: [{ name: "t" }] });
    expect((await send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "t" } }))?.result).toEqual({ content: [{ type: "text", text: "ran t" }], isError: false });
    expect((await send({ jsonrpc: "2.0", id: 4, method: "ping" }))?.result).toEqual({});
    expect(await send({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  });

  it("answers bad input with JSON-RPC errors", async () => {
    expect((await send("{nope"))?.error?.code).toBe(-32700);
    expect((await send({ id: 1 }))?.error?.code).toBe(-32600);
    expect((await send({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {} }))?.error?.code).toBe(-32602);
    expect((await send({ jsonrpc: "2.0", id: 1, method: "nope" }))?.error?.code).toBe(-32601);
  });
});
