import { describe, expect, it } from "vitest";

import { createAutomationDestinations, type AutomationDestinationDeps } from "./automation-destinations.ts";
import { CLOUD_OUTSIDE_KEY } from "./cloud-sharing.ts";
import type { Routine } from "./routines.ts";

function world(writer: string, cloud = true, earlier: ReturnType<AutomationDestinationDeps["runs"]> = [], choice?: string) {
  const tasks = new Map<string, { threadId: string; title: string; archivedAt?: number }>([["person-chat", { threadId: "person-chat", title: "Person" }], ["hook-chat", { threadId: "hook-chat", title: "Hook · Results" }], ["main", { threadId: "main", title: "Main" }], ["fallback", { threadId: "fallback", title: "Fallback" }]]);
  const opened: Array<[string, string | null]> = [], closed = new Set<string>();
  let made = 0;
  const store = {
    bot: (id = "bot") => id === "bot" || id === "other" ? { id, mainThreadChoice: choice } : null,
    botByThread: (threadId: string) => tasks.has(threadId) || threadId === "main" || threadId === "later-main" || threadId === "other-main" ? { id: threadId === "other-main" ? "other" : "bot" } : null,
    createTask: (_botId: string, title: string, ...rest: unknown[]) => { const task = { threadId: `made-${++made}`, title }; tasks.set(task.threadId, task); (rest[6] as ((made: { threadId: string }) => void) | undefined)?.(task); return task; },
    messagesFor: () => [],
    taskByThread: (_botId: string, threadId: string) => threadId === "main" ? { threadId: "main", title: "Main" } : threadId === "later-main" ? { threadId: "later-main", title: "Later" } : threadId === "other-main" ? { threadId: "other-main", title: "Other" } : tasks.get(threadId),
  } as unknown as AutomationDestinationDeps["store"];
  let main = "main";
  const destinations = createAutomationDestinations({ store, mainThread: (botId) => botId === "other" ? "other-main" : (main === "main" && tasks.get("main")?.archivedAt !== undefined ? "fallback" : main), runs: () => earlier,
    cloud: cloud ? { owner: "owner", opener: () => writer, reportFromOthers: () => false, closedToAll: (threadId) => closed.has(threadId), opened: (threadId, person) => { opened.push([threadId, person]); } } : null });
  return { destinations, opened, tasks, closed, setMain: (threadId: string) => { main = threadId; } };
}
const routine = { id: "r", name: "Daily", botId: "bot", resultsThreadId: "person-chat" } as Routine;

describe("personal routine report destinations", () => {
  const automatic = { ...routine, resultsThreadId: undefined };
  it("follows the bot's live main chat and ignores a remembered last report", () => {
    const report = { state: "posted" as const, threadId: "person-chat", messageId: "message" };
    const w = world("owner", false, [
      { routineId: "r", botId: "bot", report: { state: "quiet" } },
      { routineId: "other", botId: "bot", report: { ...report, threadId: "wrong" } },
      { routineId: "r", botId: "other", report: { ...report, threadId: "wrong" } },
      { routineId: "r", botId: "bot", report },
    ]);
    const remembered = { ...automatic, lastReportedThreadId: "person-chat" };
    expect(w.destinations.routine(remembered, false)).toEqual({ threadId: "main", main: true });
    w.tasks.set("later-main", { threadId: "later-main", title: "Later" });
    w.setMain("later-main");
    expect(w.destinations.routine(remembered, false)).toEqual({ threadId: "later-main", main: true });
  });

  it("uses a saved choice first and falls back when the last thread is closed or missing", () => {
    const { destinations, tasks } = world("owner", false);
    const remembered = { ...automatic, lastReportedThreadId: "person-chat" };
    expect(destinations.routine({ ...remembered, resultsThreadId: "hook-chat" }, false)).toEqual({ threadId: "hook-chat" });
    Object.assign(tasks.get("person-chat")!, { closedBy: {} });
    expect(destinations.routine(remembered, false)).toEqual({ threadId: "main", main: true });
    tasks.delete("person-chat");
    expect(destinations.routine(remembered, false)).toEqual({ threadId: "main", main: true });
    expect(destinations.routine(automatic, false)).toEqual({ threadId: "main", main: true });
  });

  it("resolves results, another bot, and a pinned thread from one destination field", () => {
    const w = world("owner", false);
    expect(w.destinations.routine({ ...routine, resultsThreadId: undefined, destination: "results" }, false)).toEqual({ threadId: "made-1", previous: true });
    expect(w.destinations.routine({ ...routine, resultsThreadId: undefined, destination: "other" }, false)).toEqual({ threadId: "other-main", main: true });
    expect(w.destinations.routine({ ...routine, destination: "person-chat" }, false)).toEqual({ threadId: "person-chat" });
    expect(w.destinations.canChooseDestination("bot", "results")).toBe(true);
    expect(w.destinations.canChooseDestination("bot", "other")).toBe(true);
    expect(w.destinations.canChooseDestination("bot", "other-main")).toBe(true);
  });

  it("follows the live main chat even when a last report is remembered", () => {
    const remembered = { ...automatic, lastReportedThreadId: "person-chat" };
    const { destinations } = world("owner", false, [{ routineId: "r", botId: "bot", report: { state: "posted", threadId: "person-chat", messageId: "message" } }], "main");
    expect(destinations.routine(remembered, false)).toEqual({ threadId: "main", main: true });
    expect(destinations.routine(automatic, false)).toEqual({ threadId: "main", main: true });
  });

  it("falls back to the live main chat after that chat is archived", () => {
    const { destinations, tasks } = world("owner", false);
    Object.assign(tasks.get("main")!, { archivedAt: 5 });
    expect(destinations.routine(automatic, false)).toEqual({ threadId: "fallback", main: true });
  });
});

