# Activity Weather V1

Weather is an optional outdoor estimate for free and Plus accounts. The shared PWA supplies the Journal, detail sheet and settings on web and Android. The implementation is independent of billing, Social and Stories AI.

Manual logging and editing show only the activity date. Weather requires a recorded timestamp from an import or GPS recording, or one already present on a historical activity. A preset route alone does not provide a timestamp.

## Local verification and screenshots

The Chromium demonstration used the actual MoveNotes Journal and settings with synthetic Supabase responses and the deterministic weather provider. It checked the before-sunrise icon, missing measurements, opt-in, visibility and historical confirmation, pause and resume at mobile and desktop widths. The synthetic user and activities have no connection to real accounts. Generated screenshots are in `/tmp/movenotes-activity-weather`:

- `weather-journal.png` and `weather-detail.png`
- `weather-settings-opt-in.png` and `weather-settings-enabled.png`
- `weather-historical-preview.png` and `weather-historical-running.png`

The database fixtures use local PostgreSQL in a rollback transaction. The worker tests exercise the production adapter with synthetic HTTP responses. The OpenWeather contract and pricing were verified from its documentation. No live OpenWeather response, billing transaction or hosted migration was used for verification.

| Fixture | Verification |
| --- | --- |
| A · GPS import | Real SQL trigger queues the Polar/Strava start; browser displays inline 6°C on the Polar card. |
| B · Two-year history | SQL asserts the historical provider hour and stores a historical observation. The browser detail uses the same December 2024 fixture. |
| C · Manual with no location | SQL queues nothing. Journal fixture renders no weather. |
| D · Before sunrise | SQL evaluates daylight at the exact start and browser shows the moon icon. Provider tests cover sunrise across DST and the date line. |
| E · Provider timeout | The worker converts a fetch timeout into a retry. SQL leaves the saved activity and its private note intact. |
| F · Note edit | SQL updates the note without reserving another request. |
| G · Start-time edit | SQL clears the previous snapshot and claims the new observation hour. |
| H · Repeated sync | Repeated writes of the same inputs are free. Two activities in the same grid/hour use one request and one cache hit. |
| I · Opted out | SQL refuses to enqueue a non-consenting account. Turning weather off removes its saved and pending weather. |
| J · Backfill of 2,000 | SQL previews all 2,000, queues 100 on the first pass, honors pause and resume, and stops at four total daily reservations, including earlier requests and a timeout. |

Additional SQL assertions cover private account access, activity deletion, explicit manual coordinates, the actual first native fix, and skipping date-only activities.

## Provider and request accounting

OpenWeather One Call 4.0 uses `GET https://api.openweathermap.org/data/4.0/onecall/timeline/1h` for timestamped history since 1979. The request takes the UTC hour at or before the recorded start. Only a record for that hour is accepted. The adapter sends coordinates rounded to two decimal places, requests canonical metric units and does not follow pagination. Every request reservation counts toward the daily UTC budget, including failed requests and timeouts. Cache hits spend zero requests. The worker claims up to eight jobs per run, each provider request has a five-second timeout and each job has at most three attempts. A database lease prevents simultaneous calls for the same weather grid and hour.

