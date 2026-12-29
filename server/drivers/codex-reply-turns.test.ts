import { describe, expect, it, vi } from "vitest";
import { useCodexTurns } from "../testing/codex-driver-turns.ts";

vi.mock("./codex-release.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("./codex-release.ts")>(),
  readLatestCodexRelease: async () => "0.156.1",
}));

const replies = (events: Array<{ type: string }>) =>
  events.flatMap((event) => event.type === "item.completed" && "itemType" in event && event.itemType === "assistant_text" && "text" in event ? [event.text] : []);

describe("Codex commentary", () => {
  const fx = useCodexTurns();

  it("publishes the final answer and not the commentary", async () => {
    await fx.create({ mode: "commentary" });
    await fx.instance.adapter.sendTurn({ threadId: "t-commentary", text: "what is on today" });
    await fx.recorder.until((event) => event.type === "turn.completed");
    expect(fx.recorder.events.some((event) => event.type === "content.delta" && event.streamKind === "assistant_text" && event.delta === "Checking the calendar.")).toBe(true);
    expect(replies(fx.recorder.events)).toEqual(["done from fake codex"]);
  });

  it("keeps the commentary when the turn ends with no final answer", async () => {
    await fx.create({ mode: "commentary-only" });
    await fx.instance.adapter.sendTurn({ threadId: "t-commentary-only", text: "what is on today" });
    await fx.recorder.until((event) => event.type === "turn.completed");
    expect(replies(fx.recorder.events)).toEqual(["Checking the calendar."]);
  });

  it("keeps the commentary when the turn fails", async () => {
    await fx.create({ mode: "commentary-fail" });
    await fx.instance.adapter.sendTurn({ threadId: "t-commentary-fail", text: "what is on today" });
    const done = await fx.recorder.until((event) => event.type === "turn.completed");
    expect(done).toMatchObject({ ok: false });
    expect(replies(fx.recorder.events)).toEqual(["Checking the calendar."]);
  });

  it("keeps the commentary when the turn is stopped", async () => {
    await fx.create({ mode: "commentary-hold" });
    await fx.instance.adapter.sendTurn({ threadId: "t-commentary-hold", text: "what is on today" });
    await fx.recorder.until((event) => event.type === "content.delta" && event.streamKind === "assistant_text");
    await fx.instance.adapter.interruptTurn("t-commentary-hold");
    await fx.recorder.until((event) => event.type === "turn.completed");
    expect(replies(fx.recorder.events)).toEqual(["Checking the calendar."]);
  });
});
