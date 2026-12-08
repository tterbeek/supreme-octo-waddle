# MoveNotes feed loading review and implementation handover

Reviewed main at b16f4af. Scope is the shared PWA and Capacitor UI, starting with Journal, then Circle and Communities. This is a static code review. Durations, query plans, layout shift and the improvement on a phone still need measurement. Request counts below describe code paths.

## What makes the Journal feel fragmented

| Priority | Evidence in this checkout | User-visible consequence |
| --- | --- | --- |
| 1 | `src/pages/Home.tsx:298` merges two independent streams. When no activity day is loaded yet it explicitly admits the latest Companion post. At line 391 the first rendered month mounts `TinyTweakStrip`. That component reads the active tweak, then possibly an activity count or ended tweak and reflection; line 254 returns null until it has something to show. | A single opening can paint a thought, then a group of activities, then a strip above them. This is possible even with fast image loading. If the first month changes, the strip can remount. |
| 1 | `src/services/activities.service.ts:32` waits for the page RPC, then import/route metadata, then location tags, then MoveMiles. After the page returns IDs the latter three can be read independently. `src/services/moveMiles.service.ts` already batches IDs. | A page containing activities can spend four consecutive network round trips before showing a title. MoveMiles adds one dependency here. Its SQL execution time has not been measured. |
| 1 | `src/hooks/useHomeFeed.tsx:25` replaces the entire list with page one on refresh, ignores the returned error and marks it loaded. Append uses offset and concatenation with no identity check. Refresh and append can overlap. `Home.tsx:194` decides first-log eligibility from this list and pending imports. | A failed read can look like an empty Journal. A background refresh can drop older pages while reading. An insertion between offset requests can repeat a row. |
| 2 | `src/hooks/useWeeklyCompanion.ts:13` loads access → preferences → posts → ensure weekly thought → posts again, including on foreground. `src/services/companion.service.ts` requests up to 1,000 posts including sources, then Home filters to loaded dates. | Saved content and generation have different latency. Generating a thought is unnecessary work to wait for when opening an existing Journal. |
| 2 | `src/services/journalRefresh.service.ts`, `Home.tsx:167` and `src/hooks/useActivityImports.ts:40` can request refresh from a single sync. On first import observation a recently ready row can count as a completion. Each map-ready callback also requests a refresh. | Competing reads can replace each other's results and trigger another pass over images and groups. |
| 2 | `src/hooks/useNoteImages.ts` waits for both thumbnail and full-size signing batches. `RecentActivityCard.tsx:392` mounts the preview only once it has a URL. `ActivityPhotoPreview.tsx` changes dimensions at decode. `ActivityRouteMap.tsx` adds a known route's frame only after intersection. | Content below media moves as the URLs and pixels arrive. Storage already caches signed paths. A missing layout reservation and waiting on full-size URLs are separate from transfer speed. |
| Secondary startup cost | `src/App.tsx:65` holds the routes behind a 2.5-second splash on the first opening of the day. Auth starts during the splash. Home still resolves the user again after mounting (normally via the local session). | Measure first daily launch separately from a same-day return to Journal. Removing feed waterfalls alone cannot remove the daily splash delay. |

## Where Circle needs the same treatment

* `src/pages/SocialPage.tsx:34` already has cursor-based paging and keeps same-audience cards mounted during refresh. However each visible 30-second tick or global update refetches home, identity and **every loaded feed page** in sequence. Each page also waits on MoveMiles. Refresh and “Older activities” can race. With three full pages this path can issue three feed RPCs plus three metric RPCs before committing.
* `SocialPage.tsx:43` starts the All challenge previews after home resolves and fans out one list call per Community. The effect depends on the home object, so a fresh copy restarts it. `SocialPage.tsx:102` can show “No challenges yet” before the challenge request resolves. Profile reminder and map consent also sit above the cards.
* `src/components/social/SocialActivityCard.tsx:58` already uses near-viewport detection. Entering view starts profile and **all** photo thumbnail requests and a conversation read for each card. Leaving view clears photos. Conversations refresh every 30 seconds and on social writes; media and comment avatars refresh at 45 seconds. The preview shows “Photo unavailable” even during its first request. Repeating this work can make scrolling back feel like opening the feed again.

## Implementation order

Use one slice at a time. Finish its checks and record the results before continuing. Start on main per AGENTS.md. All initial slices use existing APIs. Reuse paging and layout behavior between feeds, while keeping their data loaders and authorization separate.

### 0. Capture a repeatable baseline

