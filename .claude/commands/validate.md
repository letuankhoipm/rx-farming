---
description: Adjudicate your evidence/reasoning against a /review finding and produce a final verdict for discussion with the reviewer
argument-hint: [<pr-number> ["<evidence and reasoning>"]] | --report <path> "<evidence>" [--evidence-file <path>] [--finding <n>] [--single-pass] [--no-export] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*), Bash(gh:*), Read
---

# Validate a Review Finding

You disagree with one or more findings from `/review` and have evidence or reasoning for why. This command does **not** re-review the code — it takes the original finding(s), your counter-evidence, and a fresh, independent read of the current code, then renders a per-finding verdict you can bring back to the reviewer. Chat output only — never posts to GitHub, never edits code.

Run with **no arguments** (`/validate`) to skip specifying a PR or evidence by hand: the command resolves the PR for the current branch via `gh`, pulls every unresolved review comment/thread and open `CHANGES_REQUESTED` review, and assesses each one against the code currently at HEAD — see **Auto-Detect Mode** below.

**Bias mitigation is structural, not just instructional**: both the reviewer's original claim and your rebuttal are extracted into atomic claims and confidence-gated by the *same* rubric before anyone weighs them (Phase 2), and the verdict itself is produced by two independent adjudicators running blind to each other, anonymized so neither knows which side is "the reviewer" and which is "the user" (Phase 3) — disagreement between them is a bias signal, not noise, and gets reconciled by a third, fresh chair rather than silently averaged (Phase 4).

## Usage

```bash
/validate                                           # Auto-Detect mode: resolve PR from current branch, gather unresolved feedback, assess vs. current HEAD
/validate 123 "Finding #2 is wrong — retries were already added in RetryPolicy.cs:40"
/validate 123 --evidence-file notes.md              # Long-form evidence from a file
/validate 123 --finding 2 "..."                     # Limit to one finding, skip the rest
/validate 123 --single-pass "..."                   # Skip the double-blind check (one verifier pass)
/validate --report planning/PROJ-42/review.md "..." # Adjudicate a saved local review report instead of a posted PR review
/validate --help                                    # Show this help
```

## Flags

| Flag | Description |
|------|-------------|
| *(no arguments)* | **Auto-Detect mode** — resolve the PR from the current branch, gather all unresolved review feedback, and assess it against current HEAD (no evidence text needed) |
| `<pr-number>` | GitHub PR whose posted `/review --pr` comments are the findings source |
| `--report <path>` | Use a saved local `/review` report file instead of a GitHub PR |
| `--evidence-file <path>` | Read your evidence/reasoning from a file instead of inline text |
| `--finding <n>` | Only adjudicate finding #n (as numbered in the original review); default is all findings |
| `--single-pass` | Skip the second blind adjudication pass and the reconciliation phase — one verifier pass, cheaper, for low-stakes disputes |
| `--no-export` | Skip writing the verdict to the ticket folder; chat output only |
| `--model <tier>` | Override model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) for the adjudication phase |
| `--help` | Show this help |

Provide exactly one of `<pr-number>` or `--report <path>`, with evidence (inline text or `--evidence-file`) — **or** provide neither and let Auto-Detect mode resolve the PR and gather findings itself.

### Auto-Detect Mode (no arguments)

When invoked as bare `/validate`, the command doesn't wait for a human rebuttal — it treats **"the code as it stands right now"** as the counter-evidence and checks whether each still-open piece of review feedback has already been overtaken by later commits:

1. Resolve the current branch and its PR via `gh` (see Phase 1) — stop if no open PR is found for the branch.
2. Fetch every unresolved review thread/comment and every `CHANGES_REQUESTED` review that hasn't been dismissed — these become the findings in scope (equivalent to running with all of them under `--finding`).
3. If nothing is unresolved, report that cleanly (see Error Recovery) instead of forcing a verdict.
4. Proceed through Phases 2-5 exactly as in PR mode, except Claim Set 2 (the rebuttal) is derived by reading the current file at the cited location and reasoning about whether the finding still applies — not from user-typed text.

`--finding`, `--single-pass`, `--no-export`, and `--model` all still apply in Auto-Detect mode.

By default, the verdict is written to `planning/<TICKET-ID>/validate.md` (ticket ID extracted from the current branch) so `/resolver` can read it with `--verdict-file`. Pass `--no-export` to suppress this.

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Gather (PR comments / report + current code) | haiku (via `scout`) | `gh` retrieval, read files at cited lines |
| Claim extraction + confidence gate | sonnet | Score both sides' claims on the same rubric |
| Adjudication, pass 1 + 2 (blind) | sonnet x2 (`verifier`) | Independent verdicts, parallel, no cross-contamination |
| Reconciliation (only if the two passes disagree) | opus (`deep-analyst`) | Fresh chair — resolves the disagreement, doesn't average it |

