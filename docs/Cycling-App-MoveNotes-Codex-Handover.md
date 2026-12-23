# Cycling app → MoveNotes import handover

Implement the first working integration in the **cycling app repository**. A user should be able to connect their MoveNotes account with an import key, send one completed ride, and see that ride once in their private MoveNotes Journal. Read the cycling app’s `AGENTS.md` before editing. Inspect its completed-workout model, settings, credential storage, networking and test conventions first.

The MoveNotes side is implemented in commit `775e677`. The external-import migration has been applied on the shared dev machine’s local Supabase stack. Production deployment is outside this handover.

## Read the contract

- [External activity import guide](external-activity-import.md)
- [OpenAPI contract](external-activity-import.openapi.yaml)

If the cycling app checkout cannot open relative links, the files are under `/home/thijs/Projects/my-activity-app/docs/` on the shared dev machine.

## Implement in this order

1. **Find the stable completed-ride ID.** Reuse the persisted ID of the completed ride as `externalId`. Derive the request from the saved ride so reopening it, restarting the app or retrying after a timeout still sends the same ID. Scope any recorded export status to the ride and active MoveNotes connection so reconnecting to a different account does not inherit the previous account’s success status.
2. **Add the pilot connection setting.** In MoveNotes, a signed-in user opens **Settings → Connections → Cycling app → Create import key**. In the cycling app, provide a masked input for that key. Use the existing secure credential storage for the actual platform, or the existing backend’s secret storage if exports run server-side. Keep the key out of source, logs, analytics, crash reports, query strings and ordinary preferences. Prefer the app’s existing secure storage and network client. An entered key is saved locally until an import confirms it works. Keep the key entry flow separate from connection health, because the API has no read or key-check endpoint.
3. **Send a saved ride on demand.** Add **Send to MoveNotes** to the completed ride screen using its existing actions. Save the ride before attempting export. Show a short sending state and prevent concurrent taps. A failed export leaves the ride available. For this pilot, keep exporting user-initiated. Resume and retry from the same saved ride with the same `externalId`.
4. **Verify one ride end to end.** Use the dev stack and a disposable account. Run the cycling app’s relevant tests and build. Exercise the test cases below with at least one actual request through local Supabase.

## HTTP contract

Send one UTF-8 JSON object with `POST /functions/v1/external-activity-import`, `Authorization: Bearer <import key>` and `Content-Type: application/json`. The API derives the MoveNotes account and app from the key. It needs no Supabase session token, anon key, service-role key, user ID or email address.

```json
{
  "version": 1,
  "externalId": "completed-ride-42",
  "date": "2026-12-23",
  "startedAt": "2026-12-23T09:00:00+01:00",
  "type": "indoor_cycling",
  "title": "Indoor ride",
  "durationMinutes": 45
}
```

- `externalId` is case-sensitive, with 1–128 characters from letters, digits, dot, underscore, colon, slash and hyphen. Choose a deterministic representation if the cycling app’s IDs contain other characters.
- `date` is the ride’s local calendar date. Optional `startedAt` must include seconds and a UTC offset or `Z`. Its date portion must match `date`. If the app stores UTC and a recorded local time zone, use that zone to format the start and derive the date together. If only the date was recorded, omit `startedAt`.
- Convert duration to **minutes** and distance to **kilometres**. Preserve a genuine zero. Omit unknown measurements, including distance for an indoor ride without a measured or estimated distance already recorded by the cycling app. Omit `type` to use MoveNotes’ cycling default, or send `indoor_cycling` for an indoor ride.
- `title` is optional and limited to 120 characters. Route-less indoor rides need no route. Only send an existing precision-5 encoded route when appropriate. Keep the request within 16 KiB. Notes, photos and reflections stay in the MoveNotes Journal flow.

| Result | Cycling app behavior |
| --- | --- |
| `201 created` | Mark the ride as sent. Store the returned `activityId` with that export record if useful. |
| `200 duplicate` | Treat as success. The response includes the already-imported `activityId`. |
| `400`, `413`, `415` | Show a useful export error. Correct the payload before sending again. |
| `401` | Ask the user to replace the saved key. Stop retries with that key. |
| `410 deleted` | Show that this ride was deleted in MoveNotes. End retries for this account and ride. Keep the same external ID. |
| Timeout, connection error or `503` | Show that delivery could not be confirmed. Retry with backoff or let the user tap Retry. Keep the original external ID. |

A timeout can happen after MoveNotes commits the activity. A repeat with the same ID resolves that ambiguity. Issuing a replacement key for the same MoveNotes account preserves duplicate and deletion protection. Removing the saved key in the cycling app only forgets that device’s credential. To disable the key entirely, the user selects **Revoke access** in MoveNotes.

## Local verification

Configure the **base Supabase URL** for the environment where the request actually runs. On the shared dev machine it is `http://127.0.0.1:54321` for host processes. An Android emulator reaching the host uses `http://10.0.2.2:54321` if its development networking allows it. Docker and physical devices need an address reachable from their own network context. Keep that setup in local development configuration.

If the endpoint is missing, verify that local Supabase is running, that it contains migration `20261223010000_external_activity_import.sql`, and that the local `external-activity-import` Edge Function is served from the MoveNotes checkout. The migration and function are separate. A working Connections screen confirms the migration is present, while the import endpoint still needs the function runtime. Keep verification on local or approved test services.

- [ ] A completed ride appears as **Cycling app** in the correct MoveNotes Journal. It stays private, and **Add details** offers the optional reflection.
- [ ] Retrying within the app and resending after restart both produce one Journal activity. A local ride survives an offline send attempt.
- [ ] Editing the imported title or adding a reflection in MoveNotes survives a repeat send.
- [ ] Deleting the imported activity produces `410` on resend, including after relinking with a fresh key. The ride stays in the cycling app.
- [ ] A revoked key produces `401`. Zero duration or distance keeps its value, unknown fields stay omitted, and a ride started around midnight retains its local date.
- [ ] Report the cycling app’s modified files, test results, local environment and any unverified behavior.

The pilot scope is manual key linking and exporting completed rides. Browser-based account approval, automatic syncing, production rollout, workout plans, raw sensor streams and changes to Polar, Strava or the MoveNotes import API are separate work.
