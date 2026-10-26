import { spawn } from "node:child_process";
import path from "node:path";
import { execSync } from "node:child_process";

const root = path.join(execSync("npm root -g").toString().trim(), "@nicolasvegam", "garmin-connect-mcp");
const serverScript = path.join(root, "build", "index.js");

const child = spawn(process.execPath, [serverScript], {
  env: { ...process.env },
  stdio: ["pipe", "pipe", "pipe"]
});

child.stderr.on("data", (d) => {
  console.log("[Garmin stderr]: " + d.toString().trim());
});

let buffer = "";
child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  const lines = buffer.split("\n");
  buffer = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      handleMessage(msg);
    } catch (e) {
      console.log("[stdout raw]: " + line);
    }
  }
});

let msgId = 1;
function send(obj) {
  const payload = JSON.stringify(obj) + "\n";
  child.stdin.write(payload);
}

send({
  jsonrpc: "2.0",
  id: msgId++,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "test-client", version: "1.0.0" }
  }
});

function handleMessage(msg) {
  if (msg.id === 1) {
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    console.log("[INFO] Conectado al servidor MCP. Solicitando perfil...");
    send({
      jsonrpc: "2.0",
      id: msgId++,
      method: "tools/call",
      params: {
        name: "get_user_profile",
        arguments: {}
      }
    });
  } else if (msg.id === 2) {
    if (msg.error) {
      console.error("\n[ERROR] Fallo en la llamada:", JSON.stringify(msg.error));
    } else {
      console.log("\n[OK] ¡LOGIN Y PERFIL OBTENIDOS CON EXITO!");
      console.log(JSON.stringify(msg.result, null, 2).slice(0, 400));
    }
    child.kill();
    process.exit(msg.error ? 1 : 0);
  }
}

child.on("exit", (code) => {
  if (code !== 0 && code !== null) {
    console.error(`[Process exited with code ${code}]`);
  }
});
