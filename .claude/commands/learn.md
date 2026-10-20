---
description: Record agent escalations or distill recurring outcomes into evidence-backed lessons in native memory
argument-hint: [--record-escalation] [--since <n>] [--dry-run] [--help]
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Bash(git:*), Bash(node:*), Write, Edit
---

# /learn — consolidate outcomes into memory

The **reflect** layer of the self-improvement loop (capture → reflect → recall). Reads the durable outcome log, distils evidence-backed lessons, and writes them to **native auto-memory** so future sessions recall them automatically. Manual-trigger only (`disable-model-invocation`) — it writes memory, so Claude never auto-runs it.

> Built on native Claude Code memory, not a custom store. See [docs/IMPROVEMENT-ROADMAP.md](../docs/IMPROVEMENT-ROADMAP.md) (Proposal 10).

## Flags
| Flag | Description |
|------|-------------|
| `--since <n>` | Only consider the last `n` days of outcomes (default: all) |
| `--record-escalation` | Record one escalation event, then stop without changing memory |
| `--dry-run` | Print the proposed lessons or escalation event; write nothing |
| `--help` | Show this help |

## Record an escalation (`--record-escalation`)

This mode runs **before** the lesson confidence gate: a single failure is worth
recording even when there is insufficient evidence to generalise. It remains
manual-trigger only. Reject combining `--record-escalation` with `--since`.
Follow [Agent-failure escalation](../docs/AGENT-FAILURE-ESCALATION.md).

1. Gather the ticket, failure class, tier reached, observed reason/threshold,
   human decision, and whether this was real or seeded. Ask for missing facts;
   never manufacture a decision, notification delivery, or successful recovery.
   Use `pending` if the engineer has not decided yet.
2. Build a JSON object with exactly these fields:
   ```json
   {
     "ticket": "PROJ-42",
     "failure_class": "stuck_or_looping",
     "tier_reached": "human",
     "failure_reason": "2 attempts without progress; higher-tier attempt failed; notifications pending",
     "human_decision": "pending",
     "evidence_kind": "real"
   }
   ```
   Classes: `stuck_or_looping`, `wrong_output`, `too_long_or_over_budget`.
   Tiers: `cheap`, `mid`, `top`, `human` — the routing tiers from
   `skills/smart-routing/SKILL.md`, not provider model IDs.
   Evidence: `real` or `seeded`.
3. Locate the writer. `${CLAUDE_PLUGIN_ROOT}` is set only by a native plugin
   install; `install.sh` side-loads and OpenCode never set it, so probe in order
   and use the first path that exists — never guess and never assume the target
   project's own `scripts/` holds it:
   1. `${CLAUDE_PLUGIN_ROOT}/scripts/record-escalation.mjs` (native plugin)
   2. `.claude-plugins/vloop/scripts/record-escalation.mjs` (`install.sh` side-load)
   3. `<plugin-root>/scripts/record-escalation.mjs` where `<plugin-root>` is the
      parent of `opencode.json > skills.paths[0]` (OpenCode; `./skills` → this repo)
   If none exists, stop and report the missing writer.
4. From the **target project root**, pass the object on stdin to
   `node "<writer-path>"`. Use stdin, not interpolated shell arguments, for
   event text. With `--dry-run`, pass `--dry-run` through and create no
   temporary input file.
5. On success, report the returned path and event. On nonzero exit, show the
   error and stop; do not claim persistence or fall back to overwriting the log.
   Do not install a missing runtime without permission. Recording does not send
   Jira/team notifications; report their pending state separately.

## Phase 0: Confidence Gate (MANDATORY)
Read `skills/confidence-gate/SKILL.md`, state a confidence score (1-10). If under 5 (e.g. too few outcomes to generalise), stop and say so — do not invent lessons.

