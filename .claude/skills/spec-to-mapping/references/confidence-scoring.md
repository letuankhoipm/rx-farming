# Confidence Scoring Rubric

Read this before scoring. The point of having a rubric is so two different runs of the skill — and two different reviewers — converge on similar numbers. Free-styling defeats the purpose.

## The Five Bands

| Band | Range | Meaning | Reviewer action |
|---|---|---|---|
| Exact | 95–100 | Identical name, identical type, sample value fits | Skim — likely fine |
| Strong | 80–94 | Clear semantic match; minor type/format conversion | Spot-check transform |
| Plausible | 60–79 | Reasonable guess but more than one candidate exists | **Must review** |
| Weak | 40–59 | Speculative — barely better than no mapping | **Must review or drop** |
| Unmappable | < 40 | Don't emit a mapping; move to "Unmapped source fields" | — |

The 70% threshold is the **review boundary**: anything below 70 lands in §4 of the output template.

## Scoring Signals (heuristic, not arithmetic)

These signals shape the score. Don't sum them — the worked examples below show how to weigh them holistically. Two strong signals usually push into the 80s; one strong signal plus uncertainty stays in the 60s; generic name + type-incompatible drops below 50.

1. **Name similarity** (heaviest signal)
   - Exact match (case-insensitive) — strongest positive
   - Synonym / known alias (firstName↔givenName, dob↔dateOfBirth) — strong positive
   - Substring or stem match (vehicleMake↔make) — moderate positive
   - Distant or generic (code, type, value) — weak — generic names alone never reach the high band

2. **Type compatibility**
   - Identical primitive (string→string, int→int) — strong positive
   - Convertible with well-known format (ISO date string → dateTime) — strong positive (note transform)
   - Coercible (string number → int) — moderate positive
   - Incompatible (object → primitive) — usually disqualifying

3. **Path / context alignment**
   - Same parent semantics (customer.firstName ↔ contactDetails.firstName) — moderate positive
   - Adjacent context (deal.vehicle.* ↔ vehicleOfInterest.*) — mild positive
   - Cross-context (deal.audit.* ↔ customer.*) — negative

4. **Sample-value evidence** (only when payload provided)
   - Pattern matches expected target (email-shaped, ISO date, GUID, ISO country code) — moderate positive
   - Value fits enum likely tied to a known MasterData class — moderate positive (use `Lookup` transform)
   - Value contradicts target type/range — strong negative

5. **Required-flag alignment**
   - Source optional + target required → note "default needed" in rationale, no score change

6. **Cardinality match** (treat seriously)
   - Source single ↔ target single, or array ↔ array — neutral
   - Mismatch (single→array, array→single) — moderate negative; flag the transform (`WrapArray`, `Flatten`, `IndexN`) and consider an open question

The 70% review threshold is the discipline that matters: if any single signal in the negative direction is strong enough to make a reviewer want a second opinion, score 60–69. Reserve 80+ for cases where you'd be willing to defend the mapping in code review.

Edge cases:
- A score of exactly 40 stays in the "Weak" band (lower bound is inclusive).
- If a score lands at the band boundary (60 or 80), prefer the lower band when the negative signal is the cardinality or context one — those bugs hide longer than name-related ones.

## Worked Examples

### Example A — confidence 95
- Source: `customer.firstName : string` (sample `"Sarah"`)
- Target: `lead.customer.contactDetails.firstName : string`
- Reasoning: exact name (+50), identical type (+25), aligned context (+15), sample fits (+10) = 100, cap.
- Rationale to write: *"Exact name and type, aligned context, sample value fits."*

### Example B — confidence 70
- Source: `deal.fuel : string` (samples `"Petrol", "Diesel"`)
- Target: `vehicleOfInterest.fuelTypeId : int`
- Reasoning: clear name overlap, sample values match a recognised MasterData enum, aligned context. The string→int conversion via lookup is well-established and pulls the score up — but the target name is `fuelTypeId` not `fuel`, so it's not "exact". Two solid signals, one mild miss → mid-70.
- Rationale: *"Source string enum maps to UDM int via FuelType lookup; sample values match known enum members."*

### Example C — confidence 50
- Source: `deal.code : string` (sample `"SED"`)
- Target: `vehicleOfInterest.bodyTypeCode : string`
- Reasoning: generic source name competes with multiple *Code targets, identical type is positive but doesn't disambiguate. Sample value plausibly fits BodyType but could fit other code domains. One reviewer-blocking ambiguity → just above the "Weak" floor.
- Rationale: *"Generic 'code' field; multiple *Code targets exist. Sample 'SED' fits BodyType (Sedan) but could also be a TransmissionType convention. Needs human confirmation."*
- Land in §4 of the template with alternatives listed.

### Example D — confidence 25 (do not emit)
- Source: `deal.internalDealerCode : string` (sample `"DLR-9921"`)
- Target: anything
- Reasoning: source-specific identifier; no UDM target makes sense.
- Action: **don't emit a mapping**. Add to §5 "Unmapped source fields" with reason `"Source-specific"`.

## Anti-patterns (do not do these)

- **Inflating confidence for thoroughness.** Reviewers trust the % only if low scores show up honestly. If 90% of your fields are 95%, you've devalued the high band.
- **Splitting hairs in the high band.** 92 vs 94 makes no decision difference. Round to 5s above 80 unless a specific signal moves the needle.
- **Listing alternatives only for low-confidence rows.** A 75% mapping with two near-tied candidates *also* benefits from listing the runner-up — the reviewer might prefer it.
- **Confidence as effort.** Time spent on a field is unrelated to evidence quality.
- **Padding rationales.** "Direct match" is fine for 95+. Lower scores need real, specific reasoning that names the doubt.

## When inputs are missing

Adjust the ceiling rather than fudging individual scores:

| Missing | Effect |
|---|---|
| No sample payload | Cap individual scores at 85 (no value-pattern evidence) |
| No typed spec (payload only) | Cap at 80 (types inferred, may be wrong) |
| No source field description | −5 to anything that would have benefited from semantics |
| Multiple UDM versions in repo | Pin one; note version uncertainty in §1 of the output |
