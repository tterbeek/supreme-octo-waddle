# Phase 1 · Build an album from the Journal

**Finish line** — A Plus member can collect existing activities, arrange them and read a private Story that feels like a photo album. It must work completely without AI. Stop after this assignment.

## Start safely

Inspect the existing Stories reader, editor, storage, media access rules and Plus entitlement checks. Capture the current reader with a synthetic fixture before changing it. Keep the existing route and saved stories readable. Reuse existing components and avoid unrelated refactors. Work locally. No production writes, deployments, billing changes or destructive migrations. Document any necessary additive schema change and test locally.

Keep standard Memories available to free users. Enforce existing Plus access, including lifetime grants, on the server for creation and editing. Preserve existing ownership checks. Proposed lapse policy if none exists is owner read and delete access to saved Stories. Flag any conflict with current policy before changing it. Keep Stories private. No Circle publishing or changes to Journal sharing.

## What to fix in the December example

| Current problem | Required change |
| --- | --- |
| A portrait floats in an oversized grey area and then appears again | Give it a dedicated column on desktop. Use the cover once and let it serve as the first activity image when applicable. |
| Small maps float away from the photos. Large map sections repeat | Put each useful map beside or beneath its own activity. Collapse consecutive route-only entries into a compact dated list with expandable maps. |
| Different widths, mixed corners and tiny italic dates compete | Use one grid, one inset radius and legible upright metadata. Reserve edge-to-edge treatment for deliberate full-width media. |
| Editing and deletion interrupt the ending | Keep a quiet back action and overflow menu. Confirm deletion and name the Story. End on the final memory. |

![Read the left and middle screens only](visuals/mobile.png)

![Desktop portrait composition](visuals/desktop.png)

## Collect and edit

1. Offer **Add to Story** in the existing overflow or selection menus for the owner's Journal, activity detail, Calendar, Photos and Memories timeline where available. Reuse one picker. Avoid a new permanent button on every card.
2. Show recent Stories with cover and title, plus **New Story**. Keep the source selection through creation. The editor also offers **Add activities** with date browsing and multi-select.
3. Before adding, show the date, type, title, relevant measures, selectable thumbnails, readable note and route preview where available. Expand long notes and photos without losing selection. Hide unavailable controls. From Photos select only the chosen pictures initially, with note and route off. From an activity show exactly which attached items are included. Show the destination and a clear confirmation action.
4. Adding the same activity again opens its current selection. Merge intentional additions by source ID without duplicate chapters or resetting exclusions. Confirm success, allow undo and return to the original scroll position.
5. Default to chronological order. Allow title, optional introduction, cover, photo selection and chapter order changes, including accessible move up/down actions. Preview through the real reader. Cancel leaves the saved version intact. Removing a Story item never edits or deletes the source.
6. Persist ordered references and inclusion choices. Recheck ownership when resolving them. Reflect source corrections, omit deleted or inaccessible content, replace missing covers safely and show an owner-only empty state if nothing remains. Never resurrect a removed photo from cached data.

## Compose each activity as one scene

Use the app’s existing typography and icons. Give the story title and original words visual priority. Suggested starting values are 20 px mobile text gutters, 16 px minimum body, 14 px metadata, 12 px inset radius and a centered desktop width near 1120 px. Use square edges only at a true viewport bleed. Keep all inset photos and maps consistent. Let content height determine spacing.

- **Landscape** — Use a wide photo with a subtle bottom gradient for title and date. Move text below if contrast, text size or subject placement makes overlay unsafe. Keep one quiet measures line. Show the original note once.
- **Portrait** — On wide screens pair the image with heading, note and route. On narrow screens stack them in reading order. Preserve the subject and allow tap to see the uncropped image. Avoid fixed-height grey backdrops.
- **Several photos** — Lead with one and group supporting photos from that activity in a compact aligned grid. Make every selected photo reachable in an accessible viewer. Never borrow another activity’s image to fill a gap.
- **Route** — Use the app’s real route and privacy masking. A photo marker requires a reliable permitted location on that activity’s track. Tap it to open that photo. With no trustworthy match, keep photos adjacent. Never invent positions or connect separate tracks. Keep provider attribution and a text alternative. Map failure must leave the rest readable.
- **No photo** — Lead with the original note or a useful route. With neither, use a compact dated activity line. Preserve standalone journal entries already supported. No filler copy or empty frames.

For multi-day albums, introduce each date once per group. Preserve manual order. Use the user's language and units. Load below-fold media lazily, reserve image space and avoid mounting every interactive map at once.

## Evidence required before stopping

Use fictional **Along the Ourthe**, 7–8 December 2024. Saturday is a 4 km forest walk. Sunday is a 6.4 km walk lasting 1 h 22 min with river, pine and bridge photos. The Sunday note reads “We took the long way back just to hear the river.” Use a synthetic route with only the bridge photo reliably located. Keep Sunday’s figures off the album total.

- Capture before and after at 390 × 844 and 1440 × 900 with identical content, order and cover. Include the picker and a second pass with a portrait cover. Check 320 px width, keyboard navigation, large text and Android back behavior where testable.
- Test duplicate adds, cancelled edits, persistence after reopen, deleted sources, missing maps, long notes, no photos, old saved Stories, cross-account rejection, free Memories and lifetime Plus. Verify that no AI requests occur.
- Return changed files, test/build results, any unverified platforms and exact rollback steps. Keep changes local. Stop for review.
