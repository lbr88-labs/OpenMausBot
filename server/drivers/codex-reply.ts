// Codex app-server agent messages carry `phase`: `commentary` is a progress note, `final_answer` is the reply.
// Codex writes the final answer as a self-contained message because its own client hides earlier commentary.

export interface CodexReplyItem {
  id?: unknown;
  text?: unknown;
  phase?: unknown;
}

export interface CodexHeldReply {
  item: CodexReplyItem;
  text: string;
  streamed: boolean;
}

/** Holds `commentary` until the turn ends. A later reply drops it; a turn that ends with no reply keeps what was said. */
export class CodexTurnReply {
  private held: CodexHeldReply[] = [];
  private open = new Map<string, string>();
  private answered = false;

  delta(itemId: unknown, delta: string): void {
    const id = typeof itemId === "string" ? itemId : "";
    this.open.set(id, (this.open.get(id) ?? "") + delta);
  }

  /** The reply to publish now, or null when this item is commentary held for the end of the turn. */
  take(item: CodexReplyItem): CodexHeldReply | null {
    const text = typeof item.text === "string" ? item.text : "";
    const id = typeof item.id === "string" ? item.id : "";
    const streamed = this.open.has(id);
    this.open.delete(id);
    if (!text.trim()) return null;
    if (item.phase === "commentary" && !this.answered) {
      this.held.push({ item, text, streamed });
      return null;
    }
    this.held = [];
    this.open.clear();
    this.answered = true;
    return { item, text, streamed };
  }

  /** Commentary, and any message that streamed but never completed, when the turn produced no reply. */
  finish(): CodexHeldReply[] {
    if (this.answered) {
      this.held = [];
      this.open.clear();
      return [];
    }
    const kept = this.held;
    this.held = [];
    for (const [id, text] of this.open) {
      if (text.trim()) kept.push({ item: { id }, text, streamed: true });
    }
    this.open.clear();
    return kept;
  }
}
