/** Only a turn that has publish_page is told how publishing works. */
export const PUBLISH_HABIT =
  "\n\npublish_page publishes a shareable web page link when the user asks to publish or share one.";

export function replyHabitsPrompt(publish: boolean): string {
  return publish ? PUBLISH_HABIT : "";
}

export const REFUSED_NEXT_STEP = "";