Extend the fictional browser fixture in `scripts/form-qa/` with the actual Home and SocialPage entry points. Follow the Chromium harness pattern in `scripts/pull-refresh-browser-check.cjs`. Seed 41 mixed Journal rows across two months, a stored thought, an active tweak, a recent import, a portrait photo and a route. Include a second user with no entries or Companion access. Social needs two audiences, a challenge, enough shares for two pages and comments.

Measure from route entry to first **real** card, including a separate mark for auth ready. Record request counts by endpoint and the first visible activity ID and its top pixel position. Sample after each mocked response and after image decode. Run cold entry, return from another tab, pull refresh, reading page two for a minute, and switching audience. Use the same mobile viewport, delays and fixture on both revisions. Delay the core read, saved thought, tweak and media independently, then reverse their arrival order. Record median of five runs and worst displacement. Mocked delays isolate ordering; separately record a local Supabase trace for real query timings. Never record private note text, coordinates, signed URLs or credentials.

### 1. Speed up and harden Journal page reads

1. In `fetchFeedPage`, start status, location tag and MoveMiles reads together once the core page supplies IDs. Join by ID in original page order. Preserve existing search-by-place and metric eligibility. For failed or missing status on imported rows, keep edit locked. An unavailable optional metric can be omitted. Distinguish a core page failure from a successfully empty page. Preserve the service contract used by Photos or update both callers.
2. In `useHomeFeed`, represent initial loading, loaded, refreshing, appending and initial failure explicitly. Scope results to the authenticated user and a request generation. Ignore responses after identity changes or unmount. Share one in-flight first-page request per scope. If a successful mutation lands during it, run one trailing refresh. Serialize append against refresh, dedupe by entry kind and ID and release busy flags in finally. Only the server page length/consumed row count controls continuation; optional filtering must not advance or shorten it.
3. Preserve a reader's loaded tail on background refresh. Reconcile by stable keys at an overlapping boundary, remove confirmed deletes immediately and invalidate affected ranges on edits that change order. If pages no longer overlap, retain the reading anchor and rebuild the loaded range on explicit refresh. Offset paging cannot guarantee continuity across concurrent writes. Cover inserts/deletes at page boundaries; if continuity fails, promote the cursor follow-up below.
4. Send pull, provider-complete, realtime and map-ready events through that same coordinator. Keep both providers' existing cooldowns. Treat the first import snapshot as baseline, reconciling recent IDs missing from an already-loaded page once. Keep the immediate, locked importing placeholder and existing map-ready/retry behavior.

**Done when** dependent network depth for a populated Journal page is two stages; failed initial reads show retry; a failed refresh keeps visible content; pulling during append or completing two imports produces no duplicate keys or page-two jump. Check `PhotosPage.tsx`, which also uses this hook.

### 2. Compose a stable opening frame

1. Pass the session user already held by App into the Journal route. Keep server authorization on every read. Lift Tiny Tweak loading above the month loop and pass the result and mutation callbacks to the strip. Start it alongside the activity page and **existing** eligible Companion posts. Preserve tweak auto-end, reflection/renew transitions and tooltip dismissal. Its current loader can write state on the server; assign it one owner and guard concurrent transitions.
2. Build the first visible model in one place. Keep existing month/day ordering, search, typed row keys, Companion dates and import precedence. Use one quiet list skeleton while the core page loads. Commit saved extras with the core results if ready. As a starting budget, wait at most 150 ms **after** the core page resolves for outstanding saved extras. Never include new thought generation, signed URLs, image decoding or map loads in this wait.
3. If an optional section misses the deadline, retain the current frame. Stage late inserts above the reader until the next deliberate reveal (a small out-of-flow “New entries” action or pull to refresh). Apply changes below the viewport normally. For immediate import placeholders, preserve the first visible card and pixel offset when the reader is down the list. Clear removed/private content immediately. Suppress the first-log CTA until empty Journal state is confirmed, including relevant companion/import results; distinguish filtered search emptiness.
4. Split saved Companion reading from background generation. Preserve eligibility and preferences before displaying saved thoughts. Fetch history by loaded date range plus the newest thought when needed, including a Companion-only Journal. Coalesce foreground checks. The Edge Function returns `ready` both for cached and newly written posts; compare the eligible week/output with local data or re-read the affected week. Preserve preference invalidation, redaction, deletion and manual generation. Keep the existing thought visible while checking.

