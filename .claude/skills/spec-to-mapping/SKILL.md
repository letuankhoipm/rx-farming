---
name: spec-to-mapping
description: "Keyloop UDM only: propose a new source-to-target mapping to the Keyloop Unified Data Model, with per-field confidence, from a spec or payload sample (OpenAPI/JSON Schema, JSON, STAR BOD XML, ADF) when no mapper code exists yet. For existing mapper code use integration-mapping."
allowed-tools: Read Grep Glob Bash Edit Write Agent AskUserQuestion WebFetch
---

# Spec-to-Mapping Skill

Generate a source→target mapping document from inputs that exist *before* a mapper is written: a spec, a sample payload, and the latest UDM target model. Each field mapping carries a confidence percentage and a rationale, so a human reviewer can focus their attention on the weak proposals.

## When to Use

This is the **inverse** of `integration-mapping`:

| | integration-mapping | **spec-to-mapping** |
|---|---|---|
| Input | Existing C#/Mapster/JSONATA mapper code | Spec + payload + UDM target |
| Output | Documents what the mapper *does* | Proposes what the mapper *should do* |
| Confidence | N/A (truth is in code) | Per-field % (mapping is a guess until reviewed) |

Use this skill when:
- A new integration is being scoped and only the spec/payload exist
- A payload sample arrived from a third party and you need a first-cut mapping
- You want a starting point for a developer to refine into actual mapper code
- You're estimating mapping coverage for a feasibility report

Do **not** use this skill when an actual mapper already exists — switch to `integration-mapping` instead.

## Inputs

The skill accepts any combination of these. More inputs → higher confidence:

| Input | Form | Notes |
|---|---|---|
| **Source spec** | OpenAPI (.yaml/.json), JSON Schema, XSD | Field names, types, required flags, descriptions |
| **Source payload** | JSON file, XML/STAR BOD | Real values reveal patterns (dates, GUIDs, enums) |
| **UDM target model** | Pulled at runtime from `Core.UnifiedDataModel` package | The "latest" target — see `references/udm-pull.md` |
| **Target hint** (optional) | e.g., "map to Enquiry v1.5" | Narrows the target surface |

If the user provides only one of spec/payload, proceed but flag it: confidence ceilings drop ~15% without payload values, and ~20% without a typed spec.

## Workflow

### Step 1 — Pull the latest UDM target model (haiku)

```
Goal: get the canonical target schema so mapping isn't against stale field names.
```

Delegate to a **haiku** subagent with this fallback chain (try in order, stop at first success):

1. **Invoke the `udm-enquiry-model` skill** if available in the session — it returns a pinned, versioned tree.
2. **Read `Core.UnifiedDataModel` directly:** locate the package in the workspace (typically under `core-master-data/`, `packages/`, or referenced in any `*.csproj`). Find the entity class file (e.g., `Enquiry.cs`), recurse C# class properties, emit one entry per public property: `path : type : required : description`.
3. **Ask the user for a UDM reference path** if neither of the above resolves — never proceed against a guessed UDM shape.

Pin the version (assembly version, package manifest version, or directory name) and put it in the output header.

If the user did not specify a target entity, **ask** via `AskUserQuestion` — UDM has many (Enquiry, Vehicle, Customer, etc.). Don't guess.

**Save the emitted target tree as the single source of truth** — Step 3 will validate against it.

### Step 2 — Parse the inputs (haiku, parallel)

Spawn one haiku subagent per input file. Each emits a flat field tree:

```yaml
- path: customer.firstName       # dotted path or XPath
  type: string                   # from spec; or inferred from payload value
  required: true                 # from spec; null if payload-only
  sample_value: "Sarah"          # if payload-derived
  description: "Customer's given name"   # from spec; null otherwise
```

Why haiku? Parsing structured documents into flat trees is mechanical — sonnet's reasoning is wasted on it.

### Step 3 — Map fields (sonnet)

A single sonnet pass takes the source field tree + UDM target tree and proposes mappings.

For each source field, sonnet emits:

```yaml
source_path: customer.firstName
source_type: string
source_cardinality: single        # single | array
target_path: lead.customer.contactDetails.firstName
target_type: string
target_cardinality: single
transform: Direct
confidence: 95
rationale: "Exact name match, identical type, sample value 'Sarah' fits string."
alternatives: []
```

**Confidence rubric** is in `references/confidence-scoring.md` — sonnet must read it before scoring.

