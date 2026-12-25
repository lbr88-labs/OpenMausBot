import { createHash } from "node:crypto";
import { createPhoneSends } from "./phones/sends.ts";

const accepted = createPhoneSends();
const pending = new Set<string>();
const proof = (thread: string, send: string, text: string) =>
  createHash("sha256").update(JSON.stringify([thread, send, text])).digest("hex");

export function ownerCommandStarted(thread: string, send: string, text: string) {
  const key = proof(thread, send, text);
  pending.add(key);
  return (ok: boolean) => {
    pending.delete(key);
    if (ok) accepted.note(key);
  };
}

type Line = { role: string; sendId?: string; text?: string; automated?: boolean; peerAsk?: unknown; relayed?: boolean; via?: unknown; fromApp?: unknown; steered?: boolean };
export function ownerCommand(thread: string, line: Line | undefined, target: string, archive: boolean, candidates: () => {threadId: string; title: string}[]) {
  if (!line || line.role !== "user" || !line.sendId || !line.text || line.automated || line.peerAsk || line.relayed || line.via || line.fromApp || line.steered) return false;
  const key = proof(thread, line.sendId, line.text);
  if (!pending.has(key) && !accepted.has(key)) return false;
  const match = /^(?:please |(?:can|could|would) you (?:please )?)?(archive|close) (.+?)(?: please)?[.!?]?$/i.exec(line.text.trim());
  if (!match || (match[1]!.toLowerCase() === "archive") !== archive) return false;
  const name = match[2]!;
  if (/^(?:this|current|the current)(?: (?:chat|thread|conversation))?$/i.test(name)) return thread === target;
  const ref = name.replace(/^(?:(?:the|my) )?(?:(?:room )?(?:thread|chat|conversation) )?#?/i, "");
  if (ref === target) return true;
  const found = candidates().filter(t => t.title.toLowerCase() === ref.toLowerCase());
  return found.length === 1 && found[0]!.threadId === target;
}
