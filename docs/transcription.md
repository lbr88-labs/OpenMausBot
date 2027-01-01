# Selectable voice transcription

## Prerequisites and configuration

Use a direct HTTPS connection to the server and an owner session or a personal paired device bearer session. Keep the existing OpenAI key in the server's `openai.key` setting. The server needs outbound HTTPS access to the [OpenAI transcription API](https://developers.openai.com/api/docs/guides/speech-to-text). Explicit requests send the recording to OpenAI and can incur charges. Never put the key in the client or log audio, Authorization headers or transcripts.

## Deployment and rollback

For the [self-hosted server](self-hosting.md), record the current image digest and preserve its configuration. From the reviewed checkout, set `OMB_IMAGE` to an unused local image tag with a fork suffix and run `docker compose -f deploy/docker-compose.yml build omb` using the installation's existing environment and overrides. Once active work is clear, pin that image in the installation and run `docker compose -f deploy/docker-compose.yml up -d --no-deps --no-build omb`. To roll back, restore the previous image reference, repeat the same service update and verify health and default dictation. Production rollout and rollback are unverified.

## Verification

1. Check server health. With a paired bearer session, call `GET /api/tts/transcription-options`. Expect `{"models":["gpt-transcribe"]}` when the key is configured and `{"models":[]}` otherwise. This checks configuration only.
2. Send synthetic speech as a raw `audio/wav` body to `POST /api/tts/transcribe?model=gpt-transcribe`. Use 16-bit PCM, mono or stereo, at most 192 kHz, 12 MiB and five minutes. Upload and provider requests each have a 60-second deadline. Check the returned `{"text":"…"}` against the known phrase.
3. Check that unknown or repeated models return 400, an unavailable selection returns 409 and a provider failure returns 502 without a fallback. Confirm the existing no-model request still uses the configured default with its existing access rules.
