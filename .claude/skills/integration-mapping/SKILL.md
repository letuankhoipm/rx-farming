---
name: integration-mapping
description: "Keyloop UDM only: analyze, document or compare existing mapper logic (Mapster, JSONATA, STAR BOD, ADF) between a third-party payload and the Keyloop Unified Data Model. For a spec with no mapper yet use spec-to-mapping."
allowed-tools: Read Grep Glob Bash Edit Write Agent AskUserQuestion
---

# Integration Mapping Skill

Understand, analyze, and document data mapping logic across all integration services in the workspace, regardless of source format or mapping framework.

## When to Use

Automatically invoked when:
- Understanding how data maps between source systems and the Keyloop platform
- Analyzing mapper files (static mappers, AutoMapper, Mapster, JSONATA, XML/STAR BODs)
- Comparing mapping patterns across different services
- Documenting field-level source-to-target transformations
- Investigating missing or incorrect field mappings
- Generating mapping documentation (markdown, xlsx, docx)

## Supported Formats & Frameworks

| Format | Framework | Detection Pattern | Services |
|--------|-----------|-------------------|----------|
| JSON | Static C# mappers | `*Mapper.cs` with manual property assignment | AutoTrader UK, BMW, Sales Leads |
| JSON | AutoMapper | `MappingProfile.cs`, `Profile` base class | Lead Hub, Sales Leads |
| JSON | Mapster | `*MappingConfig.cs`, `TypeAdapterConfig` | Genesis UK |
| JSON | Interface mapper | `IActivityMapper` / `ActivityMapper` | Nissan ME |
| JSON | Assembler | `*Assembler.cs` | JLR Lead Adapter |
| JSON/XML | JSONATA | `*.jsonata` files in `mappings/` | DIH Configuration |
| STAR XML | C# + XSD BODs | `ProcessSalesLead`, `UpdateSalesLead` BOD models | EnquiryMax Triggr |
| ADF | Legacy hooks | ADF references in Nissan/Renault handlers | EnquiryMax Triggr |

## Workflow

### Step 1: Detect Context

Identify which repository and mapping framework the user is working with.

**If the user specifies a repo or service** — go directly to that repo.

**If not specified** — detect from the current working directory or ask:

```
Detection rules:
1. Check current directory for *.sln, *.csproj, package.json
2. Search for mapper files: Glob *Mapper*.cs, *MappingProfile*.cs, *.jsonata
3. Match against the repository index in REFERENCE.md
```

Use a **haiku** subagent for detection — it only needs file pattern matching.

### Step 2: Read Mapping Files

Read all mapper files for the identified service. Launch **parallel haiku subagents** for bulk reading when there are multiple mapper files.

**For each mapping framework, read these files:**

| Framework | Files to Read |
|-----------|---------------|
| Static C# | `*Mapper.cs`, related model files (source + target) |
| AutoMapper | `MappingProfile.cs`, `CreateMap<>` configurations |
| Mapster | `*MappingConfig.cs`, `TypeAdapterConfig` setup |
| Interface mapper | `I*Mapper.cs` interface + implementation |
| Assembler | `*Assembler.cs` + endpoint models |
| JSONATA | `*.jsonata` files + `registry.json` + test data (`raw-*.json`, `udm-*.json`) |
| STAR XML | BOD model classes + `DataMappingService.cs` + XSD schemas |

Also read:
- **Master data constants** (enum/ID mappings) if present
- **Extension methods** used by mappers
- **Source and target model classes** for field type information

### Step 3: Analyze Mappings

Use a **sonnet** subagent to analyze the mapping logic and produce a structured output.

For each mapper, extract:

```markdown
## Mapper: {MapperName}

### Overview
- **Source**: {SourceModel} ({SourceSystem})
- **Target**: {TargetModel} ({TargetSystem})
- **Framework**: {Static/AutoMapper/Mapster/JSONATA/etc.}
- **Direction**: Inbound / Outbound / Bidirectional

### Field Mappings
| # | Source Field | Target Field | Transform | Nullable | Notes |
|---|-------------|--------------|-----------|----------|-------|
| 1 | deal.consumer.firstName | enquiry.customerFirstName | Direct | Yes | |
| 2 | deal.vehicle.make | saleableVehicle.makeDescription | Lookup(MasterData) | No | BodyType enum |
| 3 | deal.created | enquiry.receivedDate | DateFormat(ISO→Platform) | No | UTC conversion |

### Business Rules
- {Rule 1: e.g., "If partExchange is null, skip vehicle valuation fields"}
- {Rule 2: e.g., "Finance fields only mapped when deal.hasFinance == true"}

### Master Data Lookups
| Source Value | Target ID | Constant Class |
|--------------|-----------|---------------|
| "Petrol" | 1 | FuelType |
| "Diesel" | 2 | FuelType |

### Unmapped Fields
- Source fields with no target: {list}
- Target fields with no source: {list}
```

