---
name: diagram
description: "Auto-invoked whenever any diagram is needed — architecture, data flow, sequence, ER, class, state, Gantt, C4, mindmap, journey, gitgraph. Always produces Mermaid syntax. Also triggers when other skills (docx, plan, implement) need visual representations."
allowed-tools: Read Grep Glob Bash Write Agent AskUserQuestion
---

# Diagram Skill (Mermaid)

Produce clear, well-structured diagrams in **Mermaid syntax**. Output renders in GitHub, Confluence, VSCode, or any Mermaid-compatible tool.

---

## When to Use

| Trigger keywords | Diagram type | Mermaid directive |
|------------------|-------------|-------------------|
| architecture, system design, C4 | C4 Context / Container / Component | `C4Context` / `C4Container` |
| data flow, pipeline, how data moves | Flowchart | `graph LR` or `graph TD` |
| sequence, API call, request/response | Sequence | `sequenceDiagram` |
| class, model, domain, UML | Class | `classDiagram` |
| ER, entity relationship, database, tables | ER | `erDiagram` |
| state, lifecycle, transitions | State | `stateDiagram-v2` |
| timeline, Gantt, sprint, roadmap | Gantt | `gantt` |
| mindmap, brainstorm, topics | Mindmap | `mindmap` |
| user flow, user journey | Journey | `journey` |
| git flow, branching strategy | Gitgraph | `gitGraph` |
| priority, effort matrix, quadrant | Quadrant | `quadrantChart` |

**Cross-skill triggers:** Also invoked when `/plan`, `/implement`, `docx`, or `pptx` need inline diagrams.

---

## Step 0 — Classify: Code-Derived vs. Conceptual

Before anything else, classify the request:

| Type | Definition | Example | Action |
|------|-----------|---------|--------|
| **Code-derived** | Diagram based on actual code, services, or data in this repo | "Diagram the lead data flow" | **Must read source files first** (Step 1) |
| **Conceptual** | Generic pattern, protocol, brainstorm, or user-described concept | "Diagram OAuth2 auth code flow" | **Skip to Step 2** — no files to read |
| **Ticket-derived** | Based on a JIRA ticket or planning doc | "Diagram the architecture from PROJ-42" | **Read planning docs first** (Step 1b) |

**Rule: Never invent component names for code-derived diagrams. Always use real names from source.**

---

## Step 1 — Gather Context (Code-Derived Only)

### 1a. Single-service diagram

Read the relevant files directly (no subagent needed):

```
Read: README.md, CLAUDE.md, key source files (controllers, services, models)
```

### 1b. Ticket-derived diagram

```
Read: planning/<ticket-id>/analysis.md or plan.md
```

### 1c. Multi-service / cross-repo diagram

**Use parallel haiku subagents.** Each subagent reads one service's key files and returns a structured summary.

```
Launch parallel Agent calls (model: haiku):
  Agent 1: "Read app-registry README.md and CLAUDE.md. Return: service name, purpose, key endpoints, dependencies."
  Agent 2: "Read lead-hub README.md and CLAUDE.md. Return: service name, purpose, key endpoints, dependencies."
  Agent 3: "Read sales-leads README.md and CLAUDE.md. Return: service name, purpose, key endpoints, dependencies."
  ...one per service
```

**Why haiku:** These are pure file-reading tasks — no analysis needed. Parallel execution cuts latency from O(n) to O(1).

### 1d. Deep architecture analysis

For complex requests that need understanding across many files (e.g., "trace the full enquiry lifecycle from HTTP ingress to DMS delivery"):

```
Launch single Agent (model: opus):
  "Trace the enquiry lifecycle across the following services: [list].
   For each, identify: entry point, processing logic, output target, queue/async boundaries.
   Return a structured list of: service → input → processing → output → next service."
```

**Why opus:** Cross-service tracing requires deep code comprehension and synthesis across files that may use different patterns (AutoMapper, Mapster, static mappers, JSONATA).

---

## Step 2 — Choose Diagram Type

If the user specified a type, use it. Otherwise, apply this decision tree:

```
Is it about how components/services relate?
  └─ Yes → Is it multi-layer (user → system → external)?
       └─ Yes → C4Context or C4Container
       └─ No  → flowchart (graph LR)
  └─ No
     Is it about request/response over time?
       └─ Yes → sequenceDiagram
       └─ No
          Is it about data structure / domain model?
            └─ Yes → Is it database tables?
                 └─ Yes → erDiagram
                 └─ No  → classDiagram
            └─ No
               Is it about state transitions?
                 └─ Yes → stateDiagram-v2
                 └─ No  → flowchart (default fallback)
```

**Do not ask the user which type** unless two types are genuinely equivalent.

---

## Step 3 — Generate Diagram

### Direction conventions
- `graph LR` — data flow, pipelines, left-to-right process
- `graph TD` — hierarchy, dependency trees, top-down structure
- `graph BT` — only for deployment / infrastructure stacks

### Domain colour standard

Apply consistently across all diagrams in this project:

