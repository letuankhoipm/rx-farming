---
description: Audit context-window cost of the plugin's own components (skills, agents, commands, rules, MCP) and flag token bloat with prioritised savings
argument-hint: [--verbose] [--json] [--help]
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(node:*), Bash(wc:*)
---

# /context-budget — audit the plugin's own context cost

Inventories every component that consumes session context and surfaces where tokens are being spent, so the plugin stays lean as it grows. Manual-trigger only. Adapted from ECC's `context-budget`; serves the efficiency goal (fewer tokens per delivered PR).

> What actually costs context per session: **CLAUDE.md** (always loaded), every skill's **frontmatter `description`** (loaded so auto-invoke can match), and the **body** of any skill/agent/command that gets invoked or spawned. This command estimates all of it and flags the heavy hitters.

## Flags
| Flag | Description |
|------|-------------|
| `--verbose` | Per-file breakdown, not just the rolled-up table |
| `--json` | Emit the inventory as JSON (for `/report` or CI) |
| `--help` | Show this help |

## Phase 1: Inventory
Use Glob to enumerate, then estimate tokens as **words × 1.3** (`wc -w` per file):

| Component | Glob | Always-loaded part |
|-----------|------|--------------------|
| Root context | `CLAUDE.md`, files it `@`-references | entire file |
| Skills | `skills/*/SKILL.md` | frontmatter `description` always; body on invoke |
| Agents | `agents/*.md` | body on spawn |
| Commands | `commands/*.md` | `description` always; body on invoke |
| Rules | `rules/**/*.md` (if present) | per loader config |
| MCP | `.mcp.json` / `vloop.json > monitor` | server tool schemas at connect |

## Phase 2: Flag bloat
Apply thresholds (tune to taste — these match ECC's defaults):

| Flag | Threshold | Why it matters |
|------|-----------|----------------|
| Heavy skill body | `SKILL.md` > 400 lines | Loaded whole on invoke; split or trim |
| Bloated description | frontmatter `description` > 30 words | Always loaded for *every* skill, every session — multiplies fast |
| Heavy agent | agent `.md` > 200 lines | Spawned into a subagent's context |
| Duplicate copies | identical SKILL.md under two paths | Double-counted; de-dupe |
| Dormant-but-loaded | scoped skill whose `description` still loads on non-matching projects | Confirm the `description` scoping keeps it dormant (see CLAUDE.md domain-skill note) |

## Phase 3: Prioritised recommendations
Rank fixes by **(tokens saved × how often loaded)** — trimming an always-loaded `description` beats trimming a rarely-invoked skill body. Output concrete edits, not vague advice (e.g. "shorten `integration-mapping` description from 78→25 words: saves ~70 tokens every session").

## Output
```
## Context budget — <N> components, ~<T> tokens always-loaded

| Component        | Files | Always-loaded | On-invoke | Flags |
|------------------|-------|---------------|-----------|-------|
| Skills           | 9     | ~620 tok      | ~14k tok  | 1 bloated desc |
| Agents           | 7     | —             | ~9k tok   | 1 heavy |
| Commands         | 19    | ~900 tok      | ~22k tok  | ok |
| Root (CLAUDE.md) | 1     | ~3.1k tok     | —         | ok |

### Top savings (ranked)
1. [always] `integration-mapping` description 78→25 words — ~70 tok/session
2. [on-invoke] `flutter-reviewer`-style agent 420 lines — split — ~3k tok/spawn
...
```

## Guardrails
- Estimates only (words × 1.3 ≈ tokens); never claims exact counts.
- Read-only — proposes edits, changes nothing. Apply with normal `/optimize` or manual edits.