describe("where an automation reports on a Cloud", () => {
  it("keeps the chat a person's routine chose", () => {
    expect(world("p_someone").destinations.routine(routine, false)).toEqual({ threadId: "person-chat" });
  });

  it("gives a routine outside work wrote a chat of its own, whatever chat it names", () => {
    const w = world(CLOUD_OUTSIDE_KEY);
    expect(w.destinations.routine(routine, false)).toEqual({ threadId: "made-1" });
    expect(w.opened).toEqual([["made-1", CLOUD_OUTSIDE_KEY]]);
  });

  it("falls back to the current main when a pinned chat closes to everyone", () => {
    const w = world("owner");
    w.closed.add("person-chat");
    w.setMain("later-main");
    expect(w.destinations.routine({ ...routine, destination: "person-chat" }, false)).toEqual({ threadId: "later-main", main: true });
  });

  it("gives an event a chat of its own", () => {
    expect(world("owner").destinations.event({ webhookId: "w", webhookName: "Hook", botId: "bot" })).toBe("made-1");
  });

  it("leaves a chat that is closed to everyone, and reports and posts into a new one", () => {
    const w = world("owner", true, [{ routineId: "w", webhookId: "w", botId: "bot", resultsThreadId: "hook-chat" }]);
    const event = () => w.destinations.event({ webhookId: "w", webhookName: "Hook", botId: "bot" }), post = () => w.destinations.postThread({ botId: "bot", resultsThreadId: "hook-chat" }, false);
    expect([event(), post(), w.destinations.isAvailable("bot", "hook-chat")]).toEqual(["hook-chat", "hook-chat", true]);
    w.closed.add("hook-chat");
    expect([event(), post(), w.destinations.isAvailable("bot", "hook-chat")]).toEqual(["made-1", "made-2", false]);
    expect(["made-1", "made-2"].map((id) => w.tasks.get(id)!.title)).toEqual(["Hook · Results", "Updates"]);
    expect(w.opened, "whose each new chat is").toEqual([["made-1", "owner"], ["made-2", null]]);
  });
});

describe("where an outside event reports on a desktop or self-hosted home", () => {
  const event = { webhookId: "w", webhookName: "Hook", botId: "bot" };

  it("reports into the owning bot's main chat", () => {
    const w = world("owner", false);
    expect(w.destinations.event(event)).toBe("main");
    expect(w.tasks.has("made-1")).toBe(false);
  });

  it("does not keep an older Results chat for later runs", () => {
    const w = world("owner", false, [{ routineId: "w", webhookId: "w", botId: "bot", resultsThreadId: "hook-chat" }]);
    expect(w.destinations.event(event)).toBe("main");
    expect(w.destinations.eventThread("bot", null)).toBe("main");
  });

  it("follows a new main chat on the next delivery", () => {
    const w = world("owner", false);
    w.tasks.set("later-main", { threadId: "later-main", title: "Later" });
    w.setMain("later-main");
    expect(w.destinations.event(event)).toBe("later-main");
    expect(w.destinations.eventThread("bot")).toBe("later-main");
    expect(w.destinations.eventThread("bot", "main")).toBe("later-main");
    expect(w.destinations.eventThread("other", "other-main")).toBe("other-main");
  });

  it("lets a preferred thread on another bot be chosen", () => {
    const { destinations } = world("owner", false);
    expect(destinations.canChooseEventThread("bot", "other-main")).toBe(true);
    expect(destinations.isAvailable("bot", "other-main")).toBe(true);
  });

  it("routes results and another bot from destination", () => {
    const w = world("owner", false);
    expect(w.destinations.event({ ...event, destination: "results" })).toBe("made-1");
    expect(w.destinations.event({ ...event, destination: "other" })).toBe("other-main");
    expect(w.destinations.eventThread("bot", null, { destination: "other" })).toBe("other-main");
  });
});
