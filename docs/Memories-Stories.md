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
