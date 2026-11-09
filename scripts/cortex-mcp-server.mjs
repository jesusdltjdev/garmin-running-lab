#!/usr/bin/env node
import readline from "node:readline";
import { MCP_TOOLS, handleMcpToolCall } from "../server/mcp-server-handler.mjs";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

function sendResponse(id, result, error = null) {
  const payload = { jsonrpc: "2.0", id };
  if (error) payload.error = error;
  else payload.result = result;
  process.stdout.write(JSON.stringify(payload) + "\n");
}

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  try {
    const req = JSON.parse(trimmed);
    const { id, method, params } = req;

    if (method === "initialize") {
      sendResponse(id, {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: {}
        },
        serverInfo: {
          name: "cortex-run-mcp",
          version: "2.5.0"
        }
      });
      return;
    }

    if (method === "notifications/initialized") {
      // Client ack, no response needed
      return;
    }

    if (method === "tools/list") {
      sendResponse(id, {
        tools: MCP_TOOLS
      });
      return;
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      const result = await handleMcpToolCall(toolName, toolArgs);
      sendResponse(id, result);
      return;
    }

    sendResponse(id, null, { code: -32601, message: `Method not found: ${method}` });
  } catch (err) {
    sendResponse(null, null, { code: -32700, message: `Parse error: ${err.message}` });
  }
});
