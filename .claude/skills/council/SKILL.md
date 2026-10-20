---
name: council
user-invocable: false
description: Convene a bounded council of diverse expert lenses for high-stakes or multi-faceted decisions — independent positions, optional debate round, neutral synthesis preserving dissent. Opt-in via --council or /council.
---

# Council — Multi-Perspective Decision Harness

For decisions where one viewpoint is not enough, convene a **council**: 3–5 diverse expert lenses that each take an **independent** position, optionally **debate** the disagreements, then a **neutral chair** synthesizes — preserving dissent rather than flattening it. This is the `--council`/`/council` engine and the formalization of the confidence-gate debate protocol (`skills/confidence-gate/SKILL.md`, score 8+).

## When to convene

- High-stakes or irreversible decisions (architecture, data model, security posture, migration strategy)
- Genuinely multi-faceted work where lenses trade off (perf vs maintainability vs security)
- A confidence-gate result of "high-but-contested" (you're confident but the user disagrees)
- Explicit `--council` flag, or the standalone `/council <question>` command

**Do NOT convene for** mechanical/single-answer tasks — it is expensive. A council of one is just an agent; a council on a trivial choice is waste.

## Cost discipline (read first)

A council is N expert spawns + a chair. It is **opt-in only** and **bounded**:
- **3–5 lenses max.** More lenses dilute, don't sharpen.
- **Default lenses run `sonnet`;** escalate only `security` and `architect` (or the single most decision-critical lens) to `opus`.
- **One debate round maximum** (and only when `--debate` is set). Never loop.
- Every spawn resolves an explicit `model` (pinned agent or `model:` param) per `skills/smart-routing/SKILL.md`. This is a Fan-out/Fan-in topology — independent workers + a merge.

## Lens selection

Pick lenses that **disagree productively** — distinct mandates, minimal overlap. Reuse pinned role agents; add a standing **red-team** mandate that argues against the emerging consensus.

**Never pick a lens whose mandate duplicates the host command's own core job.** `/review` already *is* a review — adding a generic `reviewer` lens just repeats that work instead of adding a new angle. Pick lenses that look at the decision from somewhere the host command doesn't already look.

| Context | Default lenses (3–5) |
|---------|----------------------|
| `/plan`, architecture | `architect` (opus), `security` (opus), `analyst` (requirements/scope), red-team |
| `/review` (local diff) | `architect` (design/maintainability), `security` (opus), `tester` (regression risk), red-team |
| `/review --pr` (full PR) | `architect` (design/maintainability), `security` (opus), `analyst` (ticket/requirements alignment), red-team |
| `/optimize` | `architect` (perf/design), `security` (opus, refactor risk), `tester` (regression risk), red-team |
| `/fix` | `deep-analyst` (root-cause, opus), `security`, `tester` (repro/coverage), red-team |
| `/council <question>` | choose 3–5 lenses relevant to the question; always include red-team |

**Red-team** is a *stance*, not a new agent: a `general-purpose` spawn (`model: opus`) whose sole mandate is to find the strongest reason the others are wrong.

## Protocol

### Round 1 — Independent positions (always; parallel, blind)

Spawn all lenses **in one wave**, each **blind to the others** (no anchoring). Each returns a structured position only:

```
Agent tool call (one per lens, parallel):
  subagent_type: <role agent>            # or general-purpose + model for red-team
  model: <sonnet|opus per table>
  prompt: |
    You are the <LENS> lens on this council. Question/change:
    <inject: question or diff + ticket context>
    Give YOUR lens's view only — do not hedge into other lenses.
    Return exactly:
    - Position: <one-line stance>
    - Top risks (from your lens): <=3, each with why it matters
    - Strongest counter to your own position: 1
    - What would change your mind: <concrete evidence>
    - Confidence: X/10
```

### Round 2 — Debate (only if `--debate`; one round, bounded)

Give every lens the **other** positions + a chair-extracted **tension list** (the 2–4 real disagreements). Each lens responds **only to the disagreements** — update with a reason, or hold with a reason. No new scope. One round, then stop.

### Round 3 — Neutral chair synthesis (always; fresh context)

A **fresh chair** that authored no position (`general-purpose`, `model: opus`, or `deep-analyst`) merges. The chair **weighs evidence — it does not average votes** and must **preserve dissent**:

```
prompt: |
  You chair this council. You did not author a position. Inputs:
  <inject: all Round-1 positions (+ Round-2 responses if any)>
  Produce:
  - Consensus: what all/most lenses agree on
  - Live disagreements: each, with both sides + what evidence would settle it
  - Recommendation: the call, with the reasoning that drove it (not a vote tally)
  - Confidence: X/10
  - Strongest dissent: the best surviving argument against the recommendation
  Do not flatten disagreement into false consensus.
```

## Output

```
## Council: <question / decision>
Lenses: architect(opus) · security(opus) · analyst · tester · red-team(opus) | Debate: on/off

| Lens | Position | Confidence |
|------|----------|-----------|
| architect | <one-line> | 7/10 |
| ...

**Consensus:** <…>
**Live disagreements:** <…, both sides preserved>
**Recommendation:** <call + reasoning> (confidence X/10)
**Strongest dissent:** <best surviving counter>
```

## Guardrails

- Advisory — a council recommends; it never auto-ships and never overrides `/verify`'s independent verdict.
- Independence in Round 1 is mandatory — anchoring destroys the value; spawn blind and parallel.
- Preserve dissent — a council that always reaches unanimous consensus is mis-designed.
- Bounded: ≤5 lenses, ≤1 debate round, explicit model per spawn. Surface the running cost estimate (per smart-routing) before spawning.