Priority: `--model` flag > `vloop.json > modelRouting.commandOverrides.validate` > `modelRouting.defaultModel` > `sonnet`. All phases run as subagents with an explicit `model`. `--single-pass` drops the second verifier and the reconciliation phase (cost: 1 sonnet spawn instead of 2 + a conditional opus spawn).

## Safety Guard

> **MANDATORY: Follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

This command is **read-only** — it reads GitHub/local reports and code, and writes nothing. No protected actions require confirmation. It never posts to GitHub and never edits files; use `/review --pr <n>` yourself if you want the outcome posted.

## Phase 0: Confidence Gate (MANDATORY)

Before any action phase: read `skills/confidence-gate/SKILL.md`, state a confidence score (1-10), then pick the execution strategy per `skills/smart-routing/SKILL.md` — 1-4 stop and list the missing data; 5-6 break into smaller validated steps; 9-10 mechanical → delegate to `scout` (haiku). Do not start Phase 1 without stating the score.

## Workflow

### Phase 1: Gather (scout, haiku)

**Auto-Detect mode** (no arguments):
```bash
git rev-parse --abbrev-ref HEAD                                     # current branch → ticket ID
gh pr view --json number,title,headRefName                          # resolve the PR for the current branch
gh api repos/{owner}/{repo}/pulls/<number>/comments                 # inline review comments
gh api graphql -f query='
  query($owner:String!,$repo:String!,$pr:Int!) {
    repository(owner:$owner, name:$repo) {
      pullRequest(number:$pr) {
        reviewThreads(first:100) {
          nodes { isResolved comments(first:10) { nodes { body path line author { login } } } }
        }
        reviews(first:50, states:CHANGES_REQUESTED) {
          nodes { body author { login } state }
        }
      }
    }
  }' -f owner=<owner> -f repo=<repo> -F pr=<number>                 # unresolved threads + open change-requests
```

Filter to `reviewThreads` where `isResolved: false` and `reviews` still in state `CHANGES_REQUESTED` — these are the findings in scope. If `gh pr view` finds no open PR for the current branch, stop and report that (see Error Recovery); do not fall back to guessing a PR number.

**PR mode** (`<pr-number>`):
```bash
git rev-parse --abbrev-ref HEAD                          # branch → ticket ID
gh pr view <pr-number> --json title,number,headRefName
gh api repos/{owner}/{repo}/pulls/<pr-number>/comments   # inline findings /review posted
gh pr view <pr-number> --json reviews                    # top-level review body + verdict
```

Extract the ticket ID from the branch per `vloop.json > conventions.branchFormat` (`{type}/{ticket}/{description}`) — `fix/PMS-1680/press-kit-redesign` → `PMS-1680`. Validate against `tracker.ticketPattern`. If the branch has no ticket ID and `--no-export` is not set, warn and continue — the export will be skipped with a note.

Reconstruct each finding as: `no. | file | line | severity | issue | suggestion` (same shape `/review` emits). If nothing was posted (e.g. the review only ran with `--dry-run`), report that and require `--report` instead.

**Report mode** (`--report <path>`): read the file directly — it must contain a `/review`-shaped findings table.

For every finding in scope (all, or just `--finding <n>`), read the current file at the cited line (`git show HEAD:<file>` or `Read`) so the adjudicator compares evidence against the **current** code, not a stale diff.

### Phase 2: Confidence-Gated Claim Extraction (bias mitigation)

Read the evidence (inline `$ARGUMENTS` text or `--evidence-file`). If it doesn't explicitly reference a finding number, match it to the most relevant finding(s) by file/line/topic. Evidence that doesn't match any finding in scope is carried forward as a general note, not discarded.

**In Auto-Detect mode there is no user-typed evidence.** Instead, read the current file at each finding's cited `file:line` and construct Claim Set 2 yourself: does the code at HEAD still exhibit the issue, or has a later commit already addressed it? Anchor every claim to what you can see right now (e.g. "line 40 now wraps this in a retry loop added in commit X") — an unanchored "looks fine now" scores ≤4 under the same gate as any other unsupported claim.

**Apply `skills/confidence-gate/SKILL.md`'s 1-10 scale to both sides, identically** — this is the actual bias-mitigation mechanism, not a preamble to it. The point is to stop either side winning on rhetoric: a confident-sounding assertion with no anchor scores the same as a hedge with no anchor.