Self-service One Call allows 1,000 calls per day before per-call charges. At review the pricing page listed US$0.0015 per additional call. It permits commercial use under ODbL with attribution. Confirm the subscription’s storage and licensing terms for persisted snapshots and caching before enabling live use. The sheet includes provider attribution. [API and pagination](https://openweathermap.org/api/one-call-4) · [Pricing](https://openweathermap.org/price) · [Licensing and attribution](https://openweathermap.org/faq)

Synthetic request and abbreviated response:

```http
GET /data/4.0/onecall/timeline/1h?lat=50.85&lon=4.35&start=1734411600&cnt=1&units=metric&appid=REDACTED
```

```json
{
  "timezone": "Europe/Brussels",
  "data": [{
    "dt": 1734411600,
    "temp": 6,
    "feels_like": 4,
    "wind_speed": 3,
    "wind_gust": 5,
    "rain": { "1h": 0 },
    "humidity": 75,
    "clouds": 36,
    "weather": [{ "id": 802, "icon": "02n" }]
  }]
}
```

Stored snapshots contain normalized values and timestamps. Raw responses and pagination URLs are discarded. Hourly rain and snow use millimetres over the stated 60-minute interval when available. Missing values remain null. OpenWeather’s hourly timeline does not document sunrise and sunset. MoveNotes estimates these locally from the rounded coordinates and the provider’s IANA timezone, using the activity’s local calendar day. Where a solar crossing is unavailable, the detail sheet omits it.

## Migration and configuration

The proposal is `supabase/migrations/20261217020000_activity_weather.sql`. It adds optional recorded-start coordinates to activities, private preferences, a job/snapshot table, a shared short-lived normalized estimate cache, and a request counter. Activity and Auth deletion cascade to associated jobs. Cache payloads contain approximate observation time and weather, and have a seven-day expiry with no account identifiers. The Journal reads only owner-authorized snapshots through `read_activity_weather`. Future private Stories consumers can use `readActivityWeather` from the existing activity data layer.

For a disposable local Supabase test, apply the migration with `npx supabase migration up --local`. Create an ignored, owner-readable environment file outside the repository and serve the local function:

```dotenv
ACTIVITY_WEATHER_PROVIDER=fixture
ACTIVITY_WEATHER_DAILY_BUDGET=20
ACTIVITY_WEATHER_SECRET=<random local worker secret>
```

```sh
npx supabase functions serve activity-weather --env-file /path/to/local-weather.env
```

Invoke the function with an authenticated `POST` to the local `/functions/v1/activity-weather` endpoint using `Authorization: Bearer <same worker secret>`. To exercise scheduling, set local Vault entries named `activity_weather_url` and `activity_weather_secret`. Use the function URL reachable by the local database container and the same worker secret. The minute job stays inert without both Vault values.

A future live rollout requires approval. Apply the schema before releasing Android/web or deploying the Strava import and webhook functions that write the new coordinate fields. Set Edge Function secrets `ACTIVITY_WEATHER_PROVIDER=openweather`, `OPENWEATHER_API_KEY`, `ACTIVITY_WEATHER_DAILY_BUDGET` and `ACTIVITY_WEATHER_SECRET` on the intended project. Use a dedicated API key with a provider-side hard limit at or below the approved allowance as well as a server budget. The worker starts with a zero budget if no budget is configured. Configure Vault only after the Edge Function is ready. Fake estimates belong exclusively in disposable local data.

## Rollback

This branch can be left unmerged because verification makes no remote changes. If you have enabled the worker in a disposable local project, remove its Vault endpoint or set its budget to zero first. Revert the corresponding web/Android and Strava code before undoing the additive schema. A schema rollback should unschedule `activity-weather`, drop the `activity_weather_changed` trigger, drop the five `public` weather RPCs with their migration signatures, then drop the dedicated `activity_weather_private` schema and the three `weather_start_*` columns. That schema rollback removes the derived snapshots, recorded weather lookup coordinates, history queue and preferences. Run it as a new migration if the original migration has been applied to a shared database.

## Reproducing automated checks

Run `npm test`, `npm run build` and `npm --prefix mobile run web:build`. In a database with the migration applied, run `supabase/tests/activity_weather.sql` as a local database administrator. For rollback-only migration verification, run the migration and assertions in a single transaction on the pre-migration schema. Serve the development fixture with Vite and run `ACTIVITY_WEATHER_ONLY=1 FORM_QA_OUTPUT=/tmp/movenotes-activity-weather node scripts/form-browser-check.cjs`. Set `FORM_QA_URL` if Vite uses a port other than 5182.

## Code map

- Journal and private weather detail: `src/pages/Home.tsx`, `src/hooks/useJournalWeather.ts`, `src/components/RecentActivityCard.tsx`, `src/components/ActivityMeasurements.tsx`, `src/components/ActivityWeather.tsx`, `src/assets/openweather-logo.svg`.
- Consent and historical controls: `src/pages/ActivityPreferencesPage.tsx`, `src/components/ActivityWeatherSettings.tsx`, `src/pages/Privacy.tsx`.
- Recorded starts: `mobile/src/MovementRecorder.tsx`, `mobile/src/recording-save.ts` and `supabase/functions/_shared/stravaImport.ts`.
- Storage and service: `src/database.types.ts`, `src/services/activityWeather.service.ts`, the Activity Weather migration, `supabase/config.toml`, the `activity-weather` Edge Function and `_shared/activityWeather*.ts`.
- Verification: the weather SQL and weather provider/worker tests, plus `scripts/form-browser-check.cjs` and its fixture.