**Hard validation rules** (enforce before emitting any mapping):
- `target_path` MUST appear verbatim in the UDM target tree from Step 1. If it doesn't, the mapping is invalid — drop it and add the source field to "Unmapped source fields" with reason `"No matching UDM target"`. This is the guard against fabricated paths.
- When source and target cardinality differ (single↔array), set transform to `Flatten`, `WrapArray`, or `IndexN` and lower confidence by 10–15 (cardinality mismatches are a frequent source of bugs).
- When the source has a 1-to-many structure (e.g., `vehicles[]`) but the target is single-valued, do NOT silently pick `[0]` — emit the mapping with confidence ≤ 60 and add an explicit open question to §8.

Output two extra lists:
- **Unmapped source fields** — source had no plausible target
- **Unmapped UDM target fields** — required UDM fields with no source candidate (these are the dangerous gaps)

### Step 4 — Re-examine low-confidence fields (opus, conditional)

Only triggered when ≥1 mapping has confidence < 70%.

Spawn an **opus** subagent with just:
- The low-confidence proposals
- The full UDM target tree (for alternative searching)
- The source payload values

Opus reconsiders each weak mapping, can:
- Promote confidence with new evidence
- Swap to a better target
- Flag as truly unmappable (move to "Unmapped" with reasoning)

This pattern keeps Opus cost bounded — typical runs touch 0–5 fields, not the full payload.

### Step 5 — Render output

Ask the user via `AskUserQuestion` which formats they want (the answer can be multiple):
- **Markdown** (default, in-conversation) — uses `assets/template.md`
- **Excel** — delegates to the `xlsx` skill, layout in `assets/output-formats.md`
- **Word** — delegates to the `docx` skill, layout in `assets/output-formats.md`
- **Requirement Contract** — populates `templates/requirement-contract-template.md`; maps skill
  output sections as follows:
  - §Interfaces ← field mappings table (inbound message shape from source spec)
  - §Error Handling ← open questions for the integration owner (error/rejection patterns)
  - §Integration Points ← master data lookups needed + unmapped UDM target fields
  Writes to `planning/<ticket-id>/contracts/<integration-name>.md`.
  Auto-selected when invoked from `/plan` for integration tickets.

Skip the question if the user already specified a format in their request.

## Output Structure

The Markdown template (`assets/template.md`) has these sections — fill every one:

1. **Header** — source/target identifiers, UDM version, input file paths, generation timestamp
2. **Confidence summary** — average %, distribution histogram (≥80 / 60–79 / 40–59 / <40), count needing review
3. **Field mappings table** — every proposed mapping with confidence + rationale
4. **Low-confidence review queue** — fields <70% sorted by confidence, alternatives listed
5. **Unmapped source fields** — source had no target (with likely reason: deprecated, source-specific, etc.)
6. **Unmapped UDM target fields** — required UDM fields with no source (the gaps)
7. **Master data lookups needed** — where source enums likely map to UDM IDs
8. **Open questions for the integration owner** — the things a human must answer before implementation

Section 4 and 6 are the most valuable. A reviewer skimming a 200-field mapping wants to know: *what should I look at first?* That's section 4. *What's missing?* That's section 6.

## Important Rules

- **Never invent UDM fields.** If a target path isn't in the pulled model, the mapping is invalid — emit an unmapped-source entry instead.
- **Confidence reflects evidence, not effort.** A field you spent 5 minutes on can still be 40% if the evidence is thin. Don't inflate to look thorough.
- **One source field → at most one target.** If a source field could feed multiple targets, pick the best and list the others under `alternatives` — don't double-map.
- **Show your reasoning.** Every mapping must have a `rationale` line. "Direct match" is fine for 95%+ scores; lower scores need real explanation.
- **Pin the UDM version** in the output header. UDM evolves; a mapping document without a version is unreviewable in 6 months.
- **Read the rubric.** `references/confidence-scoring.md` exists so confidence numbers are comparable across runs and people. Don't free-style.

## Related Skills

- `udm-enquiry-model` — invoked in Step 1 to pull UDM
- `integration-mapping` — use instead when a mapper already exists
- `xlsx` / `docx` — invoked in Step 5 for non-markdown output
- `confidence-gate` — orthogonal: that one self-assesses *Claude's confidence in the task*; this one scores *each field mapping*

## Quick example

```
User: "Here's a Genesis dealer payload (genesis-sample.json) and the OpenAPI
       (genesis-spec.yaml). Draft a mapping to UDM Enquiry."

Steps:
1. Haiku: pull UDM Enquiry v1.5 model
2. Haiku ×2 (parallel): parse genesis-spec.yaml + genesis-sample.json
3. Sonnet: map fields, score confidence
4. Opus (only if any <70%): re-examine the weak ones
5. Render markdown using assets/template.md

Output: planning/genesis-enquiry-mapping.md with:
- 47 mappings, avg 82% confidence
- 6 fields flagged for review (52–68%)
- 3 unmapped UDM required fields → 3 open questions
```
