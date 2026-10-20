---
name: confidence-gate
description: "MUST invoke before code changes, implementation, refactoring, bug fixes, debugging, architectural decisions or any multi-step task: state a 1-10 confidence score with unknowns and next steps. 1-4 stops to gather data; the score drives smart-routing's tier choice."
---

# Confidence Gate

Assess your own confidence before executing a task. This prevents wasted effort (and tokens) on low-confidence work by forcing explicit uncertainty surfacing.

## When to Invoke

Automatically before:
- Writing or modifying code (implementation, refactoring, bug fixes)
- Making architectural decisions
- Debugging without a clear reproduction
- Any multi-step task where failure means rework
- Answering domain-specific questions without verified context

**Skip for**: read-only operations, git status checks, file listing, simple formatting.

## Confidence Scale

| Score | Level | Meaning | Action |
|-------|-------|---------|--------|
| 9-10 | **High** | Clear requirements, known patterns, verified context | Proceed immediately |
| 7-8 | **Confident** | Minor gaps but reasonable assumptions | Proceed, state assumptions explicitly |
| 5-6 | **Moderate** | Significant unknowns, multiple valid approaches | Pause — list unknowns, propose 2-3 approaches, ask user to choose |
| 3-4 | **Low** | Missing critical context, unclear requirements | Stop — list what's missing, ask targeted questions before any work |
| 1-2 | **Very Low** | Fundamental misunderstanding likely, no relevant context | Stop — explain what you don't understand, request clarification |

## Assessment Dimensions

Before acting, evaluate:

1. **Requirements** — Are success criteria clear? Is scope bounded?
2. **Context** — Have I read the relevant files? Do I have ticket/PR context?
3. **Technical** — Do I know the approach, or am I guessing?
4. **Risk** — If I'm wrong, how much rework? Can I validate cheaply first?

## Output Format

**Score 7-10** — one-liner, then proceed:
```
Confidence: 9/10 — clear requirements, known pattern, file exists. Proceeding.
```

**Score 1-6** — structured, then pause:
```markdown
**Confidence: X/10** — Pausing.
- Requirements: X/10 — <reason>
- Context: X/10 — <reason>
- Technical: X/10 — <reason>

**Unknowns:** <specific list>

**Options:**
1. <approach> — tradeoff
2. <approach> — tradeoff
3. Gather context: <specific action>

**Recommended:** <which and why>
```

## Integration with Smart Routing

Confidence score drives execution strategy via smart-routing. **Important:** the primary session cannot switch its own model — "routing" only changes anything when it means *spawning a subagent* on a different tier. Routing to the primary's own tier = do the work inline yourself.

| Score | Execution | Action |
|-------|-----------|--------|
| 9-10, mechanical | **Spawn haiku** — `subagent_type: scout` or `model: "haiku"` | Known pattern — delegate to the cheap tier |
| 9-10, non-mechanical | **Inline** (primary model) | Proceed immediately |
| 7-8 | **Inline** (primary model) | Proceed, state assumptions |
| 5-6 | **Inline**, decomposed | Break into smaller steps, validate each before next |
| 1-4 | **Stop** | Don't route — gather data first (see Data Gathering Protocol) |
| 8+ + user disagrees | **Spawn opus** — `subagent_type: deep-analyst` | Second opinion before debate |

Every spawn must resolve an explicit model: a pinned agent (`scout`, `deep-analyst`, role agents) or a `model` parameter — see smart-routing Enforcement. A spawn without one inherits the parent model and the routing silently does nothing.

## Debate Protocol (Score 8+)

When confidence is high and the user's direction seems wrong:

1. State your position with evidence (file paths, code patterns, docs)
2. Present the tradeoff — user's approach vs. your recommendation
3. **Model escalation**: If running as sonnet or haiku, spawn opus for a second opinion before pushing back:
   ```
   Agent tool call:
     subagent_type: "deep-analyst"   # pinned to opus in agents/deep-analyst.md
     prompt: |
       Second opinion: User wants <X>, I think <Y> because <evidence>.
       Confidence: <score>/10. Valid concern or overthinking? 3-5 sentences.
   ```
4. If user insists after seeing evidence — accept, note the decision, proceed

Do NOT debate on scores below 7 — you don't have enough confidence to push back.

## Data Gathering Protocol (Score 1-4)

Don't attempt the task. Instead:

1. List **specific** missing data (file paths, error logs, ticket IDs, endpoints — not vague)
2. Suggest **concrete actions** the user can take to gather it
3. Offer to help with what you can access (read files, search codebase, fetch tickets via CLI)
4. Re-assess confidence after user provides context

Format:
```markdown
**Confidence: X/10** — Need more data before proceeding.

**Missing:**
- <specific thing 1> — you can get this by: <action>
- <specific thing 2> — I can check this if you allow: <action>

**I can help gather:**
- [ ] <thing I can look up now>
- [ ] <thing I can search for>

Want me to start gathering, or do you have this context?
```

## Command Integration

Auto-invoke before the action phase of these commands:

| Command | Gate Before | Why |
|---------|------------|-----|
| `/plan` | Analysis phase | Wrong analysis = wasted design |
| `/implement` | Code generation | Wrong impl = full rework |
| `/fix` | Root cause analysis | Wrong diagnosis = wrong fix |
| `/optimize` | Refactoring | Bad refactor = regressions |
| `/review` | Review phase (local diff or `--pr`) | Need full context for accuracy |

**Skip for read-only commands**: `/status`, `/report`, `/help`, `/my-work`, `/monitor`, `/clean`, `/agent`

## Anti-Patterns (Do NOT)

- Don't inflate scores to avoid pausing — honest assessment saves tokens
- Don't output confidence for trivial tasks (reading files, git operations)
- Don't treat this as a blocker — it's a decision aid, not a gate
- Don't add confidence scores to every message — only before meaningful actions
- Don't use this to avoid work — low confidence means "gather context first", not "refuse"

## Examples

### High Confidence — proceed
```
User: Add a null check before calling MapToResponse in DealService.cs
→ Confidence: 9/10 — clear, surgical, file known. Proceeding.
```

### Moderate — pause and propose
```
User: Refactor the enquiry service to support multi-tenant routing
→ Confidence: 5/10. "Multi-tenant routing" is ambiguous (request/config/database level).
  Options: (1) header routing, (2) config routing, (3) read existing patterns first.
  Recommended: Option 3 — 10 min of reading saves hours of rework.
```

### Low — stop, gather data
```
User: Fix the production timeout issue in the payment gateway
→ Confidence: 2/10. Missing: which endpoint, error logs, recent deployments.
  Need before starting: endpoint name, stack traces, deployment timeline.
```

### Debate — high confidence, user disagrees
```
User: Let's add a new microservice for this feature
→ Confidence: 8/10 — I see the existing service already handles 80% of this.
  My position: extend EnquiryService instead. Evidence: EnquiryService.cs:45 already has the pipeline.
  A new service adds deployment cost, inter-service calls, and no clear benefit.
  [If running sonnet → spawn opus for second opinion before pushing back]
  User insists → accept, note the decision, proceed.
```
