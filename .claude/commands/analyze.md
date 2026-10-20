---
description: Cross-artifact consistency gate - check requirements, design, and tasks agree (coverage gaps, contradictions, unresolved clarifications) before implementing
argument-hint: <ticket-id> [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*), Read, Grep, Glob
---

# Analyze

Cross-check a ticket's planning artifacts against each other and report inconsistencies **before** `/implement` spends tokens on a spec that doesn't hold together. Inspired by Spec Kit's `/analyze` — the plugin already produces the spec→design→tasks chain; this closes the loop by verifying the chain is coherent.

Read-only. Produces a report, never edits planning files.

## Usage

```bash
/analyze PROJ-3276              # Consistency check before implementing
/analyze PROJ-3276 --model opus # Force deep reviewer for a complex ticket
/analyze --help
```

## What it checks

Reads `planning/<ticket-id>/{requirements.md, technical-design.md, tasks.md, contracts/*}` and flags:

| Class | Finding |
|-------|---------|
| **Coverage gap** | A requirement (FR-/NFR-/SC-###) with no task in `tasks.md` implementing it |
| **Orphan task** | A `tasks.md` item that traces to no requirement or design element |
| **Contradiction** | `technical-design.md` and `tasks.md` (or two requirements) disagree |
| **Unresolved** | A `[NEEDS CLARIFICATION]` marker still present, or `research.md` "Unresolved" non-empty |
| **Contract drift** | A `contracts/*.md` not at status `AGREED` while the design depends on it |
| **Untestable task** | A task with no inline `(verify: …)` / acceptance check |

## Workflow

### Phase 0: Resolve inputs (haiku)

Derive `<ticket-id>` from the argument or the current branch (`<type>/<id>/<slug>`). If `planning/<ticket-id>/` or `requirements.md`+`tasks.md` are missing, stop and tell the user to run `/plan <ticket-id>` first.

### Phase 1: Fresh-reviewer analysis

Spawn a **fresh** reviewer subagent (default `sonnet`; `opus` when `--model opus` or the ticket is Complex). It sees only the artifacts and the checklist — not the reasoning that produced them — so it grades the spec on its own terms.

> The native alternative is a `context: fork` skill with `agent: deep-analyst`; this command uses an explicit spawn to stay consistent with the other commands' model-routing.

```
Agent tool call:
  model: "sonnet"   # or "opus"
  subagent_type: "general-purpose"
  prompt: |
    You are a spec consistency reviewer. Cross-check these artifacts for ticket <TICKET-ID>.
    Read ONLY these files; do not read source code:
      planning/<TICKET-ID>/requirements.md
      planning/<TICKET-ID>/technical-design.md   (may be absent for Simple tickets)
      planning/<TICKET-ID>/tasks.md
      planning/<TICKET-ID>/contracts/*.md         (if present)
      planning/<TICKET-ID>/research.md            (if present)

    Build a requirement->task coverage matrix, then report ONLY issues in these
    classes: coverage gap, orphan task, contradiction, unresolved clarification,
    contract drift, untestable task. For each: class, the exact IDs/lines, and a
    one-line fix. Flag only gaps that affect correctness or the stated
    requirements — do not invent scope or suggest gold-plating.

    End with: `Overall: CONSISTENT` (no actionable findings) or `Overall: GAPS FOUND`.
```

### Phase 2: Report

Write `planning/<ticket-id>/analyze-report.md` (the reviewer's output) and print a chat summary:

```markdown
## Analyze: <TICKET-ID> — CONSISTENT | GAPS FOUND

| # | Class | Where | Fix |
|---|-------|-------|-----|
| 1 | Coverage gap | FR-003 has no task | add a task implementing FR-003 |

Next: GAPS FOUND → run `/clarify <id>` (unresolved) or `/plan <id> --force` (regenerate tasks).
CONSISTENT → proceed to `/implement <id>`.
```

## When to run

Between `/plan` and `/implement`, especially for Medium/Complex tickets. `CONSISTENT` is the recommended gate before implementation; `GAPS FOUND` routes back to `/clarify` or `/plan`.
