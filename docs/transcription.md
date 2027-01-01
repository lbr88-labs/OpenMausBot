# Selectable voice transcription

## Prerequisites and configuration

Use the existing voice-memo pairing. On a single-owner self-hosted server without guests, a device paired directly with a personal bearer session can also select OpenAI. Keep the existing OpenAI key in the server's `openai.key` setting. The server needs outbound HTTPS access to the [OpenAI transcription API](https://developers.openai.com/api/docs/guides/speech-to-text). Explicit requests send the recording to OpenAI and can incur charges. Never put the key in the client or log audio, Authorization headers or transcripts.

## Deployment and rollback

For the [self-hosted server](self-hosting.md), record the current image digest and preserve its configuration. From the reviewed checkout, set `OMB_IMAGE` to an unused local image tag with a fork suffix and run `docker compose -f deploy/docker-compose.yml build omb` using the installation's existing environment and overrides. Once active work is clear, pin that image in the installation and run `docker compose -f deploy/docker-compose.yml up -d --no-deps --no-build omb`. To roll back, restore the previous image reference, repeat the same service update and verify health and default dictation. Production rollout and rollback are unverified.

## Verification

1. With the paired session, call `GET /api/tts/voice-memo?provider=openai`. Expect `{"provider":"openai","model":"gpt-transcribe","maxBytes":12582912}`. A missing server key returns 409. This check does not contact OpenAI.
2. Send synthetic speech as a raw `audio/wav` body to `POST /api/tts/voice-memo?provider=openai`. Use 16-bit PCM, up to 12 MiB and five minutes. Check the returned `{"text":"…"}` against the known phrase. The provider deadline is 60 seconds.
3. Check that a provider failure returns 502 without a fallback. Verify that the original voice-memo and dictation clients still use their configured defaults.
