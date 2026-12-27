import { isReservedDestination, savedDestination } from "../shared/destination.ts";

export function applyEventDestination(
  trigger: { botId: string; groupId?: string; destination?: string; preferredThreadId?: string },
  patch: { destination?: string | null; preferredThreadId?: string | null },
  canChoose: ((botId: string, destination: string) => boolean) | undefined,
  refuse: (message: string) => never,
) {
  const asked = patch.destination !== undefined ? patch.destination : patch.preferredThreadId;
  if (asked === undefined) {
    const saved = savedDestination({ destination: trigger.destination, preferredThreadId: trigger.preferredThreadId });
    if (!saved || saved === "main") {
      delete trigger.destination;
      delete trigger.preferredThreadId;
    }
    return;
  }
  if (asked === null || asked.trim() === "" || asked.trim() === "main") {
    delete trigger.destination;
    delete trigger.preferredThreadId;
    return;
  }
  const destination = asked.trim();
  if (trigger.groupId || !canChoose?.(trigger.botId, destination)) refuse("Choose main, results, a bot, or an open thread");
  trigger.destination = destination;
  if (!isReservedDestination(destination)) trigger.preferredThreadId = destination;
  else delete trigger.preferredThreadId;
}
