---
name: udm-enquiry-model
description: "Answer questions about the Keyloop UDM Enquiry model. Auto-invoked when working with UDM types, Enquiry model fields, Core.UnifiedDataModel package, targetEntityVersion, schema versions, or field existence checks."
allowed-tools: Read Grep Glob Bash
---

# UDM Enquiry Model Skill

Provide authoritative answers about the Keyloop UDM (Unified Data Model) Enquiry model —
field existence, types, nested object locations, versioning, and extensions — without
requiring file searches on every invocation.

## When to Use

Automatically invoked when:
- Checking whether a field exists in the Enquiry model ("Does enquiry have a campaignId?")
- Locating a field within the nested model hierarchy ("Where is heatLevelId?")
- Asking about field types or nullability ("What type is vehiclesOfInterest?")
- Asking about UDM version differences across repos ("Which version does the SDK use?")
- Understanding UDM versioning rules ("How does targetEntityVersion work?")
- Checking extension namespaces ("Are there BMW-specific Enquiry extensions?")
- Mapping source system fields to UDM Enquiry target fields

## Workflow

### Step 1: Classify the Question

Identify which question category applies:

| Category | Examples | Go to |
|----------|----------|-------|
| Field existence | "Does X exist?", "Is there a campaignId?" | Step 2 — REFERENCE.md |
| Field location | "Where is heatLevelId?", "Which object holds email?" | Step 2 — REFERENCE.md |
| Field type | "What type is vehiclesOfInterest?", "Is X nullable?" | Step 2 — REFERENCE.md |
| Versioning — repo | "What UDM version does the SDK use?" | Step 3 — file lookup |
| Versioning — rules | "How does targetEntityVersion work?", "What is additive-first?" | Step 2 — REFERENCE.md |
| Extensions | "Are there GB-specific extensions?", "BMW extensions?" | Step 2 — REFERENCE.md |

Use a **haiku** subagent for Step 1 — it only needs to classify the question text.

### Step 2: Answer from REFERENCE.md

For field existence, location, type, versioning rules, and extensions — answer directly
from the catalog in REFERENCE.md. **No file reading required.**

Use a **sonnet** subagent to look up and compose the answer:

```
For field questions:
1. Scan the top-level Enquiry field list → check if field exists at root
2. If not found at root → scan nested types (Lead, Source, Attribution, etc.)
3. Report: exists / does not exist, location path, type, nullable

For path questions:
1. Build dotted path from REFERENCE.md hierarchy
   e.g. enquiry.lead.attribution.campaignId (string, nullable)

For type questions:
1. Look up the field in the relevant type table
2. Report C# type, JSON key, nullable indicator
```

### Step 3: Version Lookup (only when repo-specific version is needed)

If the question asks which UDM version a specific repository uses:

1. First check the cross-repo version table in REFERENCE.md — it covers all local repos.
2. If the repo is not in the table, read its `Directory.Packages.props`:
   ```bash
   grep -r "Core.UnifiedDataModel" <repo-path>/Directory.Packages.props
   ```
3. Return the version number.

Use a **haiku** subagent for this — it's a simple file grep.

### Step 4: Format Answer

Compose a clear, direct answer:

- For field existence: state yes/no, the full dotted path, type, and nullable
- For versioning: state the version, what repo/component it applies to, and the versioning rule
- For nested types: show the type hierarchy as a tree or dotted path
- For extensions: list the namespace and what fields it adds

## Model Routing

| Phase | Model | Rationale |
|-------|-------|-----------|
| Step 1: Classify question | haiku | Simple text classification |
| Step 2: Look up in REFERENCE.md | sonnet | Structured lookup + answer composition |
| Step 3: Version file lookup | haiku | Simple grep |
| Step 4: Format answer | sonnet | Clear explanatory output |

## Usage Examples

### Field existence check
```
User: "Does the Enquiry model have a campaignId field?"

Action: Step 2 → scan REFERENCE.md AttributionEmbeddedType table
Answer: Yes. Path: enquiry.lead.attribution.campaignId (string, nullable)
```

### Field location
```
User: "Where is heatLevelId in the UDM Enquiry model?"

Action: Step 2 → find in LeadEmbeddedType
Answer: enquiry.lead.heatLevelId (string, nullable)
         Also: enquiry.lead.sourceHeatLevelId (string, nullable) — source system's original value
```

### Version lookup
```
User: "What version of Core.UnifiedDataModel does the enquiry SDK use?"

Action: Step 2 → check version table in REFERENCE.md
Answer: lead_management_keyloopleads-enquiry-service-sdk uses Core.UnifiedDataModel 13.0.0
```

### Versioning rules
```
User: "How does UDM versioning work?"

Action: Step 2 → read versioning rules section in REFERENCE.md
Answer: [summarize additive-first, MAJOR.MINOR rules from REFERENCE.md]
```

## Important Rules

- **Answer from REFERENCE.md first** — avoid file reads for common questions
- **Distinguish write vs read models** — `PostEnquiry`/`*EmbeddedType` are write models;
  `Enquiry` (GET response) adds system fields like `created`, `lastModified`, `isDeleted`
- **Note source fields** — many fields have a `source*` counterpart (e.g. `heatLevelId` +
  `sourceHeatLevelId`); the source variant stores the originating system's raw value
- **Never modify UDM code** — this skill is read-only reference; never change mapper or model files
- **Flag stale catalog** — if `Directory.Packages.props` shows a newer UDM version than v13.0.0,
  note that REFERENCE.md may be outdated and recommend checking the NSwag-generated client
  at `lead_management_keyloopleads-enquiry-service-sdk/src/PlatformClients/obj/KeyloopLeadsEnquiryClient.g.cs`
