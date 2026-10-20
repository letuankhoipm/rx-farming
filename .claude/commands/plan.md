---
description: Plan and analyze a ticket - gather requirements, search context, verify bugs, create analysis or technical design
argument-hint: <ticket-id> [--verbose] [--analysis-only] [--skip-confluence] [--model <cheap|mid|top>] [--no-verify-bug] [--sequential] [--council] [--debate] [--help]
allowed-tools: Bash(git:*), Bash(dotnet format:*), Bash(npm run lint:*), Bash(mkdir:*), Bash(node:*), Bash(acli:*), AskUserQuestion
---

# Plan Ticket

Plan and analyze a JIRA ticket by gathering all relevant information, searching for context, and creating either an analysis or full technical design based on task complexity.

**For Bug/Story Defect tickets**: Automatically verifies the bug exists before planning.

## Usage

```bash
/plan PROJ-3276                  # Full planning workflow
/plan PROJ-3276 --analysis-only  # Create only analysis.md
/plan PROJ-3276 --skip-confluence # Skip Confluence search
/plan PROJ-3276 --model haiku    # Override model for all phases
/plan PROJ-3276 --no-verify-bug  # Skip bug verification
/plan PROJ-3276 --sequential     # Disable parallel agents
/plan PROJ-3276 --verbose        # Detailed output
/plan --help                     # Show help documentation
```

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display this help documentation |
| `--verbose` | Show detailed progress and search results |
| `--analysis-only` | Only create analysis.md, skip technical design |
| `--skip-confluence` | Skip Confluence search (faster, local only) |
| `--force` | Overwrite existing planning documents |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) for all phases |
| `--no-verify-bug` | Skip bug verification even for Bug/Defect tickets |
| `--sequential` | Disable parallel agent execution (run phases sequentially) |

## Model Routing

Each phase uses the most cost-effective model for its task complexity:

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phase 1+2: Context Gathering | haiku (x3 parallel) | Simple data retrieval and search |
| Phase 3: Bug Verification | opus | Deep reasoning, code tracing (Bug/Defect only) |
| Phase 4: Analyze Requirements | sonnet | Analysis and classification |
| Phase 5: Create Documents | sonnet | Technical writing |

**Model selection priority:**
1. `--model` flag (highest priority, overrides all phases)
2. `vloop.json` > `modelRouting.commandOverrides.plan.phases.<phase>`
3. `vloop.json` > `modelRouting.commandOverrides.plan.default`
4. `vloop.json` > `modelRouting.defaultModel`
5. Fall back to `sonnet`

**All phases run as subagents** with explicit `model` parameter for automatic cost optimization.
The main conversation only orchestrates agent calls and presents results to user.

```
Agent tool call:
  model: "haiku"   # or "opus" / "sonnet"
  subagent_type: "general-purpose"
  prompt: "..."
```

## Safety Guard Active

> **MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

