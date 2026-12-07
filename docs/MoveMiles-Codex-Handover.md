# MoveNotes — MoveMiles and collective Challenges

## Objective

Rebrand the existing virtual kilometre concept as **MoveMiles**, a universal movement metric that translates different kinds of movement into a shared virtual distance. Make Challenges exclusively collective, and support MoveMiles in personal Directions under the All activities activity type.

This is an evolution of existing functionality, not a new scoring engine. Preserve the low-pressure, private movement journal philosophy of MoveNotes.

## 1. MoveMiles: definition and calculation

- Product name: **MoveMiles**. Singular: **MoveMile**. Suggested compact abbreviation: **MM**.
- One MoveMile represents exactly one virtual international mile (1.609344 virtual kilometres).
- Preserve the existing virtual kilometre calculation algorithm, including activity-specific conversion factors, fallback rules and eligibility rules.
- Convert existing virtual kilometres into MoveMiles using `moveMiles = virtualKm / 1.609344`.
- Convert back using `virtualKm = moveMiles * 1.609344`.
- Keep the existing canonical storage unit (verify it in the repository; if it is kilometres, retain kilometres). Do not introduce a second persisted balance or migrate existing values merely to rename the feature.
- Use full precision for aggregation, target comparisons and completion calculations. Round only for display, following existing app conventions.
- Do not silently reinterpret an existing kilometre value as miles.
- Do not modify real activity distance, duration, imported workout data or Journal metrics.
- Keep exact activity conversion factors internal; do not add a public conversion-factor table or user-facing optimisation guidance. Explain the concept and distance equivalence clearly. This is not a security requirement to conceal client-side implementation.

### User-facing explanation

> Every move takes you somewhere. MoveMiles bring different kinds of movement together into a shared virtual distance. Whether you walk, run, cycle, swim or dance, your movement can take you a little further.

Optional explanatory detail: One MoveMile represents one virtual mile. MoveMiles describe virtual progress, not the physical distance travelled during an activity.

## 2. Challenges

### Rebranding and presentation

- Replace user-facing references to virtual kilometres as a named movement metric with MoveMiles, including relevant creation/edit screens, details, contribution summaries, progress displays, help text and translations.
- Keep geographic challenge distances and route progress meaningful in the user's preferred distance unit (km or mi). Use MoveMiles to identify the contribution metric, not as a misleading replacement suffix for kilometres.
- Example: 10 MoveMiles contribute 16.09344 km to a geographic journey. A kilometre-preferring user may see `16.1 km` as the equivalent progress; a mile-preferring user may see `10 mi`. Where the branded metric itself is shown, display `10 MoveMiles` or `10 MM`.
- Preserve existing collective contribution eligibility, sharing/privacy rules, route calculations, participant membership and historical contribution records.

### Remove personal targets and the entire Goal dropdown

- Every Challenge must be collective: participants contribute towards one shared challenge target.
- Remove the entire existing Goal dropdown from Challenge creation and editing; do not replace it with a single-option selector or disabled control.
- Remove personal-target fields, individual target setup, personal-target validation and personal-target-specific progress/completion UI from Challenges.
- Retain the shared target input or existing route-derived target mechanism, as applicable. Removing the Goal dropdown must not remove the ability to define the collective destination or target.
- Individual contribution totals may remain where already supported, but must not be presented as personal targets, rankings or separate completion requirements.
- Update all creation/update paths and server-side validation so new Challenges cannot be created in personal-target mode. Ensure old clients cannot silently create unsupported modes; follow existing compatibility/error-handling conventions.
- Preserve all existing collective challenges and their progress without recalculation or resets caused by the rebrand.

### Remove obsolete personal-target implementation

The product owner confirms there are no existing personal-target Challenges. Remove the obsolete mode and its dedicated UI, business logic, validation, API/schema fields and enum values where exclusively used for that mode. Follow repository migration conventions and verify that collective Challenges are unaffected. No legacy conversion, read-only mode, migration workflow or backwards compatibility for personal-target records is required. Do not remove individual contribution totals or personal Directions.

## 3. Directions

