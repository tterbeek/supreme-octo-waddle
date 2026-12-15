# MoveNotes Plus — Codex implementation handover

## 1. Objective

Introduce an optional paid subscription, **MoveNotes Plus**, to make MoveNotes financially sustainable ahead of the future iOS launch. Preserve the existing low-pressure movement journal and its private-by-default approach. Plus should enrich the experience, not make the free experience deliberately frustrating.

**Positioning:** More memories. More meaning. No more pressure.

Implement in the current app and backend first, with a billing architecture suitable for web, Android and future iOS clients. Do not start a separate iOS implementation in this task.

Before editing, read the repository's AGENTS.md and inspect the actual auth, settings, photo upload/storage, Memories (Timeline, Selected moments, monthly cards, Calendar and Photos), Companion, billing (if any), translations, PWA and Android architecture. Reuse existing design components and conventions. The names and paths in this handover are proposed, not verified repository identifiers.

## 2. Product model

| Feature | Free | Plus |
| --- | --- | --- |
| Journal, activities, notes, feelings and reflections | Unlimited | Unlimited |
| Photos attached to activities or other supported journal entries | 50 stored photos per account | No fixed photo-count limit for normal personal use |
| New photo upload quality | Existing standard quality | Higher quality |
| Existing photos and gallery | Full access | Full access |
| Existing activity imports, Circles and Communities | Included | Included |
| Collective Challenges and MoveMarks | Included | Included |
| Directions and Tiny Tweaks | Included | Included |
| Existing core Insights and data export | Included | Included |
| Companion | Not available | Included |
| Existing Memories (Timeline, Selected moments, All activities, On this day, Through the years, monthly collages, Calendar and Photos) | Included, subject only to the photo upload allowance | Included |
| Monthly Movement Stories | No new story creation; saved stories remain accessible after expiry | Create, personalise, save and export |
| Seasonal/annual Movement Stories and advanced photo-book layouts | Not in this release | Future extension; do not advertise yet |

The launch scope includes unlimited photo storage for normal personal use, higher-quality photo uploads, exclusive access to Companion, and monthly Movement Stories integrated into Memories. Companion is not available in the Free tier. Preserve all existing Memories functionality for both tiers. Implement monthly Stories as a separately releasable Plus feature behind a feature flag; do not advertise it until it is implemented and enabled. Do not build new Insights or seasonal/annual Stories in this task.

### Companion — Plus exclusive

- Require an active verified Plus entitlement for Companion access, including new thoughts, reflections within Companion, manual generation, scheduled generation and relevant backend/AI endpoints. Free users must not receive new Companion content, including through background jobs, notifications or direct API requests.
- Reuse the existing Companion implementation, cadence and privacy controls; do not redesign it or introduce new AI features. Respect existing opt-in and consent rules; subscribing does not automatically enable Companion.
- Provide a discreet Plus-labelled entry point or explanation on the existing Companion surface, with user-initiated access to the Plus page. Do not populate the Free experience with sample AI posts or repeated upgrade prompts.
- On expiry or cancellation at the end of the paid period, stop new Companion generation and disable interactive Companion functionality. Preserve prior content and user-authored reflections for read-only access and export; do not delete personal history. This retention policy is a proposed implementation default, not ongoing Free Companion access.
- Enforce entitlement on the server and in scheduled jobs; client visibility alone is not sufficient. Recheck eligibility before generation and delivery, and handle entitlement changes without duplicate jobs or unexpected AI costs.

### Movement Stories — the Plus extension of Memories

**Product distinction:** Memories is where people revisit their recorded movement. Movement Stories turns those moments into a curated, personal keepsake. Do not create a separate navigation tab, a duplicate premium timeline, or rename the existing experience to Memories Basic.

#### Integration with the existing Memories page