**Confirm per the [Safety Guard confirmation channels](../SAFETY-GUARD.md#confirmation-channel--cheapest-first):** routine edits go through Claude Code's own permission prompt (no extra confirmation block); batch or partial approvals use one `AskUserQuestion` tick-list; anything destructive or irreversible is spelled out in plain language first.

**Protected Actions (Require Confirmation):**
- Creating `planning/<ticket-id>/` directory
- Creating `analysis.md`
- Creating `requirements.md`
- Creating `research.md`
- Creating `contracts/<api-name>.md`
- Creating `technical-design.md`
- Creating `tasks.md`
- Overwriting existing planning documents
- Moving the ticket to In Progress (Phase 2b asks with `AskUserQuestion`)

**Allowed without confirmation:**
- Fetching JIRA ticket information
- Searching Confluence/codebase for context
- Bug verification (read-only analysis)
- Analyzing requirements (output to chat)
- Providing recommendations in conversation

**Output Location**: `planning/<ticket-id>/` directory in workspace root.

## Phase 0: Confidence Gate (MANDATORY)

Before any action phase: read `skills/confidence-gate/SKILL.md`, state a confidence score (1-10), then pick the execution strategy per `skills/smart-routing/SKILL.md` — 1-4 stop and list the missing data; 5-6 break into smaller validated steps; 9-10 mechanical → delegate to `scout` (haiku). Do not start Phase 1 without stating the score.

**Council escalation (`--council`):** for a high-stakes or multi-faceted decision — or a high-but-contested gate — convene a multi-lens council before acting per `skills/council/SKILL.md` (independent expert positions → neutral synthesis preserving dissent). Add `--debate` for one bounded cross-examination round.

## Task Classification

Before creating documents, classify the task:

| Type | Criteria | Output |
|------|----------|--------|
| **Simple** | Bug fix, config change, minor update | `analysis.md` + `requirements.md` + `tasks.md` |
| **Medium** | New endpoint, refactoring, integration | + `technical-design.md` |
| **Complex** | New service, architecture change, multi-repo | + diagrams |

> `research.md` and `contracts/` are conditional regardless of class (see artifact rules in Phase 5).

For **Spike** tickets (research/investigation), use `templates/spike-template.md` instead of analysis/design documents.

## Workflow

### Phase 1+2: Parallel Context Gathering

**When `parallelAgents` feature is enabled** (default), spawn 3 agents simultaneously in a single message with multiple Agent tool calls:

**Agent 1: JIRA Ticket Fetcher** (`scout` — pinned haiku)
```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Fetch complete ticket information for <TICKET-ID>.

    **If `vloop.json > tracker.commands.fetch` is set, run it (`${id}` = <TICKET-ID>) — works for any tracker tool. Otherwise resolve `vloop.json > tracker.type` and use the matching fetch below:**

    - `jira` (preferred CLI, fallback MCP):
      1. acli jira workitem view <TICKET-ID> --json --fields "$FIELDS"
      2. acli jira workitem comment view <TICKET-ID> 2>/dev/null | tail -80
      3. acli jira workitem search --jql "issue in linkedIssues(<TICKET-ID>)" --json | head -100
      `$FIELDS` = `key,issuetype,summary,status,assignee,priority,description,labels` plus
      `vloop.json > tracker.fields.acceptanceCriteria` when set. **Acceptance criteria usually
      live in a custom field, and acli's default field set excludes it** — without that entry
      the AC never reaches you. If the field is unset AND the description carries no criteria,
      say so explicitly in your digest rather than reporting "no acceptance criteria".
      Fallback if acli fails (do NOT silence stderr — a bad flag must surface):
      mcp__atlassian__getJiraIssue { issueIdOrKey: "<TICKET-ID>" }, read comments + linked tickets from response.
    - `github`: gh issue view <TICKET-ID> --json title,body,labels,comments
    - `azure-devops`: az boards work-item show --id <TICKET-ID>
    - `linear`: Linear MCP — fetch issue by id <TICKET-ID>
    - `none` (default): Read planning/<TICKET-ID>/brief.md as the ticket.
      If that file is missing, create it from this 5-line skeleton and proceed:
        Title: <one line>
        Why: <reason / business context>
        What: <scope of work>
        Acceptance criteria: <bullet list>
        Links: <related tickets or docs>

    Extract: type, title, description, acceptance criteria, status, priority,
    linked_tickets with relationship type, epic summary, comments summary.

    Return structured output with:
    - ticket_type (Bug / Story / Task / Spike / Story Defect)
    - title, description, acceptance_criteria
    - linked_tickets with relationship type
    - epic summary
    - comments summary
```

**Agent 2: Codebase Search** (model: haiku)
```
Agent tool call:
  model: "haiku"
  subagent_type: "explore"
  prompt: |
    Search the workspace for context relevant to ticket <TICKET-ID>:
    1. Look for CLAUDE.md in relevant projects
    2. Check README.md for project overview
    3. Search for files mentioned in ticket description using Glob/Grep
    4. Look for similar implementations in codebase
    5. Check planning/ for related technical designs
    6. Identify project type (.sln = .NET, package.json = Node.js)

    Return: project_type, relevant_files with paths, existing_patterns, related_designs
```

**Agent 3: Confluence Search** (`scout` — pinned haiku) -- skip if `--skip-confluence`
```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Search Confluence for context related to ticket <TICKET-ID>.

    **Tool selection.** acli has no Confluence search command (only `page view`), so unlike
    Jira there is no CLI-first path here — search goes through MCP:

    1. mcp__atlassian__searchConfluenceUsingCql with keywords from ticket
    2. mcp__atlassian__getConfluencePage for top results
       (or `acli confluence page view <page-id> --json` once you have an id)

    Try Option A first. If `acli` is not installed or returns error, use Option B.

    Search for: architecture documents, technical specifications, runbooks, API documentation.

    Return: confluence_pages with titles and key points
```

**When `--sequential` is used**, run these one at a time in order.

#### Synthesis Barrier (fan-out → join)

The three scouts above are the fan-out; this is the **mandatory join**. Reduce their three returns into a **single Context Digest** with the fixed schema below. Downstream phases (3, 4, 5) read **only** this digest — never a scout's raw output. This is the barrier: **do not start Phase 3 until the digest exists.**

```
## Context Digest — <TICKET-ID>
### Ticket (Agent 1)
- type / title / status / priority:
- acceptance_criteria: <bullets>
- linked_tickets: <id (relationship)>
- comments_summary:
### Codebase (Agent 2)
- project_type:
- relevant_files: <path — why relevant>
- existing_patterns:
- related_designs:
### Confluence (Agent 3, or "skipped")
- pages: <title — key point>
### Conflicts & Gaps
- <contradiction between sources, verbatim — OR a fact no source could supply → mark [NEEDS CLARIFICATION]>
```

**Reduction rules** (mechanical, not interpretive):
- **Bound**: digest ≤ ~1.5k tokens. If a scout returned a raw dump, summarise it into its slot — never paste it through.
- **Missing slot**: a scout that failed or found nothing → write "none found" in its slot and continue; do not block on it.
- **Conflicts surfaced, not resolved**: when two sources disagree, record both in *Conflicts & Gaps* — the digest never silently picks a winner. Facts no source supplied become `[NEEDS CLARIFICATION]` and flow into `requirements.md` in Phase 5 (then `/clarify` resolves them).

### Phase 2b: Start the Ticket (ask first)

Skip when the tracker is `none` or the digest's status is already past not-started (anything other than
`tracker.transitions.startFrom`, or — unset — a To Do-category status such as Open / To Do / Backlog).
Otherwise ask with one `AskUserQuestion` (single select):