| Element | classDef | Colour |
|---------|----------|--------|
| External system / 3rd party | `external` | `fill:#6b7280,color:#fff,stroke:#4b5563` |
| Internal service | `internal` | `fill:#2563eb,color:#fff,stroke:#1d4ed8` |
| Data store (DB, S3, SSM) | `datastore` | `fill:#059669,color:#fff,stroke:#047857` |
| Queue / async (SQS, SNS) | `queue` | `fill:#d97706,color:#fff,stroke:#b45309` |
| UI / frontend | `frontend` | `fill:#7c3aed,color:#fff,stroke:#6d28d9` |
| Critical path / error | `critical` | `fill:#dc2626,color:#fff,stroke:#b91c1c` |

### Syntax correctness checklist

Before outputting, verify:

| Check | Rule |
|-------|------|
| Node IDs | camelCase or kebab-case, no spaces, no special chars |
| Labels with special chars | Wrapped in quotes: `A["Service: API Gateway"]` |
| No duplicate IDs | Each node ID unique within the diagram |
| Subgraphs closed | Every `subgraph` has a matching `end` |
| Sequence participants | All `participant` declarations before first message |
| Arrow syntax matches type | `-->` for flowchart, `->>` for sequence, `--` for ER |
| Title present | `---\ntitle: ...\n---` frontmatter block above directive |
| Node count | If > 20 nodes in a flowchart, split into multiple diagrams |

---

## Step 4 — Output

### Default: inline in conversation

```markdown
## <Diagram Title>

> <One-sentence description>

```mermaid
<diagram code>
```

**Key:** <colour/symbol legend if needed>
```

### File output (when requested or part of planning workflow)

| Context | Save to | Format |
|---------|---------|--------|
| Part of `/plan` | `planning/<ticket-id>/diagrams/<name>.md` | Markdown with Mermaid block |
| Part of `/implement` | `docs/architecture/<name>.md` | Markdown with Mermaid block |
| Standalone request + user asks to save | Ask user for path, default to `docs/diagrams/<name>.md` | Markdown with Mermaid block |
| Inside docx/pptx | Embed as Mermaid code block in the document | The docx/pptx skill handles rendering |

---

## Multi-Diagram Sets

For architecture documentation, produce a coherent set. Use **one sonnet subagent per diagram** in parallel after the context-gathering phase completes:

### Architecture documentation set
```
1. C4 Context     — system boundaries and external actors
2. C4 Container   — internal services and data stores
3. Key Sequence    — the primary happy-path flow
4. (Optional) State — lifecycle of the core entity
```

### Orchestration pattern
```
Step 1: Gather context (haiku subagents, parallel)
Step 2: Synthesize architecture understanding (opus or sonnet, single agent)
Step 3: Generate diagrams (sonnet subagents, parallel — one per diagram)
Step 4: Output all diagrams under a single markdown heading hierarchy
```

---

## Model Routing

| Phase | Model | Rationale |
|-------|-------|-----------|
| Read single service files | **main context** | Not worth subagent overhead |
| Read multiple services in parallel | **haiku** (parallel subagents) | Pure file reading, minimize latency |
| Deep cross-service analysis | **opus** (single subagent) | Synthesis across different patterns |
| Generate single diagram | **sonnet** (main context) | Structured code generation |
| Generate multi-diagram set | **sonnet** (parallel subagents) | One subagent per diagram, coherent output |
| Quick conceptual diagram | **main context** | No reading needed, just generate |

---

## Usage Examples

### Single service data flow
```
User: "How does the BMW lead adapter process incoming leads?"

Actions:
1. Classify: Code-derived (single service)
2. Read: bmw-leads-management-service/README.md, CLAUDE.md, key controllers
3. Choose: flowchart LR (data flow)
4. Generate: diagram with real service/class names, domain colours
5. Output: inline in conversation
```

### Cross-repo architecture
```
User: "Diagram the full lead management platform architecture"

Actions:
1. Classify: Code-derived (multi-service)
2. Gather: Launch parallel haiku subagents for all 16 services
3. Synthesize: Opus subagent to map service relationships
4. Choose: Multi-diagram set (C4 Context + Container + key Sequence)
5. Generate: Parallel sonnet subagents, one per diagram
6. Output: inline, or save to docs/architecture/ if user requests
```

### Conceptual diagram
```
User: "Draw the OAuth2 authorization code flow"

Actions:
1. Classify: Conceptual — no source files
2. Choose: sequenceDiagram
3. Generate: directly from knowledge
4. Output: inline
```

### Ticket-based diagram
```
User: "Create an architecture diagram for PROJ-42"

Actions:
1. Classify: Ticket-derived
2. Read: planning/PROJ-42/plan.md or analysis.md
3. Choose: Based on plan content (likely flowchart or C4)
4. Generate: diagram with components from the plan
5. Output: save to planning/PROJ-42/diagrams/architecture.md
```

---

## Important Rules

1. **Classify first** — code-derived diagrams must read source; conceptual diagrams go straight to generation
2. **Real names only** — for code-derived diagrams, never use "Service A" or "Component B"
3. **Domain colours always** — apply the colour standard table consistently
4. **One clear diagram > one cluttered diagram** — split at ~20 nodes
5. **Validate syntax before output** — use the checklist above
6. **Parallel subagents for multi-service** — never read 5+ services sequentially
7. **Title every diagram** — Mermaid frontmatter `title:` block
8. **Do not ask diagram type** — pick the best one automatically based on the decision tree
