// Where an automation's runs report: the chat a routine chose, else the bot's main chat. Outside events use that
// same main chat unless a destination is set. On a Cloud home a chat the owner writes in never gets words they
// did not choose, so a Mac they lend stays theirs there: a routine someone else wrote, and every outside event,
// report into a chat of its own.
import { destinationOrMain, isReservedDestination, savedDestination } from "../shared/destination.ts";
import { CLOUD_OUTSIDE_KEY } from "./cloud-sharing.ts";
import type { Routine, RoutineRun } from "./routines.ts";
import { threadTitleFrom, type Message, type Store, type TaskRecord } from "./store.ts";

export interface AutomationDestinationDeps {
  store: Pick<Store, "bot" | "botByThread" | "createTask" | "messagesFor" | "taskByThread">;
  mainThread(botId: string): string | undefined;
  runs(): readonly Pick<RoutineRun, "webhookId" | "routineId" | "botId" | "resultsThreadId" | "report">[];
  /** Only on a Cloud home. */
  cloud: {
    /** Null on a team, where the chats of an outside event are everyone's. */
    owner: string | null;
    personal?: boolean;
    /** Who a routine's chat counts as opened by. */
    opener(routineId: string, routine?: Routine): string;
    reportFromOthers(line: Message): boolean;
    /** Called for each chat made here, before anyone sees it; null: nobody's in particular. */
    opened(threadId: string, person: string | null): void;
    /** Whether nobody can read this chat any more (host/conversation-owners.ts). */
    closedToAll?(threadId: string): boolean;
  } | null;
}

export interface EventDestination {
  webhookId: string;
  webhookName: string;
  botId: string;
  eventSource?: "app" | "wait";
  waitSetBy?: "owner" | "person";
  destination?: string | null;
  preferredThreadId?: string | null;
}

function legacyResultsThread(routineName: string, task: Pick<TaskRecord, "title">): boolean {
  return task.title.endsWith(" · Results") || task.title === threadTitleFrom(`${routineName} · Results`);
}

/** The chat a routine opened for its own results, which no person has written in. */
export function isOwnResultsChat(routineName: string, task: Pick<TaskRecord, "title" | "askedAt">): boolean {
  return legacyResultsThread(routineName, task) && task.askedAt === undefined;
}

