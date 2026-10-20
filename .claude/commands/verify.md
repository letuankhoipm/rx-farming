---
allowed-tools: Bash(git:*), Bash(gh:*), Bash(dotnet:*), Bash(npm:*), Read
description: Verify ticket requirements, run quality checks, and produce a PASS/FAIL verdict
argument-hint: <ticket-id> [--skip-tests] [--verbose] [--sequential] [--model <cheap|mid|top>] [--help]
---

# Verify Ticket

Verify that implementation meets ticket requirements and quality standards. Produces a PASS/FAIL verdict. Does **not** commit, push, or create PRs — run `/ship <ticket-id>` for that.

## Usage

```bash
/verify PROJ-3276              # Full verification
/verify PROJ-3276 --skip-tests # Skip test execution
/verify PROJ-3276 --verbose    # Detailed output
/verify PROJ-3276 --sequential # Run agents one at a time
```

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display help |
| `--skip-tests` | Skip test execution |
| `--verbose` | Detailed output |
| `--sequential` | Disable parallel agent execution |
| `--sync-state` | Persist results to `.github/copilot/workflow-state/<ticket>.json` |
| `--model <tier>` | Override model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phases 1-3 (parallel) | haiku / sonnet | See parallel pattern below |
| Phase 4: Final Adjudication | sonnet (`verifier`) | Fresh-context verdict with evidence |

All phases run as subagents with explicit `model` parameter.

## Safety Guard

> **MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

Verification is **read-only**. No protected actions require confirmation. Build/test runs and report generation proceed without prompting.

## Context

- Ticket ID: $ARGUMENTS

```bash
git branch --show-current
git diff HEAD --name-only
```

## Phase 0: Confidence Gate (MANDATORY)

Before any action phase: read `skills/confidence-gate/SKILL.md`, state a confidence score (1-10), then pick the execution strategy per `skills/smart-routing/SKILL.md` — 1-4 stop and list missing data; 5-6 break into smaller validated steps; 9-10 mechanical → delegate to `scout` (haiku). Do not start Phase 1 without stating the score.

---

## Workflow

### Phases 1-3: Parallel Verification (3 concurrent agents)

Default: spawn 3 agents simultaneously. Use `--sequential` to run one at a time.

**Agent 1: Ticket + Acceptance Criteria** (model: sonnet)

```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Fetch ticket $ARGUMENTS. **If `vloop.json > tracker.commands.fetch` is set, run it (substitute `${id}` = $ARGUMENTS) — works for any tracker tool.** Otherwise resolve `vloop.json > tracker.type` and use the matching fetch:
    - `jira`: `acli jira workitem view $ARGUMENTS --json --fields "$FIELDS"` where `$FIELDS` = `key,issuetype,summary,status,assignee,priority,description,labels` plus `vloop.json > tracker.fields.acceptanceCriteria` when set (acli's default fields EXCLUDE custom fields, so without that entry the AC never arrives). Fallback: mcp__atlassian__getJiraIssue issueIdOrKey=$ARGUMENTS
    - `github`: gh issue view $ARGUMENTS --json title,body,labels,comments
    - `azure-devops`: az boards work-item show --id $ARGUMENTS
    - `linear`: Linear MCP — fetch issue by id $ARGUMENTS
    - `none`: read planning/$ARGUMENTS/brief.md (if missing, no acceptance criteria — proceed with code review only)
    Read planning/$ARGUMENTS/technical-design.md and analysis.md if present.
    Map each acceptance criterion to implementation (file:line). Return a table:
    | # | Criterion | Implementation | Status |
    |---|-----------|---------------|--------|

    **If you retrieved zero acceptance criteria, do NOT report an empty table as if the
    ticket had none.** State which fetch you ran and that AC could not be retrieved, and
    flag `tracker.fields.acceptanceCriteria` as probably unconfigured. A verdict built on
    silently-missing criteria is worse than no verdict — /verify must not PASS on it.
```

**Agent 2: CI/CD Checks** (model: haiku)

```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Resolve toolchain from vloop.json > toolchain.*, then auto-detect (*.sln→dotnet,
    package.json→npm, pyproject.toml→pytest, go.mod→go test, pom.xml→mvn).
    Run each applicable check and record the EXACT command + its actual output + exit code.
    Do not paraphrase results — capture real output (last 40 lines if long).
    Return a table of: check name | command | exit code | first relevant output line.
```

**Agent 3: Code Review** (model: sonnet)

```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Run `git diff HEAD --name-only` to find changed files. Check project patterns,
    error handling, logging, DI registration, naming conventions, no hardcoded values.
    If the diff crosses a boundary (producer↔consumer, API↔caller, route↔link,
    state-map↔writes), apply `skills/integration-coherence/SKILL.md` — cross-compare
    each seam (don't just confirm existence; diff the actual shapes) and report
    mismatches with both sides cited. A green build does not prove a seam holds.
    Return checklist:
    | Check | Status | Notes |
    |-------|--------|-------|
```

