# MoveNotes Stories · When a detail is worth showing

Codex addendum for the existing Phase 1 and Phase 2 assignments. Apply only the phase currently assigned. Keep the existing review boundary, Plus access rules and private-by-default behaviour. Work locally. No deployment, production writes, billing changes or new paid services.

**Editorial test** — Does this help someone remember this particular outing? If the photo or the writer’s words already tell the story, leave them alone. A complete Story can have zero added observations.

## Keep the cover quiet

Leave the Stories list and album cover alone. Keep the full photograph, title and date. Inside the reader, place an occasional short line next to the relevant photo, note or route. Use the existing caption style, with at most one small monochrome Tabler icon. No dashboard, badge row, floating panels or new section headings. Never cover a face, repeat the measures line or push the original note out of view.

## Phase 1 · Choose a few details using verified data

Inspect the actual activity fields, units and privacy settings first. Reuse existing records and the album renderer. Missing data should simply disappear. Keep these proposed defaults together in a tested configuration.

| Detail | Worth showing | Skip when |
| --- | --- | --- |
| Perceived effort | A rating at least 2 points from the personal median on a 10-point scale. “You rated this walk 3/10. Similar walks were usually 6/10.” | The scale is unknown, the comparison is weak or fewer than eight comparable earlier ratings exist. |
| Feeling | A meaningful change between two explicitly recorded stages. “You marked ‘restless’ during the walk and ‘calm’ afterwards.” Preserve the actual labels and timing. | Only one stage is recorded, or the note already says it. Never turn “during” into “before”. |
| Equipment | A first recorded outing or a return after at least 90 days. “Your first recorded ride with this bike since March.” | Gear is routine, identity is ambiguous, or the history cannot support the claim. An equipment default alone is weak evidence. |
| Weather and daylight | Snow, a marked change between two visits, or a start within 20 minutes of local sunrise or sunset. “About 3°C near the start, with snow reported nearby.” | Indoor activity, uncertain time or location, routine conditions, unavailable data or conflict with the person’s account. |
| Place and season | Two reliably matched routes already in the Story have contrasting photos or notes. Pair them with their dates. | A shared town or start point is the only evidence. Avoid repeating a comparison the pictures already make obvious. |

**Comparison rules.** Start with selected activities only. Ask separately before using personal history beyond the selection. With permission, compare effort against earlier activities of the same type and similar distance (within 20%, or duration when distance is unavailable). Account for terrain where recorded. Exclude the current outing, missing ratings and incompatible scales. Use the median, avoid claims about fitness or improvement and describe the actual scope of the comparison. Never treat missing data as zero. Use “first recorded” only when the necessary history is available.

**Weather rules.** Use reliable existing activity weather first. For external enrichment, require opt-in and a configured provider licensed for production. During development use fixtures. Resolve the correct local hour, including daylight saving. Send only a coarse location and necessary time window from the server. Never send a route, user ID, photos or notes. Reuse cached estimates where permitted and retain source attribution. Prefer local sunrise calculations when available. Skip long routes if one estimate would misrepresent them. A nearby weather estimate cannot establish what someone experienced.

### Selection and placement

1. Build candidates tied to their source activity IDs. Keep evidence, time scope and display text separate. Reject anything uncertain, excluded, already stated or previously dismissed.
2. Prefer a contrast supported by the person’s own words, then an unusual personal comparison, then atmospheric context. Prefer a more specific observation over a generic one. Break ties in Story order. Never fill space randomly.
3. Allow **at most one detail for 1–5 activities, two for 6–10 and three for 11 or more**. These are ceilings. Avoid adjacent observations, repeated themes and more than one per activity. A weather caption counts toward the limit. A comparison spanning two activities counts once.
4. Save accepted choices with the Story. In Edit, offer **Why this detail?**, **Hide** and **Undo**. Preserve dismissals across recomposition. Revalidate source access and permissions on reopen. Suppress stale or revoked comparisons. Never modify the Journal.
5. Keep existing Stories unchanged until the owner explicitly edits and saves. No background enrichment when opening the reader.

**Example decision.** A Sunday walk has a typical effort rating, the usual boots, a start eight minutes before sunrise and a note saying “We waited on the bridge for the sun.” Place “Eight minutes before sunrise” beside the opening photo. Leave out the boots and effort. If the note already gives the exact timing, omit the caption too.

## Phase 2 · Let AI edit the selection

Within the existing **Compose my Story** preview, offer only verified candidates from Phase 1. The model may select fewer, select none, suggest placement or gently rephrase. Keep the same ceilings. Pass compact approved facts and aliases only. Permission to compare history locally does not grant permission to send that history to AI. Respect separate note and photo consent.

Validate selected IDs and placement. Render numbers, timestamps, weather qualifiers and direct quotes from verified source fields. Fall back to the original caption or omit it if the draft adds unsupported claims. Never say heat caused effort, movement improved mood or equipment changed performance. Avoid praise, coaching and invented emotions. Keep manual choices locked through retries. Preview, discard, apply, undo and save follow the existing editor contract.

## Acceptance checks

- Five ordinary outings produce zero observations, with no gaps or placeholders.
- Five outings with four strong candidates produce at most one. Eleven outings never exceed three. Reopening preserves the selection.
- Seven earlier comparable ratings do not qualify. Eight do when the difference reaches the threshold. Unrelated activities never change the result.
- With history off, no out-of-selection query runs. With weather off, no external request runs. A failed lookup leaves the Story fully readable.
- A deleted source, revoked permission or hidden observation cannot reappear in a regenerated draft. Cross-account sources are rejected.
- Show the same fixture at 390 × 844 and 1440 × 900 with zero details and with one selected detail. Include the editor explanation and hide action. Confirm that the overview cover remains unchanged.
