---
description: Resolve open questions in a ticket's spec - interactively work through [NEEDS CLARIFICATION] markers and ambiguities one question at a time, then update requirements
argument-hint: <ticket-id> [--ac-only] [--help]
allowed-tools: Read, Edit, AskUserQuestion, Bash(git:*), Bash(node:*), Bash(acli:*), Bash(gh:*)
---

# Clarify

Turn an under-specified ticket into a concrete one by resolving its open questions **before** design or implementation. Combines Spec Kit's `/clarify` (systematic ambiguity resolution) with the agent-skills `interview-me` pattern (one question at a time until ~95% confident). This is the active counterpart to `/plan`'s passive `[NEEDS CLARIFICATION]` markers — `plan` marks the gaps, `clarify` closes them.

## Usage

```bash
/clarify PROJ-3276            # Check AC format, interview to resolve open questions, update requirements.md
/clarify PROJ-3276 --ac-only  # Only the AC format check (advisory)
/clarify --help
```

`--help` must state: the AC format check is **advisory** — it writes nothing to the tracker,
never blocks a transition or merge, and exits 0 even when it flags.

## When to use

- After `/plan` left `[NEEDS CLARIFICATION]` markers or a non-empty `research.md` "Unresolved".
- For thin tickets or `tracker: none` briefs where requirements are vague.
- Skip when the spec is already concrete — don't interrogate a well-specified ticket.

`/plan` can chain into this automatically when its interview phase detects a thin ticket (confidence ≤ 6).

## Workflow

### Phase 0: Acceptance-criteria format check (advisory, read-only)

Flags AC that an agent could not implement from the ticket alone, before the ticket is delegated.

1. Fetch the ticket with its AC field. `jira`: `acli jira workitem view <id> --fields "key,description,<acField>" --json`,
   where `<acField>` is `vloop.json > tracker.fields.acceptanceCriteria` (default `description`).
   Other trackers: `tracker.commands.fetch` or the built-in fetch, reduced to `{"key","ac","description"}` JSON.
   `none`: the AC section of `planning/<id>/brief.md` as plain text.
2. Locate `lint-ac.mjs` exactly as `/learn` locates its writer: `${CLAUDE_PLUGIN_ROOT}/scripts/` →
   `.claude-plugins/vloop/scripts/` → `<plugin-root>/scripts/` from `opencode.json > skills.paths[0]`.
   Pipe the ticket JSON to `node "<path>" [--field <acField>]` on stdin.
3. Print its output unchanged: one `PASS` or `FLAG  <rule>  suggest: <rewrite>` line per AC bullet, then a
   `CLEAN`/`FLAGGED` summary. Rules: `empty`, `no-trigger`, `no-pass-condition`, `outcome-target`
   (percentage or date instead of an assertion), `vague`, and ticket-level `no-out-of-scope`.
4. Never write the suggestions to the tracker and never stop the workflow on a flag. Each FLAG becomes an
   open question for Phase 2. With `--ac-only`, stop here.

Rule changes are checked against `tests/fixtures/ac/` (10 bad tickets all flagged, 5 good all clean):
`node --test tests/ac-lint.test.mjs`.

### Phase 1: Collect the open questions (read-only)

Read `planning/<ticket-id>/requirements.md` and `research.md`. Build an ordered list of:
1. Explicit `[NEEDS CLARIFICATION]` markers, and each Phase 0 FLAG.
2. Implicit ambiguities — requirements that admit multiple valid interpretations (scope boundaries, error/edge behavior, data shape, auth, performance targets).

If there are none, report "Spec is already concrete — nothing to clarify" and stop. Without `planning/<id>/`, interview on the Phase 0 flags alone and write nothing back.

### Phase 2: Interview — one question at a time

For each open question, ask the user with `AskUserQuestion`, **one at a time**, most-blocking first. Each question offers 2–4 concrete options plus the implicit "Other". Carry prior answers forward so later questions narrow. Stop when every marker is resolved or the user says "enough" — aim for ~95% confidence, not exhaustiveness.

Reframe vague asks as testable success criteria as you go (e.g. "make it fast" → "list endpoint p95 < 300ms on 4G"). Confirm the reframing with the user rather than assuming the threshold.

### Phase 3: Write back (Safety Guard)

> Follows the [Safety Guard Protocol](../SAFETY-GUARD.md): present the diff and wait for explicit confirmation before editing.

After confirmation:
- Replace each `[NEEDS CLARIFICATION]` in `requirements.md` with the resolved requirement, adding/adjusting acceptance criteria (FR-/NFR-/SC-### numbering) so each is testable.
- Empty the resolved items from `research.md` "Unresolved" (or note the decision + who decided).

### Phase 4: Output

```markdown
## Clarify: <TICKET-ID> — N questions resolved

| # | Question | Decision |
|---|----------|----------|
| 1 | Routing level for multi-tenant | Header-based (X-Tenant-Id) |

requirements.md updated; research.md "Unresolved" now empty.
Next: `/analyze <id>` to confirm tasks cover the clarified requirements, then `/implement <id>`.
```
