import { expect, it } from "vitest";
import type { TaskRecord } from "../store.ts";
import { voiceDestination, voiceRoute } from "./voice-route.ts";

const route = { fromBot: "first", fromThread: "audio", toBot: "second", toThread: "pinned" };
const input = { ...route, thread: "standing", main: () => "main", also: () => true, reach: () => true };
const store = (patch: Partial<TaskRecord> = {}) => ({
  taskByThread: (_bot: string, id: string) => (id === "audio" ? { threadId: id } :
    { threadId: id, pinned: true, approvalMode: "ask", ...patch }) as TaskRecord,
});

it("resolves only the configured pair and restores ordinary routing when unset", () => {
  const config = voiceRoute(JSON.stringify(route));
  for (const thread of ["new", "standing", "pinned"])
    expect(voiceDestination(config, store(), { ...input, thread })?.threadId).toBe("pinned");
  for (const key of ["fromBot", "fromThread", "toBot", "thread"])
    expect(voiceDestination(config, store(), { ...input, [key]: "other" })).toBeUndefined();
  expect(voiceDestination(voiceRoute(undefined), store(), input)).toBeUndefined();
  expect(() => voiceRoute("{}")).toThrow();
});

it("refuses stale, out-of-scope and elevated destinations", () => {
  for (const patch of [{ archivedAt: 1 }, { pinned: false }, { projectId: "other" },
    { approvalMode: "full" as const }, { autoApprove: true }, { alwaysAllow: ["tool"] }])
    expect(() => voiceDestination(route, store(patch), input)).toThrow();
  for (const change of [{ reach: () => false }, { also: () => false }, { main: () => "pinned" }, { main: () => "audio" }])
    expect(() => voiceDestination(route, store(), { ...input, ...change })).toThrow();
});