1. **Extract atomic claims** from the reviewer's original finding, and separately from the user's evidence. One claim = one checkable statement (e.g. "the retry loop at RetryPolicy.cs:40 already handles this" is one claim; do not bundle several).
2. **Score each claim 1-10**, using the confidence-gate dimensions reframed for evidence anchoring rather than task-readiness:
   - **9-10**: directly verifiable at a cited `file:line` or command output you can see right now
   - **7-8**: reasonable inference from visible code, one small gap
   - **5-6**: plausible but unverified — no citation, or citation doesn't quite say what's claimed
   - **1-4**: unsupported assertion, contradicted by the current code, or cites a file/line that doesn't say what's claimed (or doesn't exist)
3. **Score claims one at a time, blind to which side "wins"** — do not read the whole exchange and back-fill scores to match a gut verdict; that's the anchoring bug this phase exists to prevent.
4. **The Gate**: any claim scoring ≤4 is flagged `[UNSUPPORTED]` and excluded from what Phase 3 weighs — from *either* side. A reviewer finding that turns out to rest entirely on unsupported claims should carry no more weight than an unsupported rebuttal.

Produce a compact **Dispute Digest** (bound to ~1k tokens/finding) — this, not raw gather output or the original prose, is what Phase 3 reads. Claims are anonymized as "Claim Set 1" / "Claim Set 2" (not "Reviewer" / "User") so Phase 3 can't defer to perceived authority:

```
### Finding <n> — <file>:<line> (<severity>: <issue>)
Current code at <file>:<line>: <snippet>

Claim Set 1 (original finding):
- <claim> — confidence <n>/10 <[UNSUPPORTED] if ≤4>

Claim Set 2 (rebuttal):
- <claim> — confidence <n>/10 <[UNSUPPORTED] if ≤4>
```

### Phase 3: Independent Blind Adjudication

Two `verifier` subagents adjudicate the **same** Dispute Digest entry, **in parallel, blind to each other's output** — neither sees the other's verdict or reasoning before producing its own. This is the actual "A/B" check: not two different disputes, but two independent readings of one, to catch a verdict that only one framing would produce. Skip pass 2 (and Phase 4) when `--single-pass` is set.

```
Agent tool call (spawn both in the same message, in parallel):
  subagent_type: "verifier"
  prompt: |
    You are adjudicating a disputed code-review finding between two anonymized claim sets.
    You do not know which set is the original reviewer and which is the rebuttal — evaluate
    on the evidence alone, not on any assumption about authority or who is "supposed" to be right.

    ## Disputed Finding
    <inject: one entry from the Dispute Digest — gated claims only, [UNSUPPORTED] ones excluded from weighing but shown for transparency>

    Render a verdict:
    - UPHELD — Claim Set 1 (the finding) stands; Claim Set 2 doesn't refute it.
    - OVERTURNED — Claim Set 2 disproves Claim Set 1; the finding should be withdrawn.
    - PARTIALLY VALID — the finding is correct in principle but the severity/suggestion
      needs adjusting given Claim Set 2.
    - NEEDS MORE INFO — neither claim set has enough gated (non-[UNSUPPORTED]) evidence to decide;
      state exactly what evidence would resolve it.

    Show your reasoning citing the current code (file:line) and specific claims by their
    confidence scores — do not just assert the verdict. Do not soften a verdict to avoid
    conflict; the reviewer on the other end needs an honest read.

    End with exactly one line: `Verdict: UPHELD | OVERTURNED | PARTIALLY VALID | NEEDS MORE INFO`
```

**Agreement check**: if both passes return the same verdict, that's the result — report it with "Agreement: 2/2 independent passes" as the confidence signal (this replaces a single-pass assertion with actual corroboration). If they disagree, proceed to Phase 4 — do **not** average the two or silently pick one; a split verdict is itself information about how contestable the finding is.

### Phase 4: Reconciliation (only on disagreement between Phase 3's two passes)

A **fresh chair** (`deep-analyst`, opus) that authored neither pass 1 nor pass 2 resolves the split — by weighing evidence, not by tallying votes:

```
Agent tool call:
  subagent_type: "deep-analyst"
  prompt: |
    Two independent adjudicators disagreed on this disputed code-review finding. You did not
    write either verdict — reconcile using the evidence, not by averaging or defaulting to a tie-break.

    ## Disputed Finding
    <inject: the same Dispute Digest entry Phase 3 saw>

    ## Pass 1 verdict + reasoning
    <inject>

    ## Pass 2 verdict + reasoning
    <inject>

    State which pass's reasoning holds up against the current code and the gated claims, and why
    the other pass's reasoning doesn't. If neither fully holds up, say so and render NEEDS MORE INFO
    rather than forcing a decision the evidence doesn't support.

    End with exactly one line: `Verdict: UPHELD | OVERTURNED | PARTIALLY VALID | NEEDS MORE INFO`
```

### Phase 5: Deliver

Output the verdict to chat:

```markdown
## Validation Verdict — PR #<n> (or <report path>)

| # | File:Line | Original Finding | Your Evidence | Verdict | Agreement | Reasoning |
|---|-----------|-------------------|----------------|---------|-----------|-----------|

`Agreement` is `2/2` (both passes concurred), or `reconciled` (passes split — chair resolved, see below).

### Claims Excluded by the Gate
- Finding <n>, Claim Set <1|2>: "<claim>" — <n>/10, excluded as unsupported

### Split Verdicts (Phase 3 disagreed — chair reconciliation)
- Finding <n>: Pass 1 said <verdict>, Pass 2 said <verdict> → reconciled: <verdict> — <why>

### Suggested Reply (per overturned/partially-valid finding)
> <first-person draft reply text the user can paste into the PR discussion thread>

### Unresolved (NEEDS MORE INFO)
- Finding <n>: <what evidence would settle it>

### Summary
| Upheld | Overturned | Partially Valid | Needs More Info | Reconciled |
|--------|------------|------------------|------------------|------------|
```

Suggested-reply text is drafted in first person as the user's own words (per [SAFETY-GUARD.md](../SAFETY-GUARD.md) authorship rules) — never phrased as coming from an AI.

**Export** (skip when `--no-export` or no ticket ID found in Phase 1):

Write the full verdict above to `planning/<TICKET-ID>/validate.md` (path from `vloop.json > directories.planning`), creating the folder if it does not exist. Prepend a header row so `/resolver` knows what PR and branch it came from:

```markdown
<!-- validate: pr=<n> branch=<branch> date=<ISO date from git log -1 --format=%cI> -->
```

Confirm the write with a single line: `Verdict saved to planning/<TICKET-ID>/validate.md — pass this path to /resolver with --verdict-file if needed.`

## Error Recovery

- **No open PR for the current branch (Auto-Detect mode)** → `gh pr view` found nothing. Push the branch and open a PR first, or pass `<pr-number>`/`--report <path>` explicitly if you meant a different PR.
- **No unresolved feedback found (Auto-Detect mode)** → every review thread is resolved and no review is in `CHANGES_REQUESTED` state. Report that plainly ("nothing outstanding to assess") instead of forcing a verdict on empty input.
- **No posted review found (PR mode)** → the PR has no `/review --pr` comments (e.g. it ran with `--dry-run`, or a different reviewer posted). Re-run `/review --pr <n>` (without `--dry-run`) first, or pass `--report <path>` with a saved local report.
- **Finding number not found** → list the findings actually present and ask which one was meant.
- **Evidence doesn't match any finding** → adjudicate it as a general note against the overall verdict rather than discarding it; say so explicitly in the report.
- **PR/report not found** → verify `gh pr view <n>` / the report path exists.
- **All claims on one side gated out (all ≤4)** → don't force a verdict off nothing; render NEEDS MORE INFO and say explicitly that the side had no claims survive the gate.
- **Phase 3 passes disagree and `--single-pass` was set** → this can't happen (Phase 4 only exists when there are two passes to reconcile); if evidence is thin enough to worry about disagreement, don't use `--single-pass`.
- **Branch has no ticket ID** → deliver the verdict to chat normally; skip the export and note the omission. Pass `--no-export` explicitly to suppress the warning on branches that intentionally carry no ticket (e.g. `main`, `hotfix-*`).

## Integration

- Consumes findings produced by **`/review --pr <n>`** (or a saved local review report).
- Uses the **verifier** persona (same fresh-context, evidence-first discipline as `/verify` Phase 4) so neither adjudication pass is the agent that authored the original finding.
- Claim confidence scoring reuses **`skills/confidence-gate/SKILL.md`**'s 1-10 scale (not a separate 0-1 scale) so the gate stays consistent with every other command in this repo.
- The blind double-pass + chair-on-disagreement structure mirrors this repo's existing bias-mitigation patterns (`skills/council/SKILL.md`'s "independent positions, blind, then neutral chair preserving dissent"; `skills/doubt-driven/SKILL.md`'s fresh-reviewer-to-disprove) applied to a two-sided dispute instead of a multi-lens decision.
- Output is a discussion aid for the human reviewer — does not post to GitHub or modify code. Once you've settled the dispute with the reviewer, apply any resulting code changes yourself and re-run `/review --pr <n>`.
- **Feeds `/resolver`**: the exported `planning/<TICKET-ID>/validate.md` is the file `/resolver` reads via `--verdict-file`. If you skip the export (`--no-export`) or the session is cleared, pass that path explicitly when you run `/resolver`, or re-run `/validate` to regenerate it.