- Inspect the current Timeline, Selected moments / All activities switch, On this day, Through the years year selector, monthly photo collages and month detail navigation. Reuse existing components, queries and selection logic wherever practical. All of these existing features remain available to Free users, including the ability to revisit older months and their entries.
- Add a small secondary `Movement Story` action to existing eligible monthly cards (or their existing action area). Preserve the card's original navigation and visual hierarchy. The existing card action continues to open the month as it does today; do not add redundant navigation merely to match a mockup.
- For a Free user, show a discreet `Plus` text label beside the action; tapping it opens the user-initiated Plus explanation. No automatic prompts or large upgrade cards in Memories. If a previously saved story exists, allow opening it instead of sending the user to the paywall.
- For an active Plus user, show `Create story` or `Open story` as appropriate, without a Plus label or promotional content. Reuse the current app's responsive page/sheet patterns, muted palette, spacing and typography. Stories remain private unless explicitly exported or shared.
- Monthly stories are the MVP. Offer completed months with meaningful source content, including historical months; the current month's ordinary Memories remain accessible. Do not require a minimum activity count or photos. For an empty month, omit the story action or explain there is no content without an upgrade prompt. Completed-month eligibility is a proposed default to keep stories stable; do not hide existing Memories for incomplete months.

#### Story content and composition

- A story should read like a small personal magazine or scrapbook, not a performance report. Use a cover/title and only the sections supported by the source data: places and photos, selected moments, the user's own words, different ways of moving, relevant Directions/Tiny Tweaks/collective journeys where reliably attributable to the month, and an optional perspective.
- Reuse the existing Selected moments logic as a starting point for deterministic selection. Support photo-free and note-free months gracefully, using text and simple layouts; do not manufacture memories or use stock photos as the user's own. Do not infer locations or feelings, rank performance, or imply goal completion that the records do not support. Label actual quotations as such and preserve the user's words.
- Generate on demand only after an eligible member chooses to create a story. Use deterministic templates for the core composition; no AI is needed to produce the MVP. If adding a Companion perspective, make it explicitly optional, subject to existing Companion consent and verified Plus access; prefer reusing relevant authorised existing Companion content when appropriate. Do not generate weekly Companion posts as a side effect of creating a story. A new AI story-generation pipeline is not required for MVP and must not be a dependency. Never pass photos, precise routes or private notes to a new external AI service without explicit applicable consent.
- Allow the user to change the title, select a cover from their own available photos (or a text cover), remove/reorder selected moments and save the story. Keep the saved composition separate from the underlying Journal; removing a moment from a story does not delete the activity. Reopening a saved story does not regenerate or incur AI costs. Any refresh/rebuild must be explicit, preserve edits unless the user chooses to replace them, and avoid duplicate records.
- Export a simple well-formatted PDF or image series using a feasible existing rendering/export approach. One reliable export format suffices for MVP; advanced templates and printed books are deferred. Include modest MoveNotes branding on shareable exports. Separate private viewing from share/export preview; exclude private notes, sensitive route details and identifiable location metadata from share-ready output by default, with explicit opt-in per content category. Make included photos and other personal content reviewable before export. Never publish stories automatically or widen Circle/Community visibility.

#### Persistence, privacy and subscription lifecycle

- Reuse the existing account ownership model. Store a versioned story composition keyed by account and month (or equivalent repository convention), with references to permitted source entries/assets, user edits and any generated text. Avoid copying full-resolution photo objects or counting referenced photos a second time toward the photo quota.
- Use authenticated server-side authorization and RLS for story records, source retrieval and exports. Verify ownership and active Plus entitlement for creation, regeneration and composition edits; existing saved stories remain readable and exportable after expiry. Free users must not bypass gating through direct API calls. Story deletion and account/data deletion remain available regardless of tier.
- Respect edits and deletions of original Journal content and photo access changes. Do not keep deleted private notes/photos accessible through stale story snapshots or cached exports served by MoveNotes. Preserve the remaining story layout gracefully with missing sources; user-downloaded files are outside app control. Do not alter source entries when saving or deleting a story.
- After expiry, users retain access to their saved stories and existing exports; new creation, regeneration and premium composition editing stop until renewal. No automatic story deletion. Never restrict ordinary Memories navigation or ordinary personal-data export. This follows the same retention principle as photos and historical Companion posts.
- Handle loading, empty, generation failure, retry and network errors without losing a saved story or triggering repeated generation. Make creation idempotent and prevent concurrent requests from creating unwanted duplicates. Do not advertise monthly Stories until the creation, access and export flows are ready.