**Task Completion Check** (inline, after agents return): if `planning/$ARGUMENTS/tasks.md` exists, count `- [x]` vs `- [ ]` checkboxes. Each unchecked task is a verification finding — pass the full list to Phase 4.

**Merge Results**: after all agents complete, collect into a compact bundle for Phase 4:
- Acceptance criteria table (from Agent 1)
- Raw CI/CD evidence: command + actual output + exit code (from Agent 2)
- Code review checklist (from Agent 3)
- Unchecked tasks list (from inline check)

> **IMPORTANT — do not self-grade here.** The orchestrator must not adjudicate the verdict itself. Pass the evidence bundle to the fresh `verifier` subagent below.

---

### Phase 4: Final Adjudication (fresh `verifier` subagent)

The final verdict is produced by a **fresh subagent that did not write the code**. The orchestrator passes the evidence bundle and stands aside — it does not override the verifier's conclusion.

```
Agent tool call:
  subagent_type: "verifier"
  prompt: |
    You are verifying ticket $ARGUMENTS. You operate in a fresh context — you did not
    author the code. Evaluate the evidence on its own terms and show your reasoning.

    ## Diff
    <inject: output of `git diff HEAD`>

    ## Acceptance Criteria
    <inject: criteria table from Agent 1>

    ## CI/CD Evidence (command + actual output)
    <inject: raw evidence block from Agent 2 — command, exit code, actual output>

    ## Code Review Checklist
    <inject: checklist from Agent 3>

    ## Tasks Checklist
    <inject: planning/$ARGUMENTS/tasks.md content, or "not present">

    Follow the verifier agent protocol:
    1. Map each acceptance criterion and task to evidence (file:line or test name + result).
    2. Show EVIDENCE for each check row: the command run and its actual output.
       A row with only ✅/❌ and no output is not acceptable.
    3. List gaps that affect correctness or stated requirements only —
       NOT style preferences, naming nitpicks, or speculative over-engineering.
    4. End with the verdict table and `Status: ok | partial | failed`.
```

> **Verify Gate (optional):** Set `vloop.json > verifyGate.enabled: true` (off by default) to activate a Stop hook that blocks the turn from ending while an active ticket flow still has unchecked tasks or no `Overall: PASS` in `planning/$ARGUMENTS/verify-report.md`. `/ship` independently hard-gates on the same PASS marker. See [docs/IMPROVEMENT-ROADMAP.md](../docs/IMPROVEMENT-ROADMAP.md) (Proposal 1).

---

### Phase 5: Persist Verdict

Save the verifier's report to `planning/$ARGUMENTS/verify-report.md`. The **first line must be exactly one value** — `Overall: PASS`, `Overall: PARTIAL`, or `Overall: FAIL` — never the literal placeholder `PASS | PARTIAL | FAIL` (gates match the line exactly and a placeholder would be read as a false PASS). Follow it with a freshness stamp that binds the verdict to the exact code state verified:

```
Overall: PASS
Verified-Against: <sha>:<diff-hash>

<full verifier report — evidence, criteria table, gaps, verdict>
```

Compute the stamp by joining `git rev-parse HEAD` and `git diff HEAD -- . ':(exclude)planning' | git hash-object --stdin` with a `:` — excluding `planning/` so writing this very report doesn't invalidate the stamp. `/ship` and the Stop hook recompute the identical `planning/`-excluded form and treat a mismatch as a **stale PASS** (source outside `planning/` changed after verifying) → re-verify required.

Write `Overall: PASS` **only** when the verifier's verdict is PASS with no skipped checks. If `--skip-tests` was used, the verdict is **not** PASS — write `Overall: PARTIAL` plus a `tests: skipped` note. The first `Overall:` line is the single source of truth for both `/ship` Phase 0a and the optional Stop hook (`verifyGate.enabled`); **`PARTIAL` and `FAIL` are both non-shippable.**

---

### Sync-State Manifest (`--sync-state`)

1. `.github/copilot/workflow-state/<ticket>.json` updated: `phase = "verification"`, timestamps, `checks` node with criteria/review/CI results.
2. `.github/copilot/generated-files.json` and `.claude/generated-files.json` receive a verification entry.
3. On failure, manifest records failure reasons for `/status`.
4. Git and PR fields are **not** written by this command — `/ship` writes those.

The manifest shape must conform to `schemas/workflow-state.schema.json`. See [docs/COPILOT-SYNC.md](../docs/COPILOT-SYNC.md).

---

## Next Steps Router

**On PASS:**

```
Verification passed. Run:

  /ship $ARGUMENTS

to branch, commit, push, and open the PR.
```

**On FAIL** — route by failure type:

| Failure type | Suggested fix |
|---|---|
| Build errors, test failures | `/fix --build` or `/fix --test` |
| Missing test coverage | `/test $ARGUMENTS` |
| Unchecked tasks or unmet acceptance criteria | `/implement $ARGUMENTS` (resumes from first unchecked task) |

After fixing, re-run `/verify $ARGUMENTS`. Do **not** run `/ship` until verification passes.
