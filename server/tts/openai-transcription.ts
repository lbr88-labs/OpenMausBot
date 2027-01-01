import type { AppConfig } from "../config.ts";
import { readAudioBody } from "./audio-body.ts";
import { TRANSCRIBE_TIMEOUT_MS } from "./audio-refused.ts";
import { TRANSCRIBE_MAX_BYTES, type Recording } from "./hearing.ts";

export const transcriptionModels = ["gpt-transcribe"] as const;
type Model = typeof transcriptionModels[number];

export function openAiHearing(model: Model, key: string) {
  return {
    name: model,
    maxBytes: TRANSCRIBE_MAX_BYTES,
    stillSelected: (current: AppConfig) => current.openai?.key?.trim() === key,
    async transcribe(recording: Recording, signal: AbortSignal): Promise<string> {
      if (recording.mime !== "audio/wav") throw new Error("WAV required");
      const form = new FormData();
      form.set("file", new Blob([new Uint8Array(recording.bytes)], { type: recording.mime }), "speech.wav");
      form.set("model", model);
      const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST", redirect: "error", headers: { authorization: `Bearer ${key}` }, body: form,
        signal: AbortSignal.any([signal, AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS)]),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error("Transcription failed");
      }
      const result = JSON.parse(new TextDecoder().decode(await readAudioBody(response, "transcript"))) as { text?: unknown };
      if (typeof result?.text !== "string") throw new Error("Invalid transcript");
      return result.text.trim();
    },
  };
}
