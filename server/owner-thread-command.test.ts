import { expect, it } from "vitest";
import { ownerCommand, ownerCommandStarted } from "./owner-thread-command.ts";
const tasks = () => [{threadId:"r",title:"Night shift"}];
it("requires a fresh owner send and binds text, source, action and target", () => {
  const line = {role:"user",sendId:"a",text:"Please archive the room thread #Night shift."};
  const allowed = (extra = {}) => ownerCommand("s",{...line,...extra},"r",true,tasks);
  expect(allowed()).toBe(false);
  ownerCommandStarted("s","a",line.text)(true);
  expect(allowed()).toBe(true);
  for (const extra of [{automated:true},{via:"api"},{fromApp:true},{steered:true},{relayed:true},{peerAsk:{}},{role:"tool"},{text:"archive r"},{sendId:"b"}]) expect(allowed(extra)).toBe(false);
  expect(ownerCommand("other",line,"r",true,tasks)).toBe(false);
  expect(ownerCommand("s",line,"r",false,tasks)).toBe(false);
  expect(ownerCommand("s",line,"other",true,tasks)).toBe(false);
  expect(ownerCommand("s",line,"r",true,()=>tasks().concat(tasks()))).toBe(false);
});
it("handles the current chat, rejects a failed send and never interprets quotes", () => {
  const line = {role:"user",sendId:"b",text:"Close this chat"};
  const settle = ownerCommandStarted("s","b",line.text);
  expect(ownerCommand("s",line,"s",false,tasks)).toBe(true);
  expect(ownerCommand("s",line,"r",false,tasks)).toBe(false);
  settle(false);
  expect(ownerCommand("s",line,"s",false,tasks)).toBe(false);
  line.text = 'He said "close this chat"';
  ownerCommandStarted("s","b",line.text)(true);
  expect(ownerCommand("s",line,"s",false,tasks)).toBe(false);
});