export function createAutomationDestinations(deps: AutomationDestinationDeps) {
  const { store, cloud } = deps;
  const available = (task: TaskRecord | null | undefined): task is TaskRecord =>
    Boolean(task && !task.routineRunId && !task.archivedAt && !task.closedBy && !cloud?.closedToAll?.(task.threadId));
  const newChat = (botId: string, title: string, person: string | null) =>
    store.createTask(botId, title, false, undefined, undefined, undefined, undefined, undefined, (created) => cloud?.opened(created.threadId, person))?.threadId;
  const chatOfItsOwn = (botId: string, name: string, person: string | null = null) => newChat(botId, `${name} · Results`, person);
  function openThread(threadId: string): TaskRecord | undefined {
    const owner = store.botByThread(threadId);
    const task = owner && !owner.hidden ? store.taskByThread(owner.id, threadId) : undefined;
    return available(task) ? task : undefined;
  }
  function liveBot(botId: string) {
    const bot = store.bot(botId);
    return bot && !bot.hidden ? bot : undefined;
  }
  function liveMain(botId: string): string | undefined {
    return liveBot(botId) ? deps.mainThread(botId) : undefined;
  }
  function isAvailable(_botId: string, threadId: string): boolean {
    return Boolean(openThread(threadId));
  }
  function canChooseDestination(_botId: string, value: string): boolean {
    const destination = value.trim();
    if (!destination || isReservedDestination(destination)) return !cloud;
    if (liveBot(destination)) return !cloud;
    return !cloud && isAvailable(_botId, destination);
  }
  function keptResults(id: string, botId: string, name: string, remembered?: string): string | undefined {
    const pin = remembered && !isReservedDestination(remembered) && !liveBot(remembered) ? remembered : undefined;
    const history = deps.runs().filter((run) => run.webhookId === id || run.routineId === id);
    const earlier = pin && openThread(pin) ? pin : history.find((run) => run.resultsThreadId)?.resultsThreadId;
    const kept = earlier ? openThread(earlier) : undefined;
    const lines = kept ? store.messagesFor(kept.threadId) : undefined;
    const stillItsOwn = kept && lines && (lines.length === 0 || legacyResultsThread(name, kept) || Boolean(cloud && lines.some(cloud.reportFromOthers)));
    return stillItsOwn ? kept.threadId : chatOfItsOwn(botId, name, cloud?.owner);
  }
  function resolveSaved(ownerBotId: string, saved: string | undefined, id: string, name: string, remembered?: string): { threadId: string; main?: true; previous?: true } | undefined {
    const destination = destinationOrMain({ destination: saved });
    if (destination === "main") {
      const threadId = liveMain(ownerBotId);
      return threadId ? { threadId, main: true } : undefined;
    }
    if (destination === "results") {
      const threadId = keptResults(id, ownerBotId, name, remembered);
      return threadId ? { threadId, previous: true } : undefined;
    }
    if (liveBot(destination)) {
      const threadId = liveMain(destination);
      return threadId ? { threadId, main: true } : undefined;
    }
    const pinned = openThread(destination);
    if (pinned) return { threadId: pinned.threadId };
    const threadId = liveMain(ownerBotId);
    return threadId ? { threadId, main: true } : undefined;
  }
  const destinations = {
    isAvailable,
    canChooseDestination,
    postThread(trigger: { botId: string; resultsThreadId?: string }, forceNew: boolean): string | undefined {
      const previous = trigger.resultsThreadId ? openThread(trigger.resultsThreadId) : undefined;
      return !forceNew && previous ? previous.threadId : newChat(trigger.botId, "Updates", null);
    },
    canChooseEventThread(botId: string, threadId: string): boolean {
      return canChooseDestination(botId, threadId);
    },
    eventThread(botId: string, preferredThreadId?: string | null, dest?: Partial<EventDestination>): string | undefined {
      return destinations.event({
        webhookId: dest?.webhookId ?? "",
        webhookName: dest?.webhookName ?? "",
        botId,
        preferredThreadId,
        destination: dest?.destination,
        eventSource: dest?.eventSource,
        waitSetBy: dest?.waitSetBy,
      });
    },
    routine(routine: Routine, forceNew: boolean): { threadId: string; main?: true; previous?: true } | undefined {
      const opener = cloud?.opener(routine.id, routine);
      if (cloud && opener === CLOUD_OUTSIDE_KEY) {
        const threadId = chatOfItsOwn(routine.botId, routine.name, opener);
        return threadId ? { threadId } : undefined;
      }
      if (!liveBot(routine.botId)) return undefined;
      const saved = forceNew ? undefined : savedDestination(routine);
      const chosen = resolveSaved(routine.botId, saved, routine.id, routine.name, routine.resultsThreadId);
      const main = liveMain(routine.botId);
      const mainAllowed = Boolean(main && (!cloud || opener === cloud.owner));
      if (!cloud) return chosen ?? (main ? { threadId: main, main: true } : undefined);
      if (chosen && !chosen.main) return chosen;
      if (chosen?.main && mainAllowed) return chosen;
      if (mainAllowed && main) return { threadId: main, main: true };
      const threadId = chatOfItsOwn(routine.botId, routine.name, opener!);
      return threadId ? { threadId } : undefined;
    },
    event(input: EventDestination): string | undefined {
      if (!liveBot(input.botId)) return undefined;
      if (!cloud) {
        const resolved = resolveSaved(input.botId, savedDestination(input), input.webhookId, input.webhookName || "Updates");
        return resolved?.threadId ?? liveMain(input.botId);
      }
      const history = deps.runs().filter((run) => run.webhookId === input.webhookId && run.botId === input.botId);
      const earlier = history.find((run) => run.resultsThreadId)?.resultsThreadId;
      const kept = earlier ? store.taskByThread(input.botId, earlier) : undefined;
      const lines = available(kept) ? store.messagesFor(kept.threadId) : undefined;
      const stillItsOwn = kept && lines && (lines.length === 0 || lines.some(cloud.reportFromOthers));
      return stillItsOwn ? kept.threadId : chatOfItsOwn(input.botId, input.webhookName, cloud.owner);
    },
  };
  return destinations;
}
