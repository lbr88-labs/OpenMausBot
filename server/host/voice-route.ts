import type { Store, TaskRecord } from "../store.ts";
import { OUTSIDE_STAYS_HERE } from "./outside-lineage.ts";

interface Route {
  fromBot: string;
  fromThread: string;
  toBot: string;
  toThread: string;
}

export function voiceRoute(raw: string | undefined): Route | undefined {
  if (!raw) return undefined;
  const route = JSON.parse(raw);
  if (!route || !["fromBot", "fromThread", "toBot", "toThread"].every(key =>
    typeof route[key] === "string" && /^[\w-]{1,128}$/.test(route[key])) ||
    route.fromBot === route.toBot || route.fromThread === route.toThread) {
    throw new Error("Invalid OMB_VOICE_ROUTE");
  }
  return route;
}

export function voiceDestination(route: Route | undefined, store: Pick<Store, "taskByThread">,
  input: Omit<Route, "toThread"> & { thread: string; main: (id: string) => string | undefined;
    also: (task: TaskRecord) => boolean; reach: (task: TaskRecord) => boolean }): TaskRecord | undefined {
  if (!route || input.fromBot !== route.fromBot || input.fromThread !== route.fromThread ||
      input.toBot !== route.toBot || !["new", "standing", route.toThread].includes(input.thread)) return undefined;
  const source = store.taskByThread(route.fromBot, route.fromThread);
  const target = store.taskByThread(route.toBot, route.toThread);
  if (target && !input.reach(target)) throw new Error(OUTSIDE_STAYS_HERE);
  // Only an independently pinned, approval-gated conversation can receive this route.
  if (!source || source.openedBy || source.archivedAt !== undefined || source.closedBy ||
      !target || !target.pinned || target.archivedAt !== undefined || target.closedBy || target.openedBy ||
      target.projectId || ("private" in target && target.private) || target.approvalMode !== "ask" || target.autoApprove ||
      target.alwaysAllow?.length || !input.also(target) || input.main(route.toBot) === route.toThread ||
      input.main(route.fromBot) === route.fromThread) throw new Error("The configured voice route is unavailable");
  return target;
}