**Done when** with Companion first, base first or tweak first, the first real activity stays within 2 CSS pixels of its initial position during idle loading. A 5-second delay or failure in an optional source cannot hold a healthy Journal page for 5 seconds. Existing posts, review prompts and later new thoughts remain reachable. Test month rollover, search, account switch during load, rapid Android foreground events and top-of-feed import discovery.

### 3. Stabilize card media

Use one preview frame with reserved dimensions from the moment a row says it has a photo or known preview map. Fit portrait and landscape inside the frame without changing its outer height on decode. Use loaded dimensions when already known. Include pending, loaded and failed states in the same footprint. Start by adapting `ActivityPhotoPreview` and its two card callers. Sign the first visible thumbnails first, retain the legacy full-path fallback for missing thumbnails, and request other full-size images when the gallery opens. Reuse `storage.service.ts` and existing gallery signing. Keep static map loading lazy and fullscreen interaction intact.

**Done when** delaying or failing image signing, image decode or a known map moves the following card by at most 2 CSS pixels. Gallery counts, swipe, photo locations, portrait rendering, attribution and retry still work. Compare first-page requests and avoid full-size downloads for list previews when thumbnails exist.

### 4. Apply the proven behavior to Social

1. Reuse the initial/refresh/error presentation, request generation and scroll-anchor logic from Journal. Use Social's own scope (viewer, audience) and existing cursor. Clear the previous audience synchronously on switch. Keep authorized same-audience cards mounted across successful refresh, preserving drafts and open comments.
2. Separate checking access to loaded shares from fetching all their details. Keep current authorization and revocation cadence. Refresh page one and affected visible data, and revalidate older loaded rows before redisplay. If the existing endpoints cannot confirm an older page's continued access cheaply, keep its existing authorized reread until a safe batched alternative exists. On blocking, removal, sign-out or access denial purge affected previews, media URLs and deep-link detail immediately. Never reuse private Journal projections or long-lived Journal signing policies here.
3. Fetch challenges once per authorized community per refresh cycle. Invalidate for membership/permissions and challenge changes. Use stable IDs and an explicit pending state for challenge headers. Include challenges, consent and reminder in initial layout decisions. Keep closed challenges in dated history using `buildCommunityFeed`.
4. Only request the profile and first visible photo thumbnail for feed preview. Resolve other images on gallery navigation. Schedule visible discussions/media together and coalesce targeted comment/reaction mutations. Preserve expiry/reauthorization of social media and blockers, the single activity thread, reaction state and “view more” pages. Preserve intentional errors separately from loading placeholders.

**Done when** switching All → Community A → B with reversed responses never displays A's data under B. One minute on page two leaves the same activity, comment draft and reading position intact. Removing a share or blocking a user during that minute hides inaccessible rows/media/thread. Challenge indicators and social previews pass the same displacement check as Journal.

## Finish and escalation criteria

Run the root tests and build, the mobile web build (`npm run web:build --prefix mobile`), and the fixture checks for imports, pull-to-refresh, social access/media, and challenge refresh. The mobile recorder's `mobile/recording-adapter.mjs` patches literal Home source fragments; keep its anchors compatible or update them in the same slice. Compare mobile and desktop runs, including reduced motion, enlarged text, keyboard focus and offline/reconnect. Record before/after timings, counts, worst displacement and untested device paths in this handover.

Only if the traces still point to the database, inspect the Journal RPC in `00000000000000_production_baseline.sql:925` with local EXPLAIN (ANALYZE, BUFFERS) for small and long histories. It unions activities and journal rows, aggregates equipment and looks up photos before the final SQL limit in the query text. The execution plan determines the actual cost. Profile the additive MoveMiles RPC separately. A follow-up RPC can page lightweight IDs by (day, within_day_ts, id) first, then hydrate only that page. Add a tie-breaker for row kind if necessary and match cursor comparison to ORDER BY. Keep older client contracts and owner/audience authorization. Seek specific approval for a migration before implementation. Treat daily splash timing as a separate product decision if it dominates cold entry.

First implementation ticket: complete slices 0 and 1, record the numbers, then proceed to Journal composition. A model can resume at any slice using its “Done when” conditions and the recorded fixture results.

## Slices 0 and 1 implementation record

`scripts/feed-loading-browser-check.cjs` drives Home and SocialPage with fictional Supabase responses in the existing form QA harness. It records auth completion, first activity paint, displacement and endpoint counts at 390 × 844. Run Vite on port 5182 with `VITE_SUPABASE_URL=https://fixture.supabase.co VITE_SUPABASE_ANON_KEY=fixture VITE_MAPBOX_ACCESS_TOKEN=pk.fixture`. Run `FEED_FULL=1 FEED_REGRESSION=1 node scripts/feed-loading-browser-check.cjs`. Set `CHROME_BIN` if Chromium lives outside the default harness path.

