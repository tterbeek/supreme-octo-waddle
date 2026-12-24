# External activity import v1

The first consumer is the Voomio. In MoveNotes, sign in and open **Settings → Connections**. Create a key under **Voomio** and copy it to the consumer's secure configuration. MoveNotes shows the key once. It expires in 30 days. Replacing or revoking the key disables the previous one and keeps imported activities and deletion markers. The key permits activity imports for this connection only. A connection is considered linked for this pilot as soon as the owner issues its key.

The API is a server-to-server POST to the Supabase project's `/functions/v1/external-activity-import` endpoint. Use TLS outside local development. Use the same stable `externalId` for retries. The app and MoveNotes user are identified by the key. The consumer does not need the owner's email address, ID, login tokens or any Supabase server credentials.

```sh
curl --request POST "${MOVENOTES_URL}/functions/v1/external-activity-import" \
  --header "Authorization: Bearer ${MOVENOTES_IMPORT_KEY}" \
  --header "Content-Type: application/json" \
  --data '{"version":1,"externalId":"ride-42","date":"2026-12-23","startedAt":"2026-12-23T09:00:00+01:00","type":"indoor_cycling","durationMinutes":45,"distanceKm":0}'
```

- Send distance in kilometres and duration in minutes. MoveNotes stores the imported distance to one decimal place in kilometres. Journal and Circle show the usual whole-unit distance. Edit activity exposes the stored precision. Zero is valid. Omit an unknown measurement.
- Supply the activity's local calendar date as `YYYY-MM-DD`. When a start time is available, send a timestamp with seconds and its offset. The timestamp's local date must match `date`. For date-only activities omit `startedAt`.
- Omit `type` to use the Voomio's `ride` default. `cycling`, `bike`, `indoor_cycling` and `virtual_ride` map to `ride`. Other supported types use MoveNotes' existing IDs. An unknown well-formed type maps to `other`.
- The optional `routePolyline` is an encoded Google polyline with precision 5. Send at most 5,000 characters. MoveNotes limits stored routes to 250 points. The API accepts a single JSON activity of up to 16 KiB.
- Leave perceived effort, notes, photos and reflections to the user's existing Journal flow. MoveNotes saves the import privately with **Add details** available. Resending an ID never overwrites it.

| HTTP | Meaning |
| --- | --- |
| 201 | Created. The body contains `status: "created"` and `activityId`. |
| 200 | The same external ID was already imported for this account and app. The body contains `status: "duplicate"` and the existing `activityId`. |
| 400, 413, 415 | Correct the invalid payload, size or content type before retrying. |
| 401 | Issue a fresh key if the current one is invalid, revoked or expired. |
| 410 | The user deleted this import. The body contains `status: "deleted"`. Stop retrying this ID. |
| 503 | Temporary failure. Retry with backoff and the same external ID. |

The pilot uses owner-issued keys while the consuming app and its sign-in flow are being built. Registered applications and their defaults are maintained server-side. The contract does not expose a Journal read API. Polar and Strava keep their existing linking and sync flows.

For local verification, run the migration on a disposable local Supabase stack and serve the external-activity-import function. Run `supabase/tests/external_activity_import.sql` as a local database administrator. Use a disposable account to create the key. The machine-readable HTTP contract is in [external-activity-import.openapi.yaml](external-activity-import.openapi.yaml).
