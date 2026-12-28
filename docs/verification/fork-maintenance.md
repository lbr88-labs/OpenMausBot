# Fork integration and rollback

Use Node 24, pnpm 10.33.0 and a clean, disposable home with no production credentials.
Install with `pnpm install --frozen-lockfile --ignore-scripts`. Use a short temporary directory for test sockets.

## Integration

Merge upstream into the fork, retaining the fork's workflows. The source baseline for this integration is
`1aa6f5fc2` (0.1.223). The package and data format release record stay at 0.1.221 because changing the package
version on main starts a release build. The data format still writes 2 and reads through 3. Reserve
`0.1.223-lbr1` for a separately authorized first fork release of that baseline, incrementing the suffix if used.
Maintenance does not tag, publish or deploy.

The mail parser bundles patched DOM utilities starting at 3.15.11. Both HTML conversion paths use parse5 8.
Keep KaTeX aligned across direct and Markdown consumers. The Electron packaging tools still request minimatch
9 and 10. Revisit when their ranges accept the fixes or a packaging build can verify the major upgrade.

## Verification

Run the following from the repository root and compare the resulting main tree with the tested tree.

```sh
pnpm exec tsc -p tsconfig.server.json
pnpm exec tsc -p tsconfig.json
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

## Editing instructions while keeping script progress

This optional server change uses the existing authenticated routine PATCH route.
No client change, configuration flag or data migration is required. Only use it
when the new instructions interpret the saved state exactly as before.

1. Build the reviewed revision using the prerequisites above. Run
   `pnpm exec vitest run server/routes/routines.test.ts server/routines.test.ts server/routine-script.test.ts server/deterministic-automations.e2e.test.ts`
   in isolation. Deployment and rollback on a live installation are unverified.
2. After release approval, deploy the reviewed server image through the normal
   release process. Verify the running revision includes this change. An older
   server may ignore unfamiliar fields and still return success.
3. Read the idle scripted bot routine from `GET /api/routines`. Retain its
   previous instructions and revision privately. Send only these two fields to
   `PATCH /api/routines/<id>`, using the actual current updatedAt value.

   ```json
   {"promptKeepingScriptProgress":"Report new activity only.","expectedUpdatedAt":1790000000000}
   ```

4. A 400 means the edit is invalid. On 409, reload and review the current
   definition and wait for pending work to finish before retrying. Never fall
   back to an ordinary prompt edit, which can discard progress.
5. Read back the new prompt and increased revision. Compare the entire scriptRun,
   script, enabled state, schedule, destination and nextRunAt. Verify continuity
   on the next natural run without forcing a run or logging private state.
6. To undo, use the same operation with the previous instructions and fresh
   revision before rolling back the image. Keep the latest progress intact.
