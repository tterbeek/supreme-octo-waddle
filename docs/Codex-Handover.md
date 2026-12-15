# MoveNotes Plus — Phase 1 visual refinement

## Objective and scope

The existing sandbox subscription screen is technically functional but looks like a plain settings dialog. Refine the presentation into a warm, inviting, editorial subscription experience, consistent with MoveNotes. The product owner wants a small but slightly bolder **+** immediately after the existing MoveNotes wordmark, not a prominent PLUS label or badge.

This is a UI-only follow-up to `MoveNotes-Plus-Phase-1.md` and `MoveNotes-Plus-Phase-1-Addendum.md`. Keep the functioning RevenueCat/Supabase entitlement, checkout and billing implementation intact. No production rollout, price changes, data migration, new billing architecture or Movement Stories development. Do not remove any functional control or legal disclosure. Inspect current `src/plus`, shared sheet/dialog components, logo assets, theme and localization before editing.

## Visual references

These are browser-rendered design references, not screenshots of a running MoveNotes build. Implement native app components rather than embedding the screenshots. The photographs and cropped wordmark come from supplied screenshots for reference only; use the actual repository wordmark and suitable licensed/bundled imagery in the app. Do not ship the cropped screenshots as assets. Use existing theme tokens instead of hard-coding the reference colours.

### Mobile: subscription sheet

![Mobile Plus subscription concept](screenshots/01-plus-mobile.png)

### Desktop: wider subscription sheet

![Desktop Plus subscription concept](screenshots/02-plus-desktop.png)

### Settings and compact feature marker

![Settings and Companion branding concept](screenshots/03-settings-branding.png)

## 1. Subtle MoveNotes⁺ branding

- Use the existing MoveNotes wordmark, unchanged in type, proportions and sage/terracotta treatment. Append a single small **+**, immediately adjacent to the final `s` in `Notes`.
- The + should be slightly raised and noticeably bolder than the earlier light superscript: approximately 600–700 weight (prefer 700), 50–60% of the wordmark's effective letter height/font size, with only 1–2 CSS px of optical spacing at normal display size. Correct for any transparent padding/viewBox whitespace in the existing logo so there is no visible gap. Scale the gap at smaller sizes. Avoid an absolutely positioned mark that drifts away when resized.
- Use existing sage/foreground accent and a theme-appropriate accessible equivalent in dark mode. No badge, pill, separate box, gold crown, diamond, gradient or sparkle logo.
- Reuse the same compact mark at relevant Plus feature entry points, for example `Companion⁺`. Do not add a + to the normal app header or beside a subscriber's name. Written explanations, screen-reader labels and billing descriptions still use **MoveNotes Plus**.
- Implement a small reusable wordmark/marker component only where useful. Keep it accessible as a single name, not a literal isolated plus sign. Do not rebuild the wordmark with approximate fonts if an actual brand asset is present.

## 2. Redesign the upgrade sheet

Use existing sheet/dialog infrastructure, following the current app's responsive form conventions. Prefer an editorial layout over paragraphs of subscription information. Mobile: single-column, naturally scrollable, with easy dismissal. Larger screens: a centered, moderately wide dialog with a two-column layout when content fits, rather than a narrow stack. Keep the existing modal background, safe areas, scroll locking, keyboard/focus behavior and close/back handling.

Suggested content order:

1. Existing wordmark plus the small bold +; easy-to-find close affordance.
2. A modest editorial triptych of movement memories, not a full-screen hero. Use lightweight bundled fallback photos with appropriate rights; optionally use already-authorized personal journal thumbnails only if readily available and privacy-safe. Never introduce third-party remote image calls or send private images to an external service. Do not require images for the screen to work. A static bundled collage is sufficient for Phase 1.
3. Headline: **Keep the moments that move you.** Supporting copy: More memories. More meaning. No more pressure.
4. Three short benefit rows using the actual Tabler icon set and established app typography:
   - **Room for every memory** — No fixed photo limit for personal use.
   - **Remember in greater detail** — Higher-quality new photo uploads.
   - **Your personal Companion** — An optional weekly reflection on your movement.