#### Explicitly out of scope for this release

Seasonal/annual stories, annual photo books, advanced export layouts, new Memories navigation, redesigned monthly cards, automated monthly AI jobs, and a separate public story-sharing network. Keep the MVP integrated into the existing Memories experience.

### Subscription plans

- One entitlement: `plus` (suggested stable identifier).
- Monthly and annual recurring options; identical feature access.
- Proposed introductory pricing for owner approval: €2.99/month or €24.99/year. Do not hardcode these as live prices. Read actual formatted prices, currency, billing period and renewal terms from the configured provider/store offerings. Do not launch live products or charge customers until the owner approves the plans and configuration.
- No automatic free trial, discounts or lifetime offer unless explicitly approved.
- A single account's Plus access works across supported platforms, regardless of purchase origin.

## 3. Photo allowance and quality

### Free allowance

- 50 photos currently stored per account in total, not 50 per month, per activity or per device. The quota counts user-visible logical photos, not their thumbnails, derivatives or storage objects. Reuse the existing ownership model; sharing an existing photo does not consume another quota slot for the owner or recipients.
- Preserve the existing per-entry photo limits and supported file types. Plus changes the account allowance and upload quality, not unrelated limits.
- Count successful stored photos; temporary reservations prevent simultaneous uploads from exceeding the limit. Release failed/cancelled reservations safely. Deleting a photo frees a slot when its logical deletion is committed; respect existing undo and recovery semantics (restore must not bypass quota enforcement). Reconcile counts with the authoritative data model.
- For a multi-photo selection that exceeds the remaining allowance, clearly show remaining slots before uploading, allow the user to select fewer, and offer Plus without blocking saving the activity or reflection. Avoid silently dropping selected photos.
- When the limit is reached, block additional photo creation only. Existing photos, text, logs, edits, downloads and sharing remain available.
- Enforce quota on the server for every upload path, including direct-to-storage upload authorization/finalization, edits, sync/import paths where applicable and multiple devices. Client-side checks are for responsiveness, not security. Use an atomic reservation/transaction or equivalent approach and cleanup for abandoned objects.

### Quality profiles

- Free: preserve the actual existing resizing/compression settings, rather than reducing current quality.
- Plus: introduce a configurable higher-quality profile. Inspect current dimensions, formats, compression, thumbnails, upload pipeline, bandwidth and storage costs before selecting exact values. A possible starting point is a 2560px longest edge and quality around 0.85–0.90 for a compatible lossy encoder, **only if this is genuinely higher quality than today's profile**. Treat these numbers as candidates, not a confirmed requirement or a universal encoder scale.
- Do not advertise original/full-resolution storage unless it is actually supported. Do not upscale lower-resolution sources or claim to restore previously discarded detail. Retain efficient thumbnail delivery in feeds and gallery grids, load high-quality images when appropriate, preserve orientation and existing metadata/location privacy handling.
- Enforce supported sizes and validation server-side; never trust a client-supplied Plus flag. Keep limits configurable and document the expected storage/bandwidth impact of the chosen profile. Maintain reasonable upload safeguards against abuse for both tiers; any fair-use restrictions must be disclosed before purchase.

### Existing accounts, expiration and cancellation

- Grandfather all existing stored photos. Do not delete, hide, recompress or downgrade them when launching Plus or when a subscription expires.
- Users already above 50 retain access to every photo; after quota enforcement is enabled they cannot add new ones until they have available slots or Plus.
- Cancellation stops renewal; Plus remains active until the verified paid period ends, or as otherwise required by the provider's entitlement status. On expiry, the free allowance and standard quality apply to future uploads only.
- A user who cancels at 120 photos may still view, export, share or delete those 120, but must reduce to fewer than 50 before adding a new free photo.
- Never delete memories to enforce the subscription. Existing private-data export and account deletion remain accessible regardless of tier.

