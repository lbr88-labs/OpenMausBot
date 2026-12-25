import type { Store } from "../store.ts";

type FinishRequest = {
  finishThread?: { archive: boolean; botId: string };
  generation: string;
  stopped?: boolean;
};

/** Close or archive the thread a bot asked to finish, once its turn has ended. */
export function settleFinishCurrentThread(
  request: FinishRequest | undefined,
  generation: string,
  event: { ok: boolean; threadId: string },
  deps: {
    store: Pick<Store, "taskByThread" | "bot" | "setTaskClosedBy" | "patchTask">;
    queuedThreadPosition(botId: string, threadId: string): number | null;
    awaitingAnswer(threadId: string): boolean;
    activeDirect(threadId: string): boolean;
  },
): void {
  if (!request?.finishThread || request.generation !== generation) return;
  const { archive, botId } = request.finishThread;
  delete request.finishThread;
  const task = deps.store.taskByThread(botId, event.threadId);
  const bot = deps.store.bot(botId);
  if (event.ok && !request.stopped && bot && task && deps.queuedThreadPosition(botId, event.threadId) === null &&
      !deps.awaitingAnswer(event.threadId) && !deps.activeDirect(event.threadId)) {
    deps.store.setTaskClosedBy(botId, event.threadId, { botId, name: bot.name, at: Date.now() });
    if (archive && !task.pinned) deps.store.patchTask(botId, event.threadId, { archivedAt: Date.now() });
  }
}