5. Two selectable plan cards, with a clear annual/monthly distinction and one primary purchase button. Keep full prices and billing intervals equally legible. The selected card may use a subtle sage border/tint, not a sales badge. The reference shows annual selected for illustration; retain existing selection behavior if already defined, otherwise use a transparent default and never start checkout on selection alone.
6. Primary CTA: **Become a Plus member** (or existing localized equivalent). Show the selected full billed amount and interval, automatic renewal and cancellation method adjacent to the CTA, visibly before a purchase is committed. A monthly equivalent is optional and must be calculated from actual annual price, labelled as an equivalent, not a monthly charge. Keep Free dismissal obvious: **Continue with MoveNotes Free**. No forced signup, countdowns, fabricated savings or trial claims.
7. Compact secondary actions: Restore purchases, Membership & archive, Privacy and Terms. State that Free includes 50 stored photos, both plans allow up to five photos per activity, and existing photos remain accessible after Plus ends. Keep personal-use terms and the necessary disclosures accessible. Do not add future benefits to this screen.

Use the existing provider offering/package selection and localized prices. The EUR 2.99/month and EUR 24.99/year in references are illustrative previous proposals, not approved live prices. The current sandbox displays different USD values; do not override those. No hard-coded price, currency, conversion or offer. Missing packages, pending verification, unavailable provider, cancelled checkout and errors must still render the appropriate existing status and safe actions; do not display a fake plan or enable a purchase without a valid package.

## 3. Settings and membership management

- Refine the existing Settings entry into one modest branded row/card with `MoveNotes⁺`, the line “More room for your memories.” and a chevron. Use a restrained theme-compatible surface. No new top-level tab, no duplicated Settings entry, and do not reorder unrelated settings just to match the illustrative screenshot.
- For an active subscriber, use the same entry for membership status and management rather than selling Plus again. Display the real verified state, including cancellation/expiry/pending states according to current implementation.
- Move secondary technical actions (Check membership, existing membership refresh, management link, saved Companion thoughts/reflections, archive export) into a clearly reachable membership/ archive section or subview, not an inaccessible hidden menu. Keep Restore purchases discoverable from the upgrade view and management view. Preserve access to existing Companion archive after expiry and preserve existing export/privacy/account deletion behavior.
- Use the small + marker at the existing Companion entry point for free users where relevant. Do not add a new Companion entry if one already exists; preserve opt-in and current entitlement gating. Plus users should not see repeated upgrade prompts.

## 4. Preserve quiet contextual visibility

Retain current Phase 1 rules: one dismissible Photos promotion from 40 stored photos, inline warnings from 45, 50-photo free limit. Keep account-level dismissal and the existing upload flow, including continuing without photos. Reuse the subtle + treatment in existing Plus-related contextual entry points if helpful, but no new campaign, Journal banner, startup popup, push notification, social promotion or repeated prompt. Do not change any Memories features beyond existing Phase 1 photo UI. Movement Stories remains entirely out of scope, including labels, placeholders and marketing.

## 5. Acceptance and testing

- Wordmark matches actual MoveNotes logo; plus is close, slightly raised, bold and visually secondary at both header and compact sizes; no separate PLUS badge.
- Upgrade view clearly communicates the three actual launch benefits, including optional weekly Companion and higher quality for new uploads only. All existing Free functionality and preserved photos/archives remain available.
- Both real package prices, intervals, renewal terms and cancellation info remain visible. Selecting either plan calls the existing purchase flow only after explicit CTA. Cancellation, pending entitlement, retry, restore and account-switch behavior remain unchanged; server remains authoritative.
- No billing identifiers, environment variables, storage limits, entitlement checks, payment-provider configuration or database changes. Keep sandbox isolated and production switch off. Do not modify the existing provider-specific PWA/Android adapters unless a purely presentational integration fix is necessary and documented.
- At 340/390px and desktop widths, check no horizontal overflow, clipped wordmark, truncated price or inaccessible controls; sheet scrolls naturally on a short screen. Check light/dark theme, text zoom, keyboard/focus, touch targets, screen reader labels, escape/back dismissal, and localization with longer strings and actual sandbox currency.
- Verify Settings entry for free, Plus and expired accounts; verify existing Photos promotion and dismissal, Companion gate and archive access, and no new promotional surfaces. Run targeted UI/Plus tests, existing typecheck/build and relevant sandbox smoke tests. Do not assume previous checks cover the redesign.
- Return before/after screenshots from the actual application (mobile/desktop, light/dark, free and subscribed), files changed, tests run and any remaining issues. Report any departures from this reference. Do not deploy production or activate live billing without approval.

The screenshots are design direction, not pixel-perfect acceptance targets. Use the actual app's layout components, theme, typography and available assets. The two-column desktop layout, illustrative copy, photo triptych and example price selection are suggested presentation choices rather than changes to the agreed product logic.
