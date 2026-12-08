# MoveNotes feed reliability and performance follow-up

Start with slice 1. Complete the slices in the order below and record the commit, checks and remaining limitations beside each checkbox. The previous feed handover documents the already completed slices 0–4 and the fixture setup. This is a new sequence. [Previous handover](Feed-loading-review-and-handover.md)

Reviewed on `main` at `88fe140`. The review baseline was 339 passing tests across 51 files. The findings come from tracing the implementation. Production timings and the cause of the earlier missing-history incident remain unverified. Follow the [repository working agreement](../AGENTS.md). Use the shared UI for both PWA and Capacitor. Slice 2 involves a Supabase migration and needs backend authorization when implementing it.

## Delivery order

- [x] **1. Journal correctness.** Fix import-status failures and older-page retry together.
- [x] **2. Community challenge reads.** Measure the current database path, make listing read-only, then measure again.
- [x] **3. Circle first paint.** With slice 2 in place, measure first-card timing before changing the UI. Then bound the wait for optional content and repeat the same measurement.
- [x] **4. Import polling.** Reduce idle work while preserving missed-event recovery.
- [x] **5. Photos recovery and cleanup.** Retry failed thumbnail signing and remove the unused viewer on the Photos page.

### 1. Keep imported activities visible and retry the failed Journal operation

**Change.** In `fetchFeedPage`, a rejected status request or a Supabase result containing an error becomes an empty status map. The loader then drops imported rows but reports success and advances pagination using the original keys. Propagate a status-query failure through the existing page error path. Distinguish that from a successful lookup with a genuinely missing status, which must keep the import locked. Location tags and MoveMiles can still be omitted on failure. In Home, route Retry to `loadMore()` for an append failure and to rebuild for a changed page boundary. Photos already distinguishes these cases. [Page loader](../src/services/activities.service.ts) · [Paging state](../src/hooks/useHomeFeed.tsx) · [Journal](../src/pages/Home.tsx) · [Photos](../src/pages/PhotosPage.tsx)

**Verify.** Use a mixed manual, Polar and Strava fixture. Fail only the status lookup after a successful core read. Cold entry should show Retry. A refresh with two pages loaded should preserve both pages and the reading position. Restore the lookup and retry. Separately fail a page-two append once, release the failure and tap Retry without scrolling. The requested older rows should appear exactly once. Keep the existing changed-boundary rebuild test.

### 2. Make reading Community challenges side-effect-free

**Measure first.** On isolated local Supabase, seed an active and a closed MoveMiles challenge with eligible shared activities. Call the authorized `social_challenges` list action twice without changing source data. Record list duration, returned totals and contribution writes attributable to each call. A transaction-local audit trigger or equivalent write counter catches updates that write back identical values. Record worker activity separately.

**Change.** Listing calls `social_challenge_values` for every challenge. For MoveMiles, that calls `reconcile_journey`, takes a common advisory lock, clears participation-day rows and rebuilds contributions. Move that work out of the list path. Read the stored contributions using the existing current-access and activity-revision checks. Trace the existing dirty queue, worker and mutation paths before adding anything. Cover edits, equipment changes, unsharing, membership changes and activities becoming eligible with time. The scheduled worker already enqueues active challenges every minute. Keep the existing calculation, precision, daily allowance and close-date rules. Implement the SQL change in a new migration. [Challenge list and values](../supabase/migrations/20261207010000_movemiles_collective_challenges.sql) · [Queue, worker and reconciliation](../supabase/migrations/20261105000000_virtual_distance.sql)

**Verify before slice 3.** Repeat the same two list reads. Expect identical totals and zero contribution or participation-day writes from either read. Change a source activity, run the worker, and verify the new total and a stable second worker run. Check membership removal and unsharing before the worker runs so revoked data cannot continue contributing to the viewer’s result. Exercise the closed challenge too. Record the before/after database measurements and how long a newly eligible contribution can take to appear.

### 3. Show authorized Circle activities while optional sections load

**Change.** On a fresh visit, the first snapshot waits for MoveMiles and the slowest challenge list. The page also waits for the map-consent prompt and profile reminder. Once membership and the feed response authorize the current viewer and audience, apply the Journal’s bounded wait for optional sections (currently 150 ms). Reserve space or stage late headers so the first card stays put. Keep the server’s shared-map decision authoritative. Preserve immediate removal on access changes and reject late results from an old audience. [Social feed hook](../src/hooks/useSocialFeed.ts) · [Circle page](../src/pages/SocialPage.tsx) · [Journal opening behavior](../src/pages/Home.tsx)

**Verify.** Before and after this UI change, use the same mobile viewport, rows and artificial delays. Delay one Community’s challenge list by five seconds, then independently delay the profile reminder and consent lookup. Record time to first real card and its maximum vertical displacement. The card should appear within the bounded wait plus rendering time after authorization, with no unsolicited jump when headers arrive. Switch audiences mid-request, revoke a share, and refresh while editing a page-two comment draft. Keep authorized-page revalidation in place. Browser fixtures mock Supabase, so report these timings separately from slice 2’s SQL measurements.

### 4. Bound the import watcher’s workload on long visits