- question: `Move <TICKET-ID> from "<current status>" to "<target>"?` — `<target>` = `tracker.transitions.start`, else `In Progress`
- options: `Yes, move to <target>` · `No, keep "<current status>"`

On **Yes**, run (locate the script as `/implement` Phase 2 does):
```bash
node "<plugin-root>/scripts/tracker-start.mjs" <TICKET-ID> --status "<target>"
```
Show its one line (`transitioned` / `skip` / `failed — …`) and **continue planning whatever it says**. On **No**, move nothing.

### Phase 3: Bug Verification (Conditional)

> **Model**: opus (requires deep reasoning and code tracing)
> **Condition**: Only when ticket type is "Bug" or "Story Defect" AND `--no-verify-bug` is NOT set AND `features.bugVerification` is true

**Purpose**: Verify that the reported bug actually exists before investing time in planning.

**Agent: Bug Verifier** (`deep-analyst` — pinned opus)
```
Agent tool call:
  subagent_type: "deep-analyst"   # pinned opus
  prompt: |
    You are a senior debugging specialist. Verify whether the bug described in
    ticket <TICKET-ID> actually exists in the current codebase.

    ## Ticket Information
    <inject the Context Digest from the Synthesis Barrier — not raw scout output>

    ## Verification Steps

    1. **Understand the Bug Report**
       - Parse reproduction steps from ticket description
       - Identify expected vs actual behavior
       - Note the affected component/endpoint/flow

    2. **Locate the Allegedly Buggy Code**
       - Search codebase for the specific class/method/endpoint
       - Read the implementation of the reported buggy behavior
       - Trace the data flow from input to output

    3. **Analyze the Code Path**
       - Follow execution flow step by step
       - Check conditional logic, error handling, edge cases
       - Look for the specific condition that would cause the bug
       - Check if null checks, validation, or mapping is missing

    4. **Check Recent Changes**
       - git log --oneline -20 -- <affected-files>
       - Check if recent commits introduced or fixed the bug
       - Look for related PRs

    5. **Check Related Code**
       - Look for similar patterns elsewhere that work correctly
       - Check if the bug is in a dependency or upstream service
       - Verify configuration/environment factors

    6. **Render Verdict**
       Return:
       - verdict: CONFIRMED BUG / NOT A BUG / NEEDS MORE INFO
       - confidence: High / Medium / Low
       - root_cause: description (if confirmed)
       - evidence: file:line references
       - impact_scope: which users/flows affected
       - suggested_fix: brief approach (if confirmed)
```

