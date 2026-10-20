---
description: Ship a verified ticket - create branch, commit, push, and open PR (requires /verify PASS)
argument-hint: <ticket-id> [--no-push] [--draft] [--dry-run] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*), Bash(gh:*), Bash(node:*), Bash(acli:*), AskUserQuestion
disable-model-invocation: true
---

# Ship Ticket

This command must be invoked explicitly with `/ship` — it will not be auto-run by Claude. An optional Stop-hook verify gate (`vloop.json > verifyGate.enabled`) can additionally enforce the verification requirement.

Create branch, commit, push, and open a PR for a ticket that has already passed `/verify`.

## Usage

```bash
/ship <TICKET-ID>              # Full ship: branch → commit → push → PR
/ship <TICKET-ID> --dry-run    # Preview all git/PR actions without writing
/ship <TICKET-ID> --no-push    # Commit locally only, skip push and PR
/ship <TICKET-ID> --draft      # Open PR as draft
/ship --help                 # Show this help
```

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display this help documentation |
| `--dry-run` | Preview branch/commit/push/PR with zero git writes |
| `--no-push` | Commit locally; skip push and PR creation |
| `--draft` | Open PR as draft (`gh pr create --draft`) |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phase 1: Preflight | haiku (scout) | git status, conventions, detect state |
| Phase 3: Commit message | sonnet | Generate conventional commit text |
| Phase 4: PR body | sonnet | Summarise planning docs + verify verdict |
| Everything else | haiku | Mechanical git/gh operations |

All phases run as subagents with explicit `model` parameter.

## Safety Guard

> **MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

**Protected actions (require explicit user confirmation before execution):**
- Creating or switching git branches
- Running `git commit`
- Running `git push`
- Running `gh pr create`
- Moving the ticket to Code Review (Phase 4.4 asks with `AskUserQuestion`)

**`--dry-run` previews all of the above with zero git writes.**

---

## Phase 0a: Verification Gate (HARD STOP)

The single source of truth is the first line of `planning/$ARGUMENTS/verify-report.md`, written by `/verify` Phase 5.

1. Read `planning/$ARGUMENTS/verify-report.md`. Require the first line to be **exactly** `Overall: PASS` (not `PARTIAL`, not `FAIL`, not the `PASS | PARTIAL | FAIL` placeholder). If the file is absent, or the line is `PARTIAL`/`FAIL`, or there is no exact `Overall: PASS` line → **STOP**.
2. Freshness: if the report has a `Verified-Against: <sha>:<diff-hash>` line, recompute `git rev-parse HEAD` + `git diff HEAD -- . ':(exclude)planning' | git hash-object --stdin` (the same `planning/`-excluded form `/verify` stamps) and compare. On mismatch the PASS is **stale** (source outside `planning/` changed after verifying) → **STOP** and tell the user to re-run `/verify $ARGUMENTS`.

