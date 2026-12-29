import { spawn, type ChildProcess } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";

import { removeTempDir, waitForExit } from "./testing/cleanup.ts";
import { hostTimeout } from "./testing/host-timeout.ts";
import { workerPort } from "./testing/worker-port.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fake = join(root, "server", "testing", "fake-codex-app-server.ts");
const port = workerPort(18940, 10_000);
const base = `http://127.0.0.1:${port}`;
let home: string;
let child: ChildProcess;
let stderr = "";

const api = async (method: string, path: string, body?: unknown) => {
  const response = await fetch(`${base}${path}`, {
    method, headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() as any };
};

async function start(mode: string) {
  if (child) await waitForExit(child, { signal: "SIGTERM" });
  if (home) await removeTempDir(home);
  stderr = "";
  home = mkdtempSync(join(tmpdir(), "omb-codex-commentary-"));
  mkdirSync(join(home, ".openmausbot"));
  writeFileSync(join(home, ".openmausbot", "config.json"), JSON.stringify({
    instances: { codex: { driver: "codex", environment: { FAKE_CODEX_MODE: mode }, config: { cli: fake, fullAuto: true } } },
  }));
  child = spawn(process.execPath, [join(root, "server", "index.ts")], {
    cwd: root, env: { ...process.env, HOME: home, USERPROFILE: home, OMB_DATA_DIR: join(home, ".openmausbot"), OMB_PORT: String(port), OMB_WEBHOOK_PORT: String(port + 1) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stderr!.on("data", (data) => { stderr += data; });
  const deadline = Date.now() + 20_000;
  for (;;) {
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
    if (Date.now() > deadline || child.exitCode !== null) throw new Error(`server failed: ${stderr.slice(-2000)}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

beforeAll(() => { chmodSync(fake, 0o755); }, 30_000);

afterAll(async () => {
  if (child) await waitForExit(child, { signal: "SIGTERM" });
  if (home) await removeTempDir(home);
});

async function turn(mode: string) {
  await start(mode);
  const bot = (await api("POST", "/api/bots", { name: "Codex" })).body.bot;
  expect((await api("PATCH", `/api/bots/${bot.id}`, { modelSelection: { instanceId: "codex", model: "gpt-5.5" } })).status).toBe(200);
  expect((await api("POST", `/api/bots/${bot.id}/messages`, { text: "what is on today" })).status).toBe(202);
  await expect.poll(async () => (await api("GET", "/api/bots?messages=0")).body.bots.find((one: any) => one.id === bot.id)?.busy, { timeout: hostTimeout(20_000) }).toBe(false);
  return (await api("GET", `/api/threads/${bot.threadId}/messages?limit=50`)).body.messages as Array<{ role: string; kind: string; text?: string; turnTerminal?: boolean }>;
}

it("stores one reply when Codex sends commentary and then a final answer", async () => {
  const lines = (await turn("commentary")).filter((message) => message.role === "bot" && message.kind === "text");
  expect(lines.map((message) => message.text)).not.toContain("Checking the calendar.");
  expect(lines.at(-1)).toMatchObject({ text: "done from fake codex", turnTerminal: true });
}, 40_000);

it("stores the commentary when the turn ends with no final answer", async () => {
  const lines = (await turn("commentary-only")).filter((message) => message.role === "bot" && message.kind === "text");
  expect(lines.at(-1)).toMatchObject({ text: "Checking the calendar.", turnTerminal: true });
}, 40_000);
