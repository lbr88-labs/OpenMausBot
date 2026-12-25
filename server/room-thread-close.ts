import type { RoomThreadCloser, RoomThreadOwner } from "../shared/room-threads.ts";
import { endHeldUnread, isReply } from "./held-unread.ts";
import type { Store } from "./store.ts";

type Line = { role: string; kind?: string; from?: { botId?: string } };
type CloseStore = Pick<Store, "groupByThread" | "groupTaskByThread" | "patchGroupTask">;

/** A bot's close of the room thread its turn speaks in waits for that turn to end, so its own reply does not open the
 * thread again. Keyed by thread: a room thread has one speaker at a time. */
const closesAtTurnEnd = new Map<string, RoomThreadCloser>();
const archivesAtTurnEnd = new Set<string>();

export function setRoomThreadClosed(store: Pick<Store, "patchGroupTask">, groupId: string, threadId: string, by: RoomThreadCloser | null) {
  return store.patchGroupTask(groupId, threadId, { closed: by ? { at: Date.now(), by } : null });
}

let botClosed: ((threadId: string, by: RoomThreadCloser, owner: RoomThreadOwner | undefined, at: number) => void) | null = null;

/** Who is told when a bot's close of a room thread takes effect (team-messages.ts threadChanged); one listener. */
export function onBotThreadClose(listener: typeof botClosed): void {
  botClosed = listener;
}

export function closeRoomThreadAtTurnEnd(threadId: string, bot: { id: string; name: string }): void {
  closesAtTurnEnd.set(threadId, { kind: "bot", id: bot.id, name: bot.name });
}

export function archiveRoomThreadAtTurnEnd(threadId: string): void {
  archivesAtTurnEnd.add(threadId);
}

/** A close that takes effect now: the patch, and whoever is told about it, as a close settled at the end of a turn does. */
export function closeRoomThreadNow(store: Pick<Store, "patchGroupTask">, groupId: string, threadId: string, by: RoomThreadCloser): void {
  const closed = setRoomThreadClosed(store, groupId, threadId, by);
  if (closed?.closedAt !== undefined) botClosed?.(threadId, by, closed.owner, closed.closedAt);
}

export function settleRoomThreadClose(store: Pick<Store, "groupTaskByThread" | "patchGroupTask">, groupId: string, threadId: string): void {
  const by = closesAtTurnEnd.get(threadId);
  const archive = archivesAtTurnEnd.has(threadId);
  closesAtTurnEnd.delete(threadId);
  archivesAtTurnEnd.delete(threadId);
  const task = store.groupTaskByThread(groupId, threadId);
  if (!task) return;
  if (by && task.closedAt === undefined) closeRoomThreadNow(store, groupId, threadId, by);
  if (archive && task.pinned !== true && store.groupTaskByThread(groupId, threadId)?.archivedAt === undefined) {
    store.patchGroupTask(groupId, threadId, { archivedAt: Date.now() });
  }
}

/** A person's line or a bot's reply in a closed room thread opens it again, so nothing new hides under a fold. A
 * person's line also cancels a close the answering bot asked for, since that bot has not read it, and so does another
 * bot's reply: a close asked for before that post must not fold it into the room feed. */
function reopenOnLine(store: CloseStore, threadId: string, line: Line): void {
  const person = line.role === "user";
  if (!person && !isReply(line)) return;
  const asked = closesAtTurnEnd.get(threadId);
  if (person || (asked && line.from?.botId !== undefined && line.from.botId !== asked.id)) {
    closesAtTurnEnd.delete(threadId);
    archivesAtTurnEnd.delete(threadId);
  }
  const group = store.groupByThread(threadId);
  if (!group || group.dm) return;
  if (store.groupTaskByThread(group.id, threadId)?.closedAt !== undefined) setRoomThreadClosed(store, group.id, threadId, null);
}

export function afterNewLine(store: CloseStore & Parameters<typeof endHeldUnread>[0], threadId: string, line: Line): void {
  endHeldUnread(store, threadId, line);
  reopenOnLine(store, threadId, line);
}