- Add **MoveMiles** as an available metric when the selected activity type is **All activities**.
- Use the same existing virtual-distance calculation as Challenges; centralise or reuse the implementation instead of creating a separate Direction algorithm.
- Maintain existing supported Direction metrics, periods and activity-specific behaviour. Do not add MoveMiles to individual activity types in this scope.
- When MoveMiles is selected, all eligible activity types contribute via the existing conversion rules. Do not exclude eligible non-distance activities merely because they have no recorded real distance.
- Honour the existing weekly/monthly/yearly periods and other existing Direction date-boundary rules.
- Display targets and progress using the user's preferred distance unit, with the MoveMiles identity clearly visible. Example: `MoveMiles · 16.1 / 32.2 km` or `MoveMiles · 10 / 20 mi` for the same underlying values. Label target-entry units explicitly and normalise to the canonical unit when saving.
- If changing from All activities to a specific activity type makes MoveMiles invalid, require a valid replacement metric before saving; do not silently reinterpret the target.
- Reuse existing Direction lifecycle and progress calculation conventions, including edit/delete/import handling. Existing personal Directions must continue to work unchanged.
- Directions remain personal; removing personal targets applies only to Challenges.

## 4. Implementation guidance

1. Inspect the repository, AGENTS.md, virtual-distance calculation, Challenge schema and APIs, Direction schema and APIs, unit-preference helpers, translations and tests. Identify actual file paths and enum values before editing.
2. Reuse a single virtual-distance calculation and consistent unit-conversion/formatting helpers. Avoid unnecessary schema or API renames for internal identifiers such as `virtual_km`.
3. Update Challenge UI and business rules, then Direction metric availability, target persistence and progress aggregation.
4. Review relevant localisation strings and accessibility labels. Preserve MoveMiles as the branded name across languages; localise surrounding text and number formatting.
5. Update help text and relevant project documentation. Keep unrelated screens, integrations and features unchanged.
6. Run existing lint, type-check, tests and build commands; add focused regression tests. Follow repository conventions for database migrations and generated types if changes are necessary.

## 5. Acceptance criteria and regression tests

- Existing 10 virtual km is equivalent to approximately 6.213711922 MoveMiles; 10 MoveMiles is exactly 16.09344 virtual km.
- The same eligible activities produce the same canonical virtual distance before and after the rebrand, and contribute identically to Challenges and All activities MoveMiles Directions for equivalent scope and date ranges.
- Switching between km and mi changes display and input conversion only, not saved target meaning, progress percentage or completion status.
- Aggregate unrounded values before formatting. Exact target completion is not determined using rounded display values.
- Existing collective Challenges retain their targets, participants, contributions, routes and progress.
- Challenge create/edit screens have no Goal dropdown and no personal-target controls; collective target configuration still works.
- Personal-target Challenge mode and its obsolete implementation are removed; supported write paths cannot create personal-target Challenges. No legacy handling is required.
- MoveMiles is selectable in Directions under All activities, and unavailable under individual activity types; invalid metric/activity combinations cannot be persisted.
- Existing Directions using count, distance or duration still function.
- Edits, deletions and imported activities affect virtual progress according to the existing eligibility and aggregation rules, without duplicate contributions.
- Activities without real distance follow existing virtual-distance rules. Missing required inputs follow existing fallback behaviour; do not invent new weights or conversions.
- Journal real distances and workout imports remain unchanged. No new leaderboards, streaks, daily scores or intensity incentives are introduced.
- User-facing terminology is consistent across affected screens and translations; km/mi and MM labels cannot be mistaken for each other.

## 6. Definition of done / Codex handback

Provide a concise summary of changed files and behaviour, canonical storage and conversion decisions, any schema/API changes, removal of obsolete personal-target implementation, and actual test/build results. Identify unresolved product decisions or migration blockers explicitly. Do not claim tests passed unless executed successfully.

## Scope and assumptions

The existing virtual-distance algorithm, current Challenge Goal dropdown and collective/personal modes are described by the product owner; their actual implementation has not been inspected in preparing this handover. The compact abbreviation MM, retaining the canonical storage unit, and unit-aware display examples are implementation recommendations. Verify against repository conventions. Do not redesign Challenges, change conversion weights, add MoveMiles to Journal scoring or modify unrelated integrations as part of this work.
