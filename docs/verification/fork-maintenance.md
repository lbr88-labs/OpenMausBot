# Fork integration and rollback

Use Node 24, pnpm 10.33.0 and a clean, disposable home with no production credentials.
Run the pnpm `install` command with `--frozen-lockfile --ignore-scripts`. Use a short temporary directory for test sockets.

## Integration

Merge upstream into the fork, retaining the fork's workflows. The source baseline for this integration is
`5c6a88e7a` (0.1.228). The package and data format release record stay at 0.1.221 because changing the package
version on main starts a release build. The data format still writes 2 and reads through 3. Use
`0.1.228-lbr1` for the next local image of that baseline, incrementing the suffix if used.
Do not tag, publish or deploy through release workflows. Confirm that the workflow directory matches the previous fork tip
and the application version has not changed before pushing. For a future release, check the sparse checkout
includes the modules imported by the release scripts, including `scripts/ci-version-bump.mjs`.

The mail parser bundles patched DOM utilities starting at 3.15.11. Both HTML conversion paths use parse5 8.
Keep KaTeX aligned across direct and Markdown consumers. The Electron packaging tools still request minimatch
9 and 10. Revisit when their ranges accept the fixes or a packaging build can verify the major upgrade.

The application, Miniflare and standalone relay use ws 8.23.4 to bound frame processing and decompression.
Keep js-yaml at 4.3.3 or later on the 4.x line for bounded sequence keys. Install the relay separately
with frozen dependencies and lifecycle scripts disabled.

The optional app watch is off by default. The separate broker needs migration 0008 before using follow-only bindings.
The server image does not run broker migrations. Keep the automatic voice note guard and verify that watch prompts
retain current-chat and pinned destinations.

## Verification

Run the following from the repository root and compare the resulting main tree with the tested tree.

```sh
(cd relay && pnpm exec tsc -p tsconfig.json && node --test --test-concurrency=1 test/*.test.ts)
pnpm exec vitest run server/routes/event-feed.test.ts server/phone-relay.test.ts server/sse-fanout.test.ts
pnpm exec tsc -p tsconfig.server.json
pnpm exec tsc -p tsconfig.json
pnpm exec tsc -p packages/phone-protocol/tsconfig.json
pnpm exec vitest run server/system-prompt.test.ts server/records-block.test.ts server/host/reply-voice-notes.test.ts server/app-triggers-watches.test.ts
pnpm exec vitest run scripts/testing/verification-docs.test.ts server/runtime/envelope.test.ts server/runtime-coordinator.test.ts
pnpm exec vitest run server/drivers/agents-catalog-wire.test.ts server/drivers/agents-bridge-wire.test.ts server/tool-schema-profile.test.ts
pnpm exec vitest run scripts/testing/dependency-advisories.test.ts server/email/inline-images.test.ts src/components/ChatMarkdown.test.ts
pnpm exec vitest run server/host/phones.test.ts server/app-settings/host.test.ts server/threads-opened-limit.test.ts server/drivers/codex-instructions.test.ts
pnpm exec vitest run server/automation-destinations.test.ts server/automation-reports.test.ts server/routine-results.e2e.test.ts server/automation-reports.e2e.test.ts server/question-cards.e2e.test.ts
```

Confirm replacement main chats receive subsequent reports, quiet runs leave no message, and decision cards accept
both taps and typed replies. Service sessions must never acquire phone access through the settings exception.

## Rollback (untested)

For a regression, revert the affected dependency commit or use `git revert -m 1` on the integration merge
from a new branch. Review the diff against the previous fork tip, repeat the frozen install and tests above,
and merge the revert through normal review. Reverting dependency fixes can reopen advisories.

## Chat attachment delivery

Use the integration prerequisites above. No new settings, permissions, schema changes or phone routes are needed.
Build the server and web client from the same commit using the existing image pipeline and an unused fork suffix.
Record the current image digest for rollback. Deploy the new image with the existing data volume and configuration,
then reload the web client. Separately packaged clients need a rebuild for the download-only UI changes.

Run these checks in a disposable home before rollout and against an isolated instance of the resulting build.

```sh
pnpm exec vitest run server/bot-attachment.test.ts server/attachments.test.ts server/message-file.test.ts server/zip-archive.test.ts
pnpm exec vitest run server/index-15.test.ts server/host/handoff-files.test.ts server/handoff-files.e2e.test.ts
pnpm exec vitest run server/drivers/agents-catalog-wire.test.ts server/drivers/agents-bridge-wire.test.ts src/components/AttachmentPreview.test.ts
```

Check that a bot can attach a test APK and a teammate can return it. Save the copy from the message and compare
its name and SHA-256 with the source. Expect attachment disposition, nosniff and application/vnd.android.package-archive.
The archive check looks for a manifest in the ZIP directory. It does not authenticate a publisher or verify installability.
Other unrecognized files use application/octet-stream and a private .bin storage path. Never launch the downloaded file.

Rollback (untested) by restoring the recorded image and reloading the client. Verify health and an existing download.
Keep the attachment store intact. Older servers may serve existing APKs as generic binaries and refuse new ones.

## Browser shadow roots

For the server image, keep the existing browser binary, profile settings and sandbox policy.
Before rollout, use a disposable profile with Chrome for Testing 159 and run the real Chrome cases.

```sh
OMB_CDP_CHROME=/path/to/chrome pnpm exec vitest run server/browser/cdp/s4-actions.e2e.test.ts -t 'native JSON viewer|both shadow modes'
```

Check that the JSON text remains readable after indexing and both author buttons are counted.
Build the verified main revision, retain the previous image and configuration, and switch the
server only after active browser sessions finish. Repeat the checks against an isolated instance
of that image. If a tab exits or author controls disappear, restore the previous image and
configuration and verify server health. Image rollout and rollback are unverified here.

## Server integration for 0.1.228

Use the frozen setup above. Retain the deployed standing voice route and the native browser root guard.
The server accepts an optional GPU build argument. Leave it empty for a CPU-only deployment.
Keep the existing workflow files. The contributor workflow in the upstream project uses a different event.
No data-format change is required. Check the image revision, configuration, mounts, active sessions and
server health before switching. Run the browser checks above with no existing browser sessions.

```sh
pnpm exec vitest run server/app-triggers.test.ts server/app-trigger-accounts.test.ts server/routines-alert-once.test.ts
pnpm exec vitest run server/host/voice-route.test.ts server/handoff-new-thread-model.e2e.test.ts server/bot-box/env.test.ts
pnpm exec vitest run server/question-card-typed-line.e2e.test.ts server/automation-reports.e2e.test.ts
```

Confirm that the results destination survives a reload and clears on a switch to main. Check that the voice
route stays server-only. For recovery use the prior immutable image with its saved configuration, repeat the
health and voice checks, and follow the source rollback instructions above. Live recovery is unverified.