**Decision Point After Verification:**

```markdown
## Bug Verification Result: <TICKET-ID>

| Field | Value |
|-------|-------|
| Verdict | CONFIRMED BUG / NOT A BUG / NEEDS MORE INFO |
| Confidence | High / Medium / Low |
| Root Cause | <description> |
| Evidence | <file:line references> |
```

**If CONFIRMED BUG:** Proceed with planning. Include verification evidence in analysis.md.

**If NOT A BUG:** Ask user:
1. Proceed with planning anyway (override)
2. Stop and update JIRA ticket with findings
3. Investigate further

**If NEEDS MORE INFO:** Ask user:
1. Proceed with documented assumptions
2. Stop and request clarification from reporter
3. Investigate specific areas

### Phase 4: Analyze Requirements

> **Runs as**: sonnet subagent (automatic model routing)

**Agent: Requirements Analyzer** (model: sonnet)
```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    You are a senior business analyst. Analyze the requirements for ticket <TICKET-ID>.

    ## Context (from Phase 1-3)
    <inject the Context Digest from the Synthesis Barrier + bug verification result (if Phase 3 ran)>

    ## Analysis Tasks

    1. **Extract Requirements**
       - Parse explicit requirements from ticket description
       - Infer implicit requirements from context
       - Break down acceptance criteria into testable items

    2. **Define Scope**
       - IN scope: What will be done
       - OUT of scope: What won't be done

    3. **Assess Complexity**
       | Factor | Level | Notes |
       |--------|-------|-------|
       | Technical complexity | Low/Medium/High | |
       | Integration points | Count | List APIs/services |
       | Data model changes | Yes/No | Impact |
       | Breaking changes | Yes/No | Risk |

    4. **Map Dependencies**
       - Upstream: What we need from others
       - Downstream: What depends on our work

    5. **Identify Risks**
       | Risk | Probability | Impact | Mitigation |
       |------|-------------|--------|------------|

    6. **Classify Task** (Simple / Medium / Complex)
       - Simple: Bug fix, config change → analysis.md only
       - Medium: New endpoint, refactoring → analysis.md + technical-design.md
       - Complex: New service, architecture change → full documentation

    Return structured analysis with all sections above.
```

### Phase 5: Create Planning Files

> **Runs as**: sonnet subagent (automatic model routing)

**Artifact set** — generate in the order below; each artifact is a separate subagent call so failures are isolated.

