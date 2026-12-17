# Memories Stories

Open **Stories +** beside **Timeline** in the Memories navigation in the PWA or Capacitor app. Stories are private collections of existing activities, photos and standalone Journal entries. Plus members can create and edit them. A title is enough to start. Add complete activities or individual photos from the browsing menus, then customise and preview the album in its editor. Existing Stories remain readable and deletable after membership expires.

## Data and access

- Apply the `20261216010000_memory_stories.sql` and `20261216020000_story_albums.sql` migrations before rolling out the UI. Story saves update the header and ordered references in one transaction. Repeating a save with the same ID updates the same Story.
- The RPCs derive ownership from the signed-in user. Creation and editing use the existing server-side Plus check. Account deletion cascades from Auth to Stories and their item references.
- The reader resolves existing private records and storage objects. Replaced legacy photos are matched by the stored source path. A missing source is omitted, and a missing cover falls back to a text cover. A Story does not upload photos or change an activity's sharing configuration.

## Verify locally

- `npm test` and `npm run build`
- `npx eslint src/features/stories`
- Run `supabase/tests/memory_stories.sql` against a local Supabase database after applying the migration. The tests roll back.
- With Vite running on port 5182, run `STORIES_ONLY=1 node scripts/form-browser-check.cjs`. Set `CHROME_BIN` if Chromium is installed outside the fixture's default location.
- `npm --prefix mobile run web:build` verifies the shared UI in the local Android bundle. `npm --prefix mobile test` requires Node with TypeScript stripping.
- For device acceptance, open Memories on a test build, create and reopen a Story with a photo and a recorded route, confirm native Back returns to the collection, and repeat with a former Plus account. Device testing and hosted rollout are separate from these local checks.

## Phase 1 editorial review

The reader presents a cover once, keeps supporting media in its activity, and uses the existing 500-metre endpoint masking for Story routes. Photo markers use stored coordinates that match the remaining visible track. Route-only runs of memories can be expanded individually. The picker saves exact photo selections in the existing Story presentation JSON and uses the existing owned, revision-checked save RPC. No schema change is needed.

For the fictional *Along the Ourthe* fixture, run the browser check with `STORIES_ONLY=1 STORIES_MAP=1 STORY_PHASE_CAPTURE=after`, a Vite server configured with a dummy `VITE_MAPBOX_ACCESS_TOKEN=pk.fixture`, and `FORM_QA_URL` set to that server. The fixture supplies its own basemap. Pass `FORM_QA_OUTPUT` to choose the screenshot directory. The regular Story regression uses the same command without `STORY_PHASE_CAPTURE`.

The existing server entitlement check grants access to memberships whose verified end date is in the future. The repository has no separate perpetual or RevenueCat lifetime grant path. This phase preserves the existing entitlement checks and saved Story read/delete access after expiry.

For a local rollback after review, run `git switch main`. The implementation remains on `stories-phase-1` and can be reopened with `git switch stories-phase-1`. No database rollback is needed. Stories saved with explicit photo selections should be reviewed again under this branch before using the older editor to change them.

## Optional details

Open **Optional details** in the Story editor to review evidence and choose which captions to save. The reader shows only saved, still-valid details. Hide and Undo are draft changes until the Story is saved. The cover and original Journal entries are unaffected.

The local rules support explicit changes in feeling, unusual effort on MoveNotes’ 1–5 scale and gaps between outings with explicitly linked equipment inside the Story. Earlier activities are queried for effort only with opt-in. The query reads activity type, date, distance, duration and effort. Reopening checks the specific saved evidence rather than searching for new details. Switching the option off removes history-dependent captions on save.

No weather service, daylight estimate, place matching, AI, or first-use equipment claim is enabled. Run the Story browser fixture with `STORIES_ONLY=1 STORIES_MAP=1 STORIES_DETAILS=1` for screenshots and the hide/undo walkthrough.

## Immersive reader review

The opening puts the title and dates over the saved cover, followed by the introduction and the original chapter order. On desktop, a portrait can be paired with another selected photograph when doing so leaves the source chapter intact. The cover and its source chapter both link to the original photograph. The reader uses one scroll container and the underlying app stays hidden and inert for the lifetime of the reader.

Repeated identical route geometry and secondary routes use individual expandable controls. Similar-looking or nearby routes are kept separate. The existing privacy mask and provider attribution apply.

To reproduce the fictional comparison, use the Story browser fixture with `STORIES_ONLY=1 STORIES_MAP=1 STORY_PHASE_CAPTURE=reader-after`. Its counterpart `reader-before` was run with the previous reader. The sequence includes the opening, scroll positions and the closed view at the requested sizes. No schema change is involved. To roll back the reader, revert its local commit.