## 4. In-app visibility — present, not intrusive

Use existing typography, colours, icons and bottom-sheet/navigation conventions. Plus should be discoverable without becoming the first thing people see when they open MoveNotes.

| Surface | Presentation |
| --- | --- |
| Settings / account | Permanent `MoveNotes Plus` row with a short description or current membership status. Free users can discover the offering; subscribers can manage it. |
| Journal / Photos | One small, dismissible contextual card in the Photos area (not inserted repeatedly between Journal activities). Suggested first appearance at 40/50 stored photos. Include quota usage there, not as a global persistent counter. |
| Photo upload | At 45/50 or above, show a compact inline remaining-allowance message when relevant; avoid a popup. At the limit, explain the restriction and offer Plus plus the option to continue without photos. |
| Memories / existing monthly cards | A subtle Movement Story action with a Plus text label for eligible Free accounts; open saved stories without a paywall. No new banners or startup promotions. |
| Companion and other available Plus-only features | An unobtrusive Plus label and a user-initiated explanation; no promotional overlay interrupting regular use. |
| Launch announcement | Optional one-time, dismissible informational card for existing free users after the rollout. Off by default until the owner approves launch copy. |

- Do not show a paywall, welcome interstitial or promotional modal on every app launch, login, navigation or resume. Checking entitlement status in the background is not a reason to show marketing UI.
- No promotion in post-activity reflection, Circle feed, collective challenge progress, or Companion content. No ads or upgrade reminders via push/email as part of this task.
- Persist dismissal of promotional cards per account and campaign version, not just per device/session. Do not reset dismissal on logout, reinstall or app restart. Do not repeat the same dismissed campaign; functional quota warnings at actual upload limits remain available.
- If a one-time announcement is enabled, do not show it alongside another proactive Plus card in the same visit. No automatic navigation to the subscription screen.
- Hide acquisition prompts for active Plus subscribers. Show subscription management in Settings. Do not use fake scarcity, countdowns, guilt, obstructive close buttons or preselected consent.
- Reuse the same Plus entry point/component across all surfaces.

### Suggested screen copy

**Settings row**

MoveNotes Plus  
More space for your movement memories.

**Photos contextual card**

More room for memories  
You have saved 40 of your 50 photos. With MoveNotes Plus, you can keep adding photos in higher quality.  
[Discover Plus] [Dismiss]

**Photo limit reached**

Your photo allowance is full.  
Your existing photos are safe. Continue saving activities and notes for free, or discover Plus for more photo storage and higher-quality uploads.  
[Discover Plus] [Continue without photos]

If editing an existing activity, preserve all already attached photos and unsaved form input. Provide access to photo management without requiring a subscription.

### Dedicated Plus page/sheet

- Heading: `MoveNotes Plus`
- Subheading: `More memories. More meaning. No more pressure.`
- Show the actual available benefits: more photo storage, higher-quality uploads, the personal movement Companion and monthly Movement Stories (only once enabled). Use concise wording; avoid an oversized pricing/marketing page within the Journal.
- Free vs Plus comparison, monthly/annual choices if both are configured, complete price and billing period, renewal terms, cancellation/management, privacy/terms links, and restore purchases where relevant.
- Clearly communicate any fair-use conditions and any trial terms if introduced later. Show the total annual price, not just a monthly equivalent.
- Checkout is explicitly user initiated and dismissible. Never imply success until verified. Show loading, cancellation, pending, failure and retry states. Do not lose an unsaved activity when returning from checkout.
- For an active subscriber show current entitlement, renewal/expiry information where available, purchase source and the appropriate management action, not an upgrade sales pitch.

## 5. Technical architecture

### Provider selection and phases