(`.github/copilot/workflow-state/$ARGUMENTS.json` may mirror the verdict for `/status`, but it is **advisory** — the report's `Overall:` line governs.)

On STOP, print:

```
Verification missing or failed for $ARGUMENTS.

Run /verify $ARGUMENTS first.
If it failed, loop with /fix, /test, or /implement (resumes unchecked tasks), then re-verify.
NEVER ship without a PASS.
```

Do not proceed to Phase 0b or beyond until a PASS is confirmed.

---

## Phase 0b: Confidence Gate (MANDATORY)

Before any action phase: read `skills/confidence-gate/SKILL.md`, state a confidence score (1–10), then pick the execution strategy per `skills/smart-routing/SKILL.md` — 1–4 stop and list missing data; 5–6 break into smaller validated steps; 9–10 mechanical → delegate to `scout` (haiku). Do not start Phase 1 without stating the score.

---

## Phase 1: Preflight (scout)

```
Agent tool call:
  subagent_type: "scout"
  prompt: |
    Preflight check for shipping ticket $ARGUMENTS.

    1. Run: git status --porcelain
    2. Run: git branch --show-current
    3. Run: git log --oneline -5
    4. Check whether a branch named with $ARGUMENTS already exists:
         git branch --list "*$ARGUMENTS*"
    5. Read planning/$ARGUMENTS/technical-design.md (first 40 lines) — extract type, scope, short description.
    6. Read planning/$ARGUMENTS/verify-report.md (last 20 lines) — confirm PASS verdict; note any caveats.
    7. Read vloop.json (if present) for branchNaming / commitConventions overrides.
    8. Detect the base branch: git remote show origin | grep "HEAD branch" (fallback: main)
    9. Fetch and measure divergence from that base — READ-ONLY, never merge:
         git fetch origin <base>
         git log --oneline HEAD..origin/<base>     # commits we are BEHIND
         git diff --name-only HEAD...origin/<base> # files changed on base since we branched
    10. List this branch's own changed files: git diff --name-only origin/<base>...HEAD

    Return compact digest:
    - current_branch, dirty_files (list), existing_ticket_branch (name or null)
    - base_branch, behind_count, base_changed_files (list)
    - our_changed_files (list)
    - overlap_files: files in BOTH base_changed_files and our_changed_files (conflict risk)
    - suggested_branch: <type>/<ticket-id>/<slug>
    - suggested_type: feat|fix|docs|chore|refactor|test|perf|build|ci|deps
    - suggested_scope: api|auth|logging|database|frontend|backend|infra|helm|deployment|monitoring|tests|cicd (or null)
    - verify_verdict: PASS|FAIL
    - short_description: ≤6 words from design title
```

After the scout returns, present the digest and proposed branch/commit plan to the user. Pause here if `--dry-run` — print the full preview and stop.

---

## Phase 1b: Sync With Base (prevents post-ship conflicts)

A PR opened from a branch that is behind its base is the main source of conflicts
discovered *after* shipping, when they are most expensive. Resolve divergence here, on
your branch, while the change is still fresh — not in the PR after review has started.

Read `behind_count` and `overlap_files` from the Phase 1 digest:

| Digest state | Action |
|---|---|
| `behind_count == 0` | Proceed — branch is current. |
| behind, `overlap_files` empty | Sync (below). Low risk: base touched different files. |
| behind, `overlap_files` non-empty | **Stop and tell the user which files will conflict** before syncing. |

Syncing rewrites or adds history, so it is never silent — present the command and the
consequence, then wait for the user to choose:

```bash
git merge origin/<base>      # safest: preserves your commits, adds a merge commit
git rebase origin/<base>     # linear history, but rewrites commits already pushed
```

Prefer `merge` when the branch is already pushed (a rebase would force-push over a
published branch, which SAFETY-GUARD.md gates). Prefer `rebase` only for a local branch.

**After any sync that pulled in changes, the previous PASS is stale** — the verdict was
produced against different code. Re-run `/verify $ARGUMENTS` and require a fresh PASS
before continuing. Do not carry the old verdict forward.

---

## Phase 2: Branch

**Skip if** scout reports `existing_ticket_branch` matches `$ARGUMENTS` AND that is the current branch.

Branch naming convention: `<type>/<ticket-id>/<short-description>`

```bash
# Create and switch (if not already on ticket branch)
git checkout -b <suggested_branch>

# If branch already exists remotely:
git checkout <suggested_branch>
```

Present proposed branch name → wait for user confirmation → execute.

---

## Phase 3: Commit

```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Generate a conventional commit message for ticket $ARGUMENTS.

    Context (inject from Phase 1 digest):
    - type: <suggested_type>
    - scope: <suggested_scope>
    - short_description: <short_description>
    - verify_verdict: PASS
    - Relevant changes from: git diff HEAD --stat

    Format:
    <type>(scope): <short description>

    <body — what changed and why, bullet points>

    Refs: $ARGUMENTS

    Rules:
    - Subject line ≤72 chars
    - Body explains the "why", not just "what"
    - No period at end of subject
    - Use imperative mood ("add", not "added")

    Return ONLY the commit message text, no commentary.
```

Present generated commit message + `git diff HEAD --stat` → wait for user confirmation → execute:

```bash
git add -p   # user already staged, or prompt to stage all tracked changes
git commit -m "<generated message>"
```

**Error**: nothing to commit → report "Nothing staged. Use `git add <file>` then re-run `/ship $ARGUMENTS`."

---

## Phase 4: Push and PR

Skip entirely if `--no-push`.

### 4.0 Scope Audit (the PR carries this task's changes only)

A PR must contain the changes for `$ARGUMENTS` and nothing else. Unrelated edits riding
along make review harder, widen the blast radius of a revert, and are a common cause of
conflicts with other people's branches.

```bash
git diff --name-only origin/<base>...HEAD
```

Every file in that list must trace to this ticket. Flag anything that does not:

| Found | Action |
|---|---|
| Drive-by formatting / unrelated refactor | Revert it here — it belongs in its own PR. |
| Unrelated file picked up by a broad `git add` | Unstage and revert it. |
| Generated artifacts not caused by this change | Rebuild from a clean base; do not hand-edit. |
| Local-only config (`.claude/settings.local.json`, editor files, `*.bak`) | Remove from the PR; add to `.gitignore` if it recurs. |
| Secrets or credentials | **Stop.** Do not push. Rotate the credential first. |

This is [Surgical Changes](../CLAUDE.md) applied at the PR boundary: every file in the
diff should trace directly to the ticket. If a file genuinely must change for an unrelated
reason, say so explicitly in the PR body rather than letting the reviewer discover it.

Present the file list and any flags to the user before pushing.

### 4.1 Push

```bash
git push -u origin <branch>
```

**Error recovery:**

| Error | Action |
|-------|--------|
| Push rejected (non-fast-forward) | `git pull --rebase origin <branch>` then retry push |
| `gh: not authenticated` | Run `gh auth login` and retry |
| Permission denied | Verify SSH key or HTTPS token, then retry |

### 4.2 Generate PR Body

```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Generate a PR body for ticket $ARGUMENTS.

    Read (if present):
    - planning/$ARGUMENTS/analysis.md
    - planning/$ARGUMENTS/technical-design.md
    - planning/$ARGUMENTS/verify-report.md

    Produce markdown:
    ## Summary
    - <3–5 bullet points covering what changed and why>

    ## Verification
    - Overall: PASS (from verify-report)
    - <key checks that passed>

    ## Related
    - Closes $ARGUMENTS

    Keep it concise — ≤200 words total.
```

### 4.3 Create PR

```bash
# Ensure the agent-drafted label exists (idempotent, ignore failure)
gh label create agent-drafted --color 5319e7 \
  --description "PR drafted by an AI agent via vloop" 2>/dev/null || true

gh pr create \
  --title "<type>(scope): <short description>" \
  --label agent-drafted \
  --body "$(cat <<'EOF'
<generated PR body>

> 🤖 Agent-drafted via vloop `/ship` — verification verdict: PASS
EOF
)" \
  [--draft]   # if --draft flag passed
```

PR title format: `<type>(scope): <short description>` — must match conventional commit format (CI-enforced).

The `agent-drafted` label makes the agent-first PR share measurable (maturity metric: >20% of PRs agent-drafted). Never strip it.

**If PR already exists:**
```bash
gh pr view --web   # open existing PR in browser
```
Report the existing PR URL and stop without error.

### 4.4 Move the Ticket to Code Review (ask first)

Skip when the tracker is `none` or no PR was created. Otherwise ask with one `AskUserQuestion` (single select):

- question: `PR is open. Move $ARGUMENTS to "<target>"?` — `<target>` = `tracker.transitions.review`, else `Code Review`
- options: `Yes, move to <target>` · `No, keep the current status`

On **Yes**, run (locate the script as `/implement` Phase 2 does):
```bash
node "<plugin-root>/scripts/tracker-start.mjs" $ARGUMENTS --status "<target>" --from-any
```
Show its one line (`transitioned` / `skip` / `failed — …`) and **continue whatever it says** — a missing
transition never undoes the ship. On **No**, move nothing.

---

## Phase 5: Update Workflow State

`/ship` is the one unconditional writer of workflow state (other commands write it only with `--sync-state`): a shipped ticket must never read as in-progress. Update `.github/copilot/workflow-state/$ARGUMENTS.json` — set `phase = "done"` and add `git` section. Shape must conform to `schemas/workflow-state.schema.json`:

```json
{
  "phase": "done",
  "git": {
    "branch": "<branch>",
    "commit": "<sha>",
    "pr": "<PR URL>"
  }
}
```

Merge into existing state file (preserve all other keys). If `--no-push`, omit `pr` key and set `phase = "committed"`.

---

## Output Summary

```
| Step        | Status | Details                        |
|-------------|--------|--------------------------------|
| Verify Gate | PASS   | from workflow-state / report   |
| Branch      | ✅     | feat/$ARGUMENTS/<slug>         |
| Commit      | ✅     | abc1234                        |
| Push        | ✅     | origin/<branch>                |
| PR          | ✅     | https://github.com/.../pull/N  |
| Ticket      | ✅     | → Code Review / kept / failed  |
| State       | ✅     | phase = done                   |
```

`--dry-run` prints the same table with `[dry-run]` in every Status cell and makes zero git writes.

---

## Integration

- **Upstream**: `/verify $ARGUMENTS` must produce a PASS before `/ship` will proceed.
- **Downstream**: run `/clean $ARGUMENTS` to remove planning artefacts; run `/status $ARGUMENTS` to confirm `phase = done`.
- **Loop on failure**: `/fix` or `/test` or `/implement` → `/verify` → `/ship`.