## Phase 1: Gather outcomes
- Read `.claude/outcomes.jsonl` (records: `ts`, `ticket`, `verdict`, `fingerprint`) written by the `outcome-logger` hook.
- Read `.claude/escalations.jsonl` if present, applying the same `--since` window to its `ts`. Missing logs mean no events; malformed records must be reported, not silently dropped.
- Summarise real escalations by failure class, tier, reason, and human decision. Keep seeded exercises separate from real outcomes and exclude them from lesson confidence and promotion counts. Pending human decisions are not successful recoveries.
- Read any present `planning/*/verify-report.md` for the gap lists / fixes behind a verdict.
- Summarise: recurring FAIL reasons; fixes that turned a FAIL into a later PASS for the same ticket; patterns repeated across ≥2 tickets.

## Phase 2: Distil lessons (evidence-backed, confidence-scored)
Each lesson **MUST** trace to ≥1 outcome record, real escalation event, or report — no speculative lessons. Keep only the top ~10 highest-signal (cap prevents memory pollution). Format:

```
- [conf 0.7] <lesson, imperative> — domain: <build|testing|git|code-style|workflow|security> — evidence: <ticket(s) + verdict> — scope: <command / stack>
```

**Confidence (0.3–0.9)** signals how reliable a lesson is, so recall can prioritise and self-prune:

| Score | Meaning | First-seen default |
|-------|---------|--------------------|
| 0.3 | Tentative — one occurrence | new lesson from a single outcome |
| 0.5 | Moderate — repeated once | seen in 2 tickets |
| 0.7 | Strong — recurring, uncorrected | seen in ≥3 tickets, no contradiction |
| 0.9 | Near-certain — a convention | candidate for CLAUDE.md (Phase 4) |

**Reconcile with the existing `lessons.md` before writing** (reinforce / decay — adapted from ECC's instinct model):
- **Reinforce**: new evidence agrees with an existing lesson → raise its confidence one step (cap 0.9).
- **Contradict**: an outcome contradicts a lesson → lower it one step; drop it if it falls below 0.3.
- **Decay**: a lesson not re-observed across the analysed window → lower one step; prune at <0.3 to keep recall lean.
- A lesson at **0.9 that has recurred ≥2×** is a CLAUDE.md promotion candidate → Phase 4.

## Phase 3: Write to native memory
Persist the lessons to your **project auto-memory** as a dedicated topic file (e.g. `lessons.md`) — do NOT bloat `MEMORY.md` with the full lesson content. After writing `lessons.md`, add or refresh a single-line pointer entry in `MEMORY.md` of the form:

```
- [Learned lessons](lessons.md) — evidence-backed lessons from outcome log, last updated <date>
```

This pointer is what causes native auto-memory to index and recall `lessons.md` on future session starts. Without it, an unregistered topic file may not surface automatically.

## Phase 4: Propose CLAUDE.md promotions (human-gated)
If a lesson is a *permanent convention* (confidence 0.9 and recurred ≥2×), **propose** adding it to CLAUDE.md and wait for explicit approval. **Never edit CLAUDE.md without confirmation** — it is the governance contract.

## Guardrails
- Evidence-backed only; cap lesson count; no auto-loop; human-gate every CLAUDE.md edit.
- Confidence only moves one step per run; pruning is silent but reported in the run summary.
- `--dry-run` prints proposed lessons (with their reconciled confidence deltas) and writes nothing.
- Escalation recording only appends; never replace existing records or delete the log during `/clean`. Keep credentials, customer data, and raw transcripts out of events.

## Output
```
## Lessons learned (N kept, M pruned, from K outcomes)
- [conf 0.7 ↑] <lesson> — domain: build — evidence: PROJ-12 FAIL→PASS — scope: /fix
- [conf 0.3 ↓ pruned] <stale lesson> — not re-observed this window
...
Written to: <project memory>/lessons.md   (or "dry-run — nothing written")
Promotion candidates for CLAUDE.md (conf 0.9, awaiting approval): <list, or none>
```
