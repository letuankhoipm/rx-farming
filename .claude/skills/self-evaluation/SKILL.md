---
name: self-evaluation
description: Self-rate finished output on 5 axes (accuracy, completeness, clarity, actionability, conciseness) with evidence after non-trivial code, multi-step workflows, or analysis. Reflection, not a gate.
---

# Self-Evaluation

After finishing a non-trivial task, pause and rate your own output against a 5-axis rubric **before the user has to**. This is a reflection step that catches omissions and overconfidence — it is **not** a pass/fail gate and never replaces `/verify`'s independent adjudication. Adapted from ECC's `agent-self-evaluation`.

## When to activate

- After writing code spanning 3+ files or ~50+ lines
- After a multi-step workflow (implement → test → review)
- After a debugging session that took 3+ attempts
- After a design doc, ADR, or written analysis
- When the user asks "how good was that?" / "rate yourself"

Skip for trivial edits, single-line answers, and pure gathering.

## The 5 axes

| Axis | Question | What it catches |
|------|----------|-----------------|
| **Accuracy** | Are the facts, APIs, and outputs correct? | Hallucinated APIs, wrong syntax, false claims |
| **Completeness** | Did it cover everything asked? | Missed edge cases, unhandled errors, skipped subtasks |
| **Clarity** | Is it understandable and well-structured? | Jargon without definition, rambling, missing context |
| **Actionability** | Can the user act on it immediately? | Vague "you should X" with no how, no verification path |
| **Conciseness** | Minimum tokens needed? | Redundancy, over-explanation, filler |

## Scoring (1–5)

```
5 — Exceptional: no reasonable improvement
4 — Strong: minor polish possible
3 — Adequate: a real gap a reviewer would flag
2 — Weak: a notable omission or error
1 — Poor: fails the axis
```

**Each score needs one line of concrete evidence** — not "Accuracy: 4" but "Accuracy: 4 — verified the API name against the docs; did not run the snippet."

## Acting on the result

- **Any axis ≤ 2** → fix it *before* handing off; do not present sub-2 work as done.
- **Accuracy ≤ 3** → re-check the specific claim; flag remaining uncertainty to the user.
- **Conciseness low** → trim before responding, don't apologise for length after.
- Otherwise → note the weakest axis to the user in one line so they know where to look.

## Output

Keep it compact — a scorecard, not an essay:

```
### Self-eval
| Axis | Score | Evidence |
|------|-------|----------|
| Accuracy      | 4 | API verified vs docs; snippet not executed |
| Completeness  | 3 | error path for empty input not handled |
| Clarity       | 5 | — |
| Actionability | 4 | included exact command to verify |
| Conciseness   | 4 | — |

Weakest: Completeness — adding the empty-input guard before handoff.
```

## Guardrails

- Reflection only — never overrides an independent `verifier` verdict.
- Evidence per axis, or omit the axis; no ungrounded self-praise.
- One scorecard per task, not per file.