| Fixture opening order | Median first activity, baseline → slice 1 | Median auth, baseline → slice 1 | Worst first-card movement, baseline → slice 1 |
| --- | --- | --- | --- |
| Saved Companion first | 596 → 402 ms | 9 → 10 ms | 0 → 77 CSS px |
| Activity page first | 369 → 175 ms | 9 → 7 ms | 629 → 629 CSS px |

Five opens per order at each revision. Fixture latency for the three activity enrichment reads was 90 ms each. Each Journal opening went from three first-page calls to one in this fixture. The measurement starts at fixture route entry and excludes the production daily splash. Media signing uses the existing in-memory cache across repeat opens. Earlier activity paint exposes a late layout shift that used to happen before the card appeared in the Companion-first run. Slice 2 owns that timing and layout work. The baseline uses the actual Tiny Tweak mount behavior, so its request still starts after the first month mounts.

Circle kept page two present across a 61-second reading window and switched to the Community audience correctly. In the scripted window its request counts were unchanged, including six feed calls and six MoveMiles calls. Slice 4 owns the Social refresh policy.

A query trace inside a rolled-back fixture transaction on local Supabase seeded 1,000 walks under a fictional account and used the authenticated role with that account's JWT subject. `EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM public.get_journal_feed_page_v2(20,0)` took 29.9 ms and offset 20 took 30.0 ms. The combined first-page ID lookup and MoveMiles RPC took 30.4 ms with no eligible Direction or Challenge. These are single local observations. They cover neither the full PostgREST response cost nor the eligible MoveMiles calculation. The SQL plan visited 1,000 activity rows for the page, so revisit it if real long histories keep showing database time as a bottleneck.

Slice 1 serializes append and refresh in each account's Journal session. Background refresh reconciles against the last overlapping raw row key. Explicit refresh and order-changing edits rebuild the loaded range. Append rereads one boundary row to detect a changed offset, with a retry that rebuilds the range. Offset paging still cannot prove continuity if concurrent writes happen between every request or multiple changes leave the same boundary. A cursor RPC remains the follow-up for that case. Photos continues using the same paged loader and can retry a failed read.

The root suite passed all 338 tests, and both PWA and Capacitor web builds passed. The existing import and pull gesture browser checks passed 31 and 37 assertions respectively. Browser timings use headless Chromium and fictional results. Physical-device timing and the remaining cross-surface polish checks belong to the subsequent slices.

The slice 1 browser regression passed initial failure and retry, failed refresh with page two retained, a two-provider refresh burst while reading an older card with at most 2 px of anchor movement, append overlapping the same action used by pull-to-refresh, paging all 41 mixed rows with unique keys, and switching to the empty account. The append race uses the accessible Refresh Journal button to invoke the same callback deterministically.

## Slice 2 implementation record

Journal composes its first visible frame from the activity page and saved extras, with a 150 ms deadline after the page arrives. Tiny Tweak starts loading alongside the feed and stays mounted independently of month headings. Saved thoughts are fetched separately from generation. Journal initially asks for the newest thought, then reads the loaded date range. The generation path checks the relevant week and reads that week after a successful response. Foreground checks are coalesced, and preference changes invalidate old responses.

Late content above the reader is available through **Show Journal updates** and pull-to-refresh. Older thoughts below the viewport join the chronology directly. Import templates still appear as soon as they are detected, with scroll position preserved for readers farther down. The first-log prompt waits for an empty Journal, no pending imports and a completed saved-thought lookup.

Run `FEED_COMPOSITION=1 node scripts/feed-loading-browser-check.cjs` against the same fixture server. In one mobile Chromium pass the first activity appeared in 488 ms with Companion first, 359 ms with the activity page first, and 360 ms with Tiny Tweak first. With saved extras delayed by 5.2 seconds it appeared in 361 ms. With only generation delayed by 5.2 seconds it appeared in 212 ms. The first card moved 0 CSS pixels before deliberate reveal in all five cases. The fixture also confirmed that changing Companion preferences removes the thought, and switching to the empty account removes the first user's entries.

The unit suite passed 338 tests and both web builds passed. A broad form QA run stopped at the preset-save assertion before reaching Tiny Tweak. The focused run (`FEED_TWEAK_ONLY=1 node scripts/feed-loading-browser-check.cjs`) passed saving the reflection and showing the renewal prompt. These checks use fictional data and do not measure device performance. Photos and maps can still resize individual cards until slice 3.

