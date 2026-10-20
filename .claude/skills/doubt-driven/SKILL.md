---
name: doubt-driven
description: "Use before a non-trivial decision stands, to spawn a fresh reviewer that tries to disprove it: branching logic, cross-module or service boundaries, invariants the compiler cannot check (thread-safety, idempotence, ordering), irreversible operations, unfamiliar code. Not for mechanical edits."
---

# Doubt-Driven Review

A confident answer is not a correct one. Long sessions quietly turn assumptions into "facts." Before a non-trivial decision stands, materialize a **fresh-context reviewer biased to disprove it**.

This is not duplication of what the plugin already has — it sits between them:

- **`confidence-gate`** runs *before* acting (self-assessed 1–10 score).
- **doubt-driven** runs *in-flight*, *per decision*, with a **separate** reviewer (the author isn't the grader).
- **`/verify`** runs *after*, as a post-hoc PASS/FAIL gate on the finished artifact.

Adapted from the agent-skills `doubt-driven-development` skill (MIT).

## When to use

A decision is **non-trivial** when any of these hold: it adds/modifies branching logic; crosses a module or service boundary; asserts something the type system can't check; depends on context a future reader can't see; or is irreversible.

**Do NOT use for:** mechanical ops (rename, format, file move), reading/summarizing code, one-line changes with obvious correctness, or when the user explicitly chose speed over verification. If you doubt every keystroke you ship nothing.

## The loop (bounded, not recursive)

```
CLAIM -> EXTRACT -> DOUBT -> RECONCILE -> STOP
```

### 1. CLAIM — name what stands (2–3 lines)
State the decision and why it matters. If you can't write it compactly, you have a vibe, not a decision.

### 2. EXTRACT — build the Review Packet (fixed schema)
Reduce the decision into a **Review Packet** with exactly two slots. Nothing else has a slot, so your reasoning has nowhere to leak:

```
ARTIFACT: <the diff/function under review — not the whole file>
CONTRACT: <3–5 sentences of the constraints it must satisfy>
```

**Excluded by construction** (no slot — must not appear anywhere in the packet): the CLAIM, your rationale, why you believe it's correct, any conclusion you reached. Hand over conclusions and you'll get them validated back. Too big to hold in one read? Decompose first — **one packet per reviewable unit**.

### 3. DOUBT — invoke the fresh reviewer
Spawn `deep-analyst` (pinned opus — the colder, separate-context grader). **The spawn reads the Review Packet and nothing else** — this is the barrier: the CLAIM and your reasoning live outside the packet and never reach the reviewer (handing over your conclusion biases it toward agreement).

```
Agent tool call:
  subagent_type: "deep-analyst"   # pinned opus, fresh context
  prompt: |
    Adversarial review. Find what is WRONG with this artifact. Assume the author
    is overconfident. Look for: unstated assumptions, unhandled edge cases, hidden
    coupling/shared state, contract violations, broken conventions, failure modes
    under unexpected input. Do NOT validate, do NOT summarize. Report issues, or
    state explicitly you found none after thorough examination. Flag only issues
    that would make this fail under the contract — not style preferences.

    ARTIFACT: <ARTIFACT slot from the Review Packet>
    CONTRACT: <CONTRACT slot from the Review Packet>
```

*Optional cross-model:* for the highest-stakes calls, the user may run the same ARTIFACT+CONTRACT through an external CLI (e.g. `gemini`/`codex`, read-only sandbox, prompt via stdin). Offer it; never invoke an external CLI without explicit user authorization. Default is the native opus reviewer.

### 4. RECONCILE — fold findings back (you're still the orchestrator)
Re-read the artifact against each finding; don't rubber-stamp the reviewer. Classify in precedence order: **(1) contract misread** (your contract was unclear → fix it, re-loop) · **(2) valid + actionable** (change the artifact, re-loop) · **(3) valid trade-off** (real but not worth fixing → document it for the user) · **(4) noise** (correct under context the reviewer lacked → note, move on).

### 5. STOP
Stop when the next cycle returns only trivial/known findings, **or** 3 cycles are done (escalate to the user — don't grind a fourth), **or** the user says "ship it". Three unresolved cycles is information about the artifact, not a reason to keep looping.

## Red flags

- Spawning a reviewer for a one-line rename or formatting change.
- Prompting "is this good?" instead of "find what's wrong."
- Passing the CLAIM or your reasoning to the reviewer.
- Treating reviewer output as a verdict without re-reading the artifact.
- **Doubt theater:** 2+ cycles with substantive findings, zero classified actionable — you're validating, not doubting. Stop and escalate.
- Doubting only after committing — that's `/verify`, not in-flight doubt.

## Verification

- [ ] Each non-trivial decision was named as a CLAIM before it stood.
- [ ] The reviewer received the Review Packet (ARTIFACT + CONTRACT, two slots only) — not the CLAIM or your reasoning.
- [ ] The prompt was adversarial ("find issues"), not validating.
- [ ] Findings were classified against the artifact (misread / actionable / trade-off / noise).
- [ ] A stop condition was met (trivial findings, 3 cycles, or user override).
