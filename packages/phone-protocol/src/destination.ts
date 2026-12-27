/** Where an automation's reports land. Unset, empty, or `main` means the owning bot's live main chat. */
export type Destination = string;

export function savedDestination(value: {
  destination?: string | null;
  resultsThreadId?: string | null;
  preferredThreadId?: string | null;
}): string | undefined {
  for (const candidate of [value.destination, value.resultsThreadId, value.preferredThreadId]) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return undefined;
}

export function destinationOrMain(value: {
  destination?: string | null;
  resultsThreadId?: string | null;
  preferredThreadId?: string | null;
}): string {
  return savedDestination(value) ?? "main";
}

export function isReservedDestination(value: string): boolean {
  return value === "main" || value === "results";
}