## Slice 3 implementation record

Journal and Circle use the same fixed photo frame, with both orientations fitted inside it. Pending, decoded and failed previews take the same space. Known Journal routes and shared routes also reserve space before loading. Journal signs the first batch of thumbnails before the rest of the loaded window. The feed requests the original only when the thumbnail is unavailable, including photos with no saved thumbnail. The gallery continues to request the full image and its neighbors on demand. Older Polar activities whose route was never checked can still acquire a map frame when Polar returns one, since the feed has no route to reserve space for initially.

Run `FEED_MEDIA=1 node scripts/feed-loading-browser-check.cjs` against the same fixture server. The first map and photo frames and the following card moved 0 CSS pixels in all three mobile Chromium cases. The fixture covered delayed signing and decoding, a dropped photo and map request, and the original-image fallback. With a valid thumbnail it signed just the first thumbnail before opening the gallery. The two-photo gallery still requested full-size media and showed the correct place for each photo when navigating. Journal and Social map fixtures passed 34 and 16 assertions respectively, including fullscreen map behavior and recovery. The root suite passed 338 tests and both PWA and Capacitor web builds passed.

### Splash screen assessment

Keep the Journal skeleton for the initial page and show stable media frames once the cards are readable. In the slow-media fixture the first activity was visible at 404 ms and the first map and photo settled at 1,650 ms. Waiting for those two images behind a splash would have hidden readable content for another 1.25 seconds in that run. The missing-thumbnail fallback made the gap 2.29 seconds in its fixture. These are controlled local browser observations, not device benchmarks.

Waiting for the whole feed also has no useful completion point. Photos and maps farther down intentionally load on approach, older entries load on demand, and weekly generation can finish much later. The existing once-per-day logo splash in `src/App.tsx` blocks mounting the Journal for 2.5 seconds, so the Journal's reads start after the splash. If the logo should remain, a separate startup change could let auth and the Journal load behind a brief brand transition instead of adding a wait for media. No splash changes were part of slice 3.

## Slice 4 implementation record

Social uses a separate session for each viewer and audience. The Journal scroll
anchor is shared with Social. A refresh preserves authorized cards and their
local state, while a viewer or audience switch unmounts the old scope. Initial
activity paint waits for the challenge header, map consent and profile reminder.
Closed challenges still use the dated Community feed.

Each refresh checks current membership and reads the loaded cursor pages through
the existing authorized feed endpoint. There is no separate endpoint that can
safely validate an entire older page, so those reads remain. Missing rows leave
the feed before optional enrichment completes. MoveMiles is fetched in batches of
at most 100 authorized IDs. Challenges are fetched once per relevant community
in each cycle. Local sharing and blocking changes invalidate pending responses
and clear affected content. Remote changes are picked up by the existing
30-second checks or when the app becomes visible or reconnects.

Visible card previews ask for the profile thumbnail and first shared photo
thumbnail. The gallery asks for the selected full image on demand. Photo URLs
keep their existing reauthorization schedule. Inline discussion refreshes
coalesce overlapping reads and avoid refreshing the entire feed for a local
comment or reaction. Existing activity and media authorization stays in the
backend.

Run `FEED_SOCIAL=1 FEED_FULL=1 node scripts/feed-loading-browser-check.cjs` for
the mobile one-minute fixture, or use `FEED_SOCIAL=1 FEED_DESKTOP=1` for the
desktop fixture with a simulated reconnect. Both use reduced motion and a delayed
challenge lookup. Mobile first activity appeared at 391 ms and desktop at
389 ms. First-card and page-two movement were 0 CSS pixels in both runs. The
page-two card stayed mounted with its focused comment draft. The fixtures also
covered removing a loaded share, reversing the responses for two Community
selections and purging a blocked preview. These timings include fixture latency,
and the earlier slices did not record an equivalent Social first-paint baseline.

The mobile run used six authorized feed reads, as in the original one-minute
fixture. MoveMiles reads fell from six to four. It also read two communities
once each over the initial load and two refreshes, with six challenge reads total.
No production traffic or physical-device performance was measured.

All 338 root tests passed. The PWA and Capacitor web builds passed, along with
31 import, 37 pull-to-refresh, 161 Social and 21 Social safety browser assertions.
The broader Social run included enlarged text, keyboard gallery navigation,
comment drafts, challenge updates and cover changes. Reconnect was simulated
with a browser event. Physical Android, live membership revocation and timing
against production data remain unverified.