Recommended: evaluate RevenueCat for a shared web/mobile entitlement layer, unless the repository already has a suitable provider. Use the supported web purchase integration for the existing PWA and the appropriate store billing path for native Android/iOS. Do not assume the current Android app is Capacitor; inspect first.

1. Implement provider-independent entitlement and quota logic, UI, and development/test fixtures.
2. Integrate the current web/PWA checkout in sandbox mode (RevenueCat Web with a supported billing engine, or the existing approved equivalent).
3. If an Android app is already distributed, add compliant Google Play billing for that distribution when its configuration is available. If not, document the adapter/setup for later. Do not route native store users to web checkout by default.
4. Prepare the iOS adapter/interface and documented future StoreKit/RevenueCat setup, without requiring an iOS device or building the iOS app for this task.

A native distribution must follow the store billing rules applicable at release, including any regional exceptions. Do not ship a workaround for store billing or age/identity requirements. Live merchant accounts, agreements and pricing approval must be handled by the eligible legal account owner (an eligible adult where required). Do not create live accounts or initiate real charges as part of this coding handover.

### Server-authoritative entitlement

- Use the authenticated, stable MoveNotes account ID for provider customer mapping, not device ID, editable email or an arbitrary client-provided user ID. Explicitly handle login/logout, account switching, purchase restoration and account-linking/transfer policies.
- Maintain a server-side entitlement projection in Supabase or the current backend. Suggested fields: account ID, entitlement key, active state/status, source, effective expiry, renewal status if known, last verification time and relevant provider reference. Use the repository's migration conventions. Only trusted backend services may update entitlement state; RLS must prevent users granting Plus to themselves or reading another person's billing data.
- Provide a shared entitlement service/hook to the UI (e.g. `usePlusEntitlement`) and a server-side check for photo operations, Companion generation/access and Movement Story creation/edit/export authorization plus future premium API calls. Centralize policy (photo quota, quality profile, feature flags), rather than duplicating `isPlus` logic throughout components.
- Treat a provider-verified entitlement as authoritative, not a checkout redirect, local preference or client receipt claim. Verify/authenticate webhooks, reject untrusted input, handle retries and duplicates idempotently, and reconcile out-of-order events against current provider state. Never log payment details or secrets.
- Handle initial purchase, renewal, cancellation, expiry, refund/revocation, billing retry, provider-defined grace period, pending payment and restore. Derive access from verified entitlement status, not merely the latest event name.
- Refresh entitlement on sign-in, relevant foreground transitions, after purchase/restore and when needed; maintain reasonable caching/reconciliation. On transient provider/network failure, avoid incorrectly downgrading a known subscriber or treating an unknown account as verified Plus. Keep reads and existing memories available; preserve draft inputs and give a clear retry for new uploads if entitlement cannot be resolved safely.
- Use environment-separated sandbox/production credentials and offerings; server-only keys stay server-side. No secrets committed. Use a central rollout flag so subscription UI and new quota enforcement can be released together after validation. If provider configuration is missing, show an appropriate non-purchasable state, never fake a successful subscription or enable production restrictions prematurely.
- Optional administrative complimentary access may be useful for existing users/testers, but do not automatically grant a promotional period without owner approval. If implemented, make it server-authorized, time-bounded and auditable.

## 6. Rollout and testing

- Audit current photo counts, storage usage, image profiles and existing subscribers/entitlements (if any). Use aggregate or authorized test data, not private photos in logs. Provide a report of accounts above 50 and estimated cost impact without exposing private data.
- Make any migration additive and safe for existing accounts. Backfill/verify photo counts before enforcement. Keep a rollback flag; disabling monetisation must not change existing photo data or accidentally grant persistent paid entitlements.
- Test in sandbox/staging with free, paid, expired and grandfathered accounts before production. Provide setup instructions for the owner and a checklist of external dashboard steps; distinguish implemented/tested paths from unconfigured ones.

### Acceptance criteria

