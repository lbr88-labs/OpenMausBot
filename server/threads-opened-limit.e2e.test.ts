import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

import { launchVerificationServer } from "../scripts/control-omb.ts";

it("lets OMB_MAX_THREADS_OPENED_PER_TURN set the per-turn cap the harness enforces", async () => {
  const fixture = await launchVerificationServer({ ...process.env, FAKE_CLAUDE_MODE: "hang", OMB_MAX_THREADS_OPENED_PER_TURN: "2" });
  const api = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const response = await fetch(`${fixture.info.url}${path}`, {
      method,
      headers: { ...(body ? { "content-type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() as any };
  };
  try {
    expect((await api("GET", "/api/config")).body.threads.maxOpenedPerTurn).toBe(2);
    expect((await api("PATCH", "/api/config", { threads: { maxOpenedPerTurn: 9 } })).status).toBe(200);
    expect((await api("GET", "/api/config")).body.threads.maxOpenedPerTurn).toBe(2);

    const created = await api("POST", "/api/bots", { name: "Env cap fixture" });
    expect(created.status).toBe(201);
    const bot = created.body.bot;
    expect((await api("POST", `/api/bots/${bot.id}/messages`, { text: "Stay active." })).status).toBe(202);
    await expect.poll(() => {
      try {
        return Boolean(JSON.parse(readFileSync(fixture.fixtureDumpPath, "utf8")).mcpConfig?.mcpServers?.agents?.env?.OMB_COMMS_TOKEN);
      } catch {
        return false;
      }
    }, { timeout: 15_000 }).toBe(true);
    const dump = JSON.parse(readFileSync(fixture.fixtureDumpPath, "utf8"));
    const token = { authorization: `Bearer ${dump.mcpConfig.mcpServers.agents.env.OMB_COMMS_TOKEN}` };
    expect((await api("POST", "/api/internal/threads", { title: "One", message: "go" }, token)).status).toBe(201);
    expect((await api("POST", "/api/internal/threads", { title: "Two", message: "go" }, token)).status).toBe(201);
    const third = await api("POST", "/api/internal/threads", { title: "Three", message: "go" }, token);
    expect(third.status).toBe(429);
    expect(third.body.error).toContain("already opened 2 threads this turn");
  } finally {
    await fixture.close();
  }
}, 60_000);
