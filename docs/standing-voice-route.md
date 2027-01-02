# Standing voice handoffs

[Server deployment](deploy-vps.md)

## Prerequisites

Use two existing non-main conversations on different bots. Pin the destination and set its approval mode to Ask with no saved grants. Use a dedicated destination with no project, delegation owner or private flag. Check the models on both conversations separately. The route never selects a model.

## Configuration and deployment

Set the server environment variable `OMB_VOICE_ROUTE` to a single JSON object using the four actual IDs in the private deployment settings.

```json
{"fromBot":"source-bot","fromThread":"source-chat","toBot":"recipient-bot","toThread":"recipient-chat"}
```

Build and deploy the server with the normal release procedure. Recreate the server process to load the environment. Invalid configuration stops startup. A missing or ineligible destination rejects the matching request.

Direct work sent with automatic return from the source to this recipient uses the pinned conversation for new, standing or explicitly addressed destination requests. Concurrent requests queue there. The receiving conversation keeps its approval settings. Results go back through the original assignment. Other explicit destinations, rooms, external clients, notices and consultations keep their usual routing.

## Verification

Run the voice route tests and the handoff model fixture. Send two silent read-only requests from the configured conversation. Check that both assignment records have the same destination, each response reaches its own requester, both main chats stay quiet and approval settings stay unchanged. Repeat from another source and verify it uses normal routing. Measure completion times separately from speech processing. Production timings require a live deployment.

## Rollback

Remove `OMB_VOICE_ROUTE` and recreate the server. Verify ordinary routing resumes. To revert the binary as well, restore the previous image by digest. No thread data migration is required.