### Step 4: Output

Based on what the user needs, produce one or more outputs:

#### Option A: Markdown Summary (default)
Print the analysis directly in the conversation. Best for quick understanding.

#### Option B: Excel Mapping Matrix
Invoke the **xlsx** skill to generate a spreadsheet with:
- Sheet 1: **Field Mapping Matrix** — all source→target field mappings across all mappers
- Sheet 2: **Master Data Lookups** — all constant/enum mappings
- Sheet 3: **Coverage Matrix** — which source fields are mapped vs unmapped per entity

#### Option C: Word Documentation
Invoke the **docx** skill to generate a formal mapping specification document with:
- Title page, table of contents
- Data flow diagram (text-based)
- Field mapping tables per entity
- Business rules section
- Master data appendix

#### Option D: Comparison Report
When comparing mappings across services:
- Side-by-side field mapping comparison
- Pattern differences (framework choice, null handling, error handling)
- Shared vs unique master data lookups

#### Option E: Requirement Contract

Populate `templates/requirement-contract-template.md` from the analysis:
- **§ Interfaces** ← inbound/outbound message shapes detected from mapper source/target models
- **§ Error Handling** ← error handling patterns and rejection flows found in mappers
- **§ Integration Points** ← downstream services inferred from mapper targets + master data lookups

Write to `planning/<ticket-id>/contracts/<integration-name>.md`.
When invoked from `/plan`, this option is auto-selected for integration tickets.

```
Ask user: "Do you want the output as markdown, xlsx, docx, or a Requirement Contract?"
Use AskUserQuestion with options: Markdown, Excel (.xlsx), Word (.docx), Requirement Contract, All
```

## Model Routing

| Phase | Model | Rationale |
|-------|-------|-----------|
| Step 1: Detect context | haiku | Simple file pattern matching |
| Step 2: Read files | haiku (parallel) | Bulk file reading, no analysis needed |
| Step 3: Analyze mappings | sonnet | Business logic understanding, field tracing |
| Step 4a: Markdown output | sonnet | Structured writing |
| Step 4b: xlsx generation | sonnet | Leverage xlsx skill |
| Step 4c: docx generation | sonnet | Leverage docx skill |
| Cross-service comparison | sonnet | Comparative analysis |

## Usage Examples

### Understand a single service's mappings
```
User: "How does AutoTrader UK map deal data to enquiries?"

Actions:
1. Detect: AutoTrader UK repo, static C# mappers
2. Read: DealToPutEnquiryMapper.cs + Deal.cs + Enquiry model
3. Analyze: Extract field mappings, business rules, master data lookups
4. Output: Markdown summary in conversation
```

### Generate mapping documentation
```
User: "Generate an xlsx with all field mappings for Genesis UK"

Actions:
1. Detect: Genesis UK repo, Mapster framework
2. Read: EnquiryMappingConfig.cs + MappingHelpers.cs + models
3. Analyze: Extract Mapster configurations
4. Output: xlsx via xlsx skill with field mapping matrix
```

### Compare mappings across services
```
User: "Compare how AutoTrader UK and BMW map vehicle data"

Actions:
1. Detect: Two repos, different frameworks
2. Read: Vehicle-related mappers from both services (parallel)
3. Analyze: Side-by-side field comparison
4. Output: Comparison table showing shared patterns and differences
```

### Understand DIH JSONATA mappings
```
User: "Show me the WinDrakkar enquiry mapping"

Actions:
1. Detect: DIH Configuration repo, JSONATA
2. Read: mappings/WinDrakkar/Enquiry/*.jsonata + test data
3. Analyze: Parse JSONATA expressions, extract field paths
4. Output: Markdown with source JSON paths → UDM target fields
```

## Important Rules

- **Read before analyzing** — always read the actual mapper files; never guess field mappings from model names alone
- **Include master data** — constant/enum lookups are critical to understanding the full mapping
- **Note null handling** — document which fields are nullable and what happens when source data is missing
- **Preserve direction** — clearly state whether the mapping is inbound (external→platform) or outbound (platform→external)
- **Never modify production code** — this skill is read-only analysis; do not change mapper files
- **Use parallel subagents** — when reading multiple mapper files, launch parallel haiku agents to minimize latency