**Agent: Document Creator** (model: sonnet)
```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    You are a technical writer. Create planning documents for ticket <TICKET-ID>.

    ## Context
    <inject: Phase 4 analysis results + the Context Digest + bug verification result (if any)>

    ## Task Classification Result
    <inject: Simple / Medium / Complex from Phase 4>

    ## Instructions

    1. Create directory: `mkdir -p planning/<ticket-id>`

    2. **Always create** `planning/<ticket-id>/analysis.md`
       Template: templates/analysis-template.md
       Sections: context / problem statement / impact / scope / risks.
       Requirements do NOT live here — they go in requirements.md.
       Include Bug Verification verdict + evidence if applicable.

    3. **Always create** `planning/<ticket-id>/requirements.md`
       Template: templates/requirements-template.md
       Use FR-###/NFR-###/SC-### numbering. Include acceptance criteria.
       Mark any item whose answer is unknown as [NEEDS CLARIFICATION].

    4. **Conditionally create** `planning/<ticket-id>/research.md`
       Template: templates/research-template.md
       Create ONLY IF requirements.md contains [NEEDS CLARIFICATION] markers
       OR Phase 4 identified technical unknowns.
       Populate an "Unresolved" section for each open question.

    5. **Conditionally create** a contract artifact:

       **Case A — FE↔BE API surface** (ticket spans FE+BE or defines/changes an API):
       `planning/<ticket-id>/contracts/<api-name>.md`
       Template: `templates/contract-template.md`
       This is the binding FE↔BE agreement; status must reach AGREED before
       technical-design finalizes.

       **Case B — Integration ticket** (inbound external feed, outbound to OEM/partner service,
       or cross-system data exchange — detected by: SOAP/XML/Adapter/Integration in title or
       description, external system referenced in linked tickets, or
       `vloop.json > domain.integrationType` set):
       `planning/<ticket-id>/contracts/<integration-name>.md`
       Template: `templates/requirement-contract-template.md`
       Covers §Interfaces (inbound + outbound), §Error Handling (taxonomy + rejection flow +
       message shapes), §Integration Points (downstream services + data flow + master data gaps).

       **Skill-wiring decision table** (run after contract is DRAFT, before design finalizes):

       | Condition | Invoke |
       |-----------|--------|
       | No mapper found (glob: `**/*Mapper*.cs`, `**/*mapper*.ts`, `**/*.jsonata`) | `spec-to-mapping` |
       | Mapper found | `integration-mapping` |

       Status lifecycle for both cases: DRAFT → AGREED → LOCKED
       LOCKED = breaking changes require both parties to sign off and bump the version.

    6. **For Medium/Complex tasks**, create `planning/<ticket-id>/technical-design.md`
       Template: templates/technical-design-template.md
       Sections: overview / architecture (Mermaid diagram) / implementation plan
       ("Files to Create/Modify" table) / testing strategy / open questions.
       For Simple tasks, skip and note in analysis.md:
       "## Technical Design\nNot required — straightforward implementation."

    7. **Always create last** `planning/<ticket-id>/tasks.md`
       Template: templates/tasks-template.md
       Source: technical-design.md "Files to Create/Modify" table (Medium/Complex)
             OR analysis.md scope section (Simple).
       Each task MUST follow this exact line format:
         `- [ ] T001 [P] <one concrete action> (files: <paths>)`
       [P] only when a task touches files disjoint from every other [P] task in
       its phase (safe to run in parallel). Organise into phases:
       Setup / Core / Tests / Polish. Add a Dependencies section for non-obvious
       blocking relationships (e.g. "T004 blocks T006").
       tasks.md is the execution contract for /implement — every task must name
       concrete file paths.

    IMPORTANT: Present file list and content preview to user BEFORE creating files.
    Wait for explicit user confirmation before writing any files.
```

### Phase 6: Git Compliance

Before committing, ensure format compliance:

**For .NET Projects:**
```bash
dotnet format --verify-no-changes --verbosity diagnostic
```

**For Node.js Projects:**
```bash
npm run lint
```

**Commit Planning Documents:**
```bash
git add planning/<ticket-id>/
git commit -m "docs(<ticket-id>): add planning and analysis

Ticket: <ticket-id>"
```

### Phase 7: Output Summary

```markdown
## Plan Complete: <TICKET-ID>

### Summary
- Requirements: X identified
- Complexity: S/M/L/XL
- Risks: X identified
- Dependencies: X mapped

### Bug Verification (if applicable)
- Verdict: CONFIRMED BUG / NOT A BUG / N/A
- Confidence: High / Medium / Low

### Artifacts Created
- `planning/<ticket-id>/analysis.md` — always
- `planning/<ticket-id>/requirements.md` — always
- `planning/<ticket-id>/research.md` — if [NEEDS CLARIFICATION] or technical unknowns
- `planning/<ticket-id>/contracts/<api-name>.md` — if FE↔BE or API surface change
- `planning/<ticket-id>/technical-design.md` — Medium/Complex
- `planning/<ticket-id>/tasks.md` — always, generated last

**Gate before `/implement`**: `research.md` Unresolved section must be empty and all `contracts/` must be status AGREED. If `[NEEDS CLARIFICATION]` markers remain, run `/clarify <ticket-id>` to resolve them interactively; then run `/analyze <ticket-id>` to confirm requirements↔design↔tasks are consistent before implementing.

### Model Usage
| Phase | Model | Purpose |
|-------|-------|---------|
| Context Gathering (3 parallel) | haiku x3 | JIRA + codebase + Confluence |
| Bug Verification | opus | Code tracing (if applicable) |
| Analysis | sonnet | Requirements analysis |
| Document Creation | sonnet | Technical writing |

### Performance
- Parallel agents used: Yes/No
- Bug verified: Yes/No/Skipped

### Ready for Implementation
- [ ] All requirements clear
- [ ] Dependencies resolved
- [ ] Design reviewed (if applicable)

Next: Run `/implement <ticket-id>` to start implementation
```

## Error Recovery

### Ticket Not Found

```markdown
## Ticket Not Found

Cannot find ticket: <ticket-id>

### Actions
1. For `jira`: verify ticket exists in your Jira project, check MCP Atlassian connection
2. For `github`: verify issue number with `gh issue view <id>`
3. For `azure-devops`: verify work item id with `az boards work-item show --id <id>`
4. For `none`: create `planning/<ticket-id>/brief.md` manually and re-run
5. Try with a known ticket: `/plan PROJ-1234`
```

### Tracker Not Connected

```markdown
## Tracker Connection Error

The configured tracker (`vloop.json > tracker.type`) is unavailable.

### Setup by tracker type
- `jira`: configure mcp.json with Atlassian server, enable in settings.local.json, authenticate via browser prompt. See: [docs/INSTALLATION.md](../docs/INSTALLATION.md#mcp-atlassian-setup)
- `github`: run `gh auth login` and verify with `gh auth status`
- `azure-devops`: run `az login` and set `az devops configure --defaults organization=<url>`
- `linear`: configure Linear MCP credentials in mcp.json
- `none`: create `planning/<ticket-id>/brief.md` manually
```

### Planning Folder Already Exists

```markdown
## Planning Folder Exists

Location: planning/<ticket-id>/

### Options
1. View existing: `Read: planning/<ticket-id>/analysis.md`
2. Overwrite: `/plan <ticket-id> --force`
3. Update manually
```

### Bug Verification Inconclusive

```markdown
## Bug Verification Inconclusive

Could not definitively verify or disprove the bug.

### Possible Reasons
- Bug may be in external service/dependency
- Requires specific environment/data to reproduce
- Code path is too complex for static analysis

### Options
1. Proceed with planning (document assumptions)
2. Request more reproduction details
3. Create spike ticket for investigation
```

## Integration

- Uses **project-discovery** skill to find context
- Outputs spec-kit (`analysis.md`, `requirements.md`, `technical-design.md`, `tasks.md`, and conditionals) for **implement** command
- Creates artifacts in **planning/<ticket-id>/** directory
- Bug verification results feed into **analysis.md**
