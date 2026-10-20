---
description: Convene a bounded council of diverse expert lenses on a question or decision — independent positions, optional debate, neutral synthesis preserving dissent
argument-hint: <question> [--debate] [--lenses a,b,c] [--model <cheap|mid|top>] [--dry-run] [--help]
disable-model-invocation: true
allowed-tools: Bash(git:*), Read, Grep, Glob
---

# /council — multi-perspective decision

Convene a council of expert lenses on `<question>` and return a synthesized recommendation that **preserves dissent**. Manual-trigger only — a council is several expert spawns, so Claude never auto-runs it. Backed by `skills/council/SKILL.md`.

For decisions tied to a ticket/PR/diff, prefer the `--council` flag on `/plan`, `/review`, `/optimize`, or `/fix` — it reuses that command's context. Use `/council` for ad-hoc questions not bound to a command.

## Flags
| Flag | Description |
|------|-------------|
| `--debate` | Add one bounded cross-examination round before synthesis (Round 2). Default: single-pass. |
| `--lenses a,b,c` | Override auto-selected lenses (e.g. `architect,security,tester`). Default: chosen from the question. |
| `--model <tier>` | Override the chair/default-lens model. Security/architect still escalate to opus unless forced. |
| `--dry-run` | Print the chosen lenses, models, and cost estimate; spawn nothing. |
| `--help` | Show this help. |

## Phase 0: Confidence Gate (MANDATORY)
Read `skills/confidence-gate/SKILL.md`, state a score (1-10). If the question is under-specified (score <5), ask for the missing context before convening — a council on a vague question wastes N spawns.

## Phase 1: Plan the council (smart-routing)
Per `skills/smart-routing/SKILL.md`, select 3–5 lenses (always include red-team), assign each a model (sonnet default; security/architect → opus), and present the estimate:

```
## Council plan
Lenses: architect(opus) · security(opus) · reviewer(sonnet) · red-team(opus) | Debate: <on/off>
Est: ~<X> tokens (4 lenses + chair). Proceed? (skip on --dry-run)
```

## Phase 2: Run the protocol
Execute `skills/council/SKILL.md`: Round 1 (independent, blind, parallel) → Round 2 (debate, only if `--debate`) → Round 3 (neutral chair synthesis). Every spawn resolves an explicit model.

## Phase 3: Output
Emit the council report from the skill (positions table, consensus, live disagreements, recommendation + confidence, strongest dissent).

## Guardrails
- Advisory only — recommends; never ships, never overrides `/verify`.
- Round 1 independence is mandatory (spawn blind/parallel — no anchoring).
- Bounded: ≤5 lenses, ≤1 debate round. `--dry-run` spawns nothing.
