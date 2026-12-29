import { describe, expect, it } from "vitest";
import { CodexTurnReply } from "./codex-reply.ts";

describe("CodexTurnReply", () => {
  it("holds commentary and publishes only the final answer", () => {
    const reply = new CodexTurnReply();
    reply.delta("c1", "Checking the");
    reply.delta("c1", " calendar.");
    expect(reply.take({ id: "c1", text: "Checking the calendar.", phase: "commentary" })).toBeNull();
    reply.delta("f1", "You have two meetings.");
    expect(reply.take({ id: "f1", text: "You have two meetings.", phase: "final_answer" })).toEqual({
      item: { id: "f1", text: "You have two meetings.", phase: "final_answer" },
      text: "You have two meetings.",
      streamed: true,
    });
    expect(reply.finish()).toEqual([]);
  });

  it("keeps commentary when the turn ends with no final answer", () => {
    const reply = new CodexTurnReply();
    expect(reply.take({ id: "c1", text: "Still looking.", phase: "commentary" })).toBeNull();
    expect(reply.finish()).toEqual([{ item: { id: "c1", text: "Still looking.", phase: "commentary" }, text: "Still looking.", streamed: false }]);
  });

  it("keeps a message that streamed and never completed", () => {
    const reply = new CodexTurnReply();
    reply.delta("c1", "Halfway through");
    expect(reply.finish()).toEqual([{ item: { id: "c1" }, text: "Halfway through", streamed: true }]);
  });

  it("treats a message with no phase as the reply", () => {
    const reply = new CodexTurnReply();
    expect(reply.take({ id: "m1", text: "done from fake codex" })).toMatchObject({ text: "done from fake codex", streamed: false });
    expect(reply.finish()).toEqual([]);
  });
});