**Change.** The five-minute cutoff is captured at mount. Every subsequent poll can reread ready activities and their route polylines from that original cutoff. Hidden tabs still schedule polls. Advance the recent-ready cutoff on each read and track previously unresolved IDs until their outcome is known. Reconcile those IDs and refresh the Journal once on return or reconnect, including when a completion has already aged out of the recent window. Retain realtime discovery, fast checks during visible active imports, and the existing edit lock. Check the Calendar caller too. [Import watcher](../src/hooks/useActivityImports.ts) · [Calendar](../src/pages/CalendarPage.tsx)

**Verify.** With a controlled clock, keep Journal mounted for an hour. Inspect the idle query window and number of hidden-tab polls. Let a pending import finish while offline or hidden, miss its realtime event, then return after more than five minutes. Its placeholder should resolve once and the ready activity should appear once. Check both Polar and Strava, map readiness and existing retry behavior.

### 5. Recover missing Photos thumbnails and use one viewer

**Change.** Photos adds every requested path to its signed set, including paths omitted from the signing response. Record only usable URLs and retry missing visible thumbnails on reconnect without repeatedly requesting successful ones. Tapping a tile already opens the Memory reader. Remove the unused Photos-page lightbox, its effects and its tap suppression after checking their callers. Keep the shared lightbox used by Journal and Circle. [Photos page](../src/pages/PhotosPage.tsx) · [Storage signing](../src/services/storage.service.ts)

**Verify.** Return a URL for one thumbnail and omit another from the same batch. After reconnect, the missing tile should recover on the same visit and the successful tile should remain visible. Tap the second photo of a multi-photo activity, verify the reader opens that photo, return to the grid, and load older photos.

## Local checks

Run `npm test` and `npm run build` for shared UI changes. For slice 2, add the SQL regression alongside the existing challenge checks and run `npm run supabase:verify-local` with Docker available.

For browser regressions, start the fictional fixture server from the repository root in one terminal.

```sh
VITE_SUPABASE_URL=https://fixture.supabase.co VITE_SUPABASE_ANON_KEY=fixture VITE_MAPBOX_ACCESS_TOKEN=pk.fixture npx vite --host 127.0.0.1 --port 5182
```

In another terminal, run the check for the slice being implemented. Extend these fixtures with the failure cases above. Set `CHROME_BIN` to a local Chromium executable if the harness default is unavailable.

```sh
# Slice 1
FEED_REGRESSION=1 node scripts/feed-loading-browser-check.cjs
# Slice 3
FEED_SOCIAL=1 FEED_FULL=1 node scripts/feed-loading-browser-check.cjs
FEED_SOCIAL=1 FEED_DESKTOP=1 node scripts/feed-loading-browser-check.cjs
# Slice 4
node scripts/import-browser-check.cjs
```


## Implementation record

Slice 1 propagates the import-status error through the existing page failure handling and retries the failed append directly. The browser fixture covers cold status failure, two-page refresh recovery and retry without scrolling.

Slice 2 reads stored progress and leaves reconciliation to the existing one-minute worker. Updates can take until the next successful worker run, with longer delays possible if the queue backs up. Local rollback-only SQL checks covered worker retries, unsharing and the closed route. The benchmark listed one active and one closed challenge with two contributions each. Both reads returned 525 virtual km per challenge. Before the migration the reads took 4.09 and 1.97 ms and each wrote eight rows. Afterward they took 1.67 and 1.07 ms with zero writes. These are local fixture observations.

Slice 3 publishes the activity page after authorization. Circle allows 150 ms for optional content, then makes late headers and prompts available through **Show Circle updates**. The browser fixture delays each lookup independently by five seconds. First-card times before and after were 5,148 → 301 ms for challenges, 5,090 → 239 ms for the profile reminder, and 5,082 → 231 ms for map consent. The card moved 0 CSS pixels before deliberate reveal. The browser regression also preserved the page-two comment draft and reading position, removed a revoked share, and rejected stale audience responses. The root suite passed 340 tests and the production build passed. These are local Chromium fixture results.

Slice 4 uses a rolling five-minute window during regular polling and pauses polling while hidden or offline. On return or reconnect, the watcher catches up from its last successful read when the gap exceeds five minutes. It also checks unresolved IDs that are missing from the current window, including rows waiting for a map. Calendar continues to use the same watcher with map waiting disabled.

The import browser fixture passed 37 assertions. It advances the clock by an hour while hidden, suppresses the realtime completion, verifies zero hidden polls, recovers the aged-out Strava activity by ID, and checks that the next read uses the rolling cutoff with one completion notification. The existing fixture cases cover Polar map readiness, Strava without GPS, and retry after a failed or stalled import.

Slice 5 stores successfully signed thumbnails by storage path. On reconnect, Photos retries unsigned paths in the visible grid. The Photos tile opens the Memory reader directly through its existing photo selection. The separate Photos-page lightbox and its paging effects were removed.

The Memories browser suite passed 80 assertions. The fixture omitted one thumbnail from a successful batch, restored it on reconnect without signing the successful thumbnail again, opened the second photo in the Memory reader, returned to the grid, and verified an older photo loaded through pagination.

All five implementation slices are complete. Production rollout includes the [read-only challenge progress migration](../supabase/migrations/20261208000000_read_only_challenge_progress.sql) and the shared frontend changes. The SQL checks ran in local rollback-only transactions and the timing fixtures used simulated responses. Production timing and device testing remain unverified.