- At 49 stored photos, one new free upload succeeds; the 51st is prevented. Concurrent requests from multiple devices cannot exceed 50. Deletion frees capacity, and upload failures do not permanently consume it.
- Plus accounts can exceed 50 and use the higher-quality profile; existing per-entry limits and file validation remain intact. Standard free profile is unchanged. Thumbnail rendering remains efficient.
- Existing users above 50 and expired subscribers retain all existing photos and access to their memories. No automatic quality downgrade or deletion.
- Direct backend/storage calls cannot bypass quota or spoof entitlement/quality. Account switching cannot leak subscription or photo state. Sharing does not charge recipients against their quotas.
- Monthly and annual offerings map to the same entitlement. Checkout cancellation, purchase verification, webhook retries, renewals, refunds, expiry, restore and provider failure behave correctly. Price and terms come from the provider. No live charges in tests.
- Plus is accessible from Settings. Photo-area promotions and contextual warnings follow the visibility policy. Repeated launch, navigation and reinstall do not resurrect a dismissed campaign. Active subscribers see management rather than promotional messages.
- At quota, users can continue logging, writing and editing without losing form state. No unrelated core features become restricted. No unshipped benefit is advertised.
- Free accounts cannot access active Companion functionality or receive new Companion content. Plus accounts can opt in and use the existing Companion. Verify server/API and scheduled-job enforcement, account switching, expiry and renewal. Historical content remains available read-only and exportable after expiry.
- Works with the existing responsive layouts and themes, accessibility, localization and current PWA behavior. Test keyboard/screen-reader labels, dismissal and small-screen layout. Keep supported Android functionality intact.

- Existing Memories remains free and unchanged in scope: Timeline, Selected moments, All activities, On this day, year navigation, monthly collages, Calendar and Photos. Monthly cards retain their original navigation. No separate Stories navigation or recurring promotion.
- Eligible monthly cards offer a discreet Plus action to Free users and create/open actions to Plus users; previously saved stories remain openable by expired members. No unshipped story benefits are advertised.
- Plus members can compose a monthly story on demand from owned source entries, including sparse/photo-free historical months, customise and save it, reopen without regeneration, and export a usable PDF or image series. Empty months, failures and concurrent creation are handled gracefully.
- Story creation and edits require verified Plus server-side. Saved stories remain readable/exportable after expiry; renewal restores editing. Account isolation, RLS, source edits/deletions and export privacy defaults are tested. Story creation does not modify Journal records or double-count photo storage. No new AI calls occur by default.

Run relevant repository tests, lint, type-check and build; add automated quota, entitlement, Companion access/job gating, Movement Stories composition/access/privacy, webhook and UI regression tests. Include any manual sandbox steps not possible in the local environment.

## 7. Definition of done and owner handback

Return a summary of implementation and changed files, migration/RLS and storage changes, billing provider decision, environment variables (names only), dashboard setup and deployment steps, chosen photo-quality profiles and cost assumptions, rollout/rollback flags, Memories integration and story persistence/export decisions, and actual test results. Identify any external credentials, store configuration or legal/account prerequisites blocking production. Do not claim a live payment flow or native platform integration was tested if it was not.

Before enabling production purchases, obtain approval for pricing, exact image settings, fair-use terms, any founding-member offer, and launch messaging. Do not expand scope beyond monthly Movement Stories to seasonal/annual stories, advanced photo books, new Insights, unrelated redesigns or the iOS app itself.

## References for implementation

- RevenueCat Web billing: https://www.revenuecat.com/docs/web/payment-integrations
- RevenueCat Web SDK: https://www.revenuecat.com/docs/web/web-billing/web-sdk
- RevenueCat webhooks: https://www.revenuecat.com/docs/integrations/webhooks
- RevenueCat Capacitor installation (only if applicable): https://www.revenuecat.com/docs/getting-started/installation/capacitor
- Apple App Review Guidelines, section 3.1: https://developer.apple.com/app-store/review/guidelines/

These provider references were checked when preparing this handover; verify applicable terms and SDK versions again before release. The current repository was not inspected for this handover, so implementation details must be validated against it.
