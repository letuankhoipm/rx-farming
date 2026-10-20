---
description: Review code for quality and security — local working-tree changes (pre-commit) or a remote GitHub PR (--pr), with one shared review engine
argument-hint: [file-path | --staged | --all | --pr <number>] [--security] [--focus <scope>] [--approve] [--verbose] [--dry-run] [--model <cheap|mid|top>] [--council] [--debate] [--help]
allowed-tools: Bash(git:*), Bash(gh:*), Bash(dotnet:*), Bash(npm:*)
---

# Code Review

One review engine, two input modes:

- **Local mode** (default) — review your **working-tree changes** before commit (staged, all, or a path). Output to chat.
- **PR mode** (`--pr <number>`) — review a **remote GitHub PR**: fetch the diff via `gh`, pull linked-ticket context, and (after confirmation) post inline comments back to GitHub.

> Merges the former `/pr-review`. Native installs invoke it as `/vl:review`; see [Command naming](../docs/CONTRIBUTING.md#command-naming).

## Usage

```bash
/review                       # Review staged changes (local, default)
/review --all                 # Review all modified files (staged + unstaged)
/review src/Services/         # Review a specific path or file
/review --security            # Add OWASP + secrets scan
/review --pr 123              # Review remote PR #123 and post comments
/review --pr 123 --security   # PR review + security scan
/review --pr 123 --approve    # Auto-submit APPROVE if clean
/review --dry-run             # Findings only — no GitHub writes (PR mode)
/review --help                # Show this help
```

## Flags

| Flag | Description |
|------|-------------|
| `--pr <number>` | **PR mode** — review remote GitHub PR `<number>` instead of local changes |
| `--staged` | (local) Review only staged changes — the default |
| `--all` | (local) Review all modified files (staged + unstaged) |
| `--security` | Add the OWASP / secrets scan phase |
| `--focus <scope>` | Narrow review to a path or layer (e.g. `api`, `services`, `src/`) |
| `--approve` | (PR mode) Auto-submit APPROVE if no issues are found |
| `--verbose` | Full analysis detail per file |
| `--dry-run` | (PR mode) Print findings to chat but post nothing to GitHub |
| `--model <tier>` | Override model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) for all phases |
| `--council [--debate]` | Escalate a high-stakes review to a multi-lens council (see Phase 0) |
| `--help` | Show this help |

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Gather (local diff / PR fetch + ticket) | haiku (via `scout`) | git/`gh` retrieval, ticket + planning docs |
| Code review analysis | sonnet (parallel wave) | quality, patterns, error handling, acceptance criteria |
| Security scan (`--security`) | opus (via `deep-analyst`) | OWASP + secrets detection |
| Automated checks (local) / Post (PR) | haiku (via `scout`) | lint/format/build, or posting one review (status body + per-finding inline comments) via `gh api .../reviews` |

Priority: `--model` flag > `vloop.json > modelRouting.commandOverrides.review` > `modelRouting.defaultModel` > `sonnet`. **All phases run as subagents** with an explicit `model`.

## Safety Guard

> **MANDATORY: Follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

Review **analysis** is read-only and never needs confirmation (local mode writes nothing). **PR mode posting is protected** — the findings are already visible in the chat report (Output section), so do NOT reprint them; confirm via **`AskUserQuestion`** (per SAFETY-GUARD confirmation channels — no printed confirmation block):

> **Question:** "Post review to PR #N — verdict `<VERDICT>`, `<K>` inline comments?"
> Options: `Post all (Recommended)` · `Blocker/High only` · `Verdict only (no inline comments)` · `Cancel`

Proceed only on a non-Cancel selection. `--dry-run` posts nothing and skips the question.

## Phase 0: Confidence Gate (MANDATORY)

Before any action phase: read `skills/confidence-gate/SKILL.md`, state a confidence score (1-10), then pick the execution strategy per `skills/smart-routing/SKILL.md` — 1-4 stop and list the missing data; 5-6 break into smaller validated steps; 9-10 mechanical → delegate to `scout` (haiku). Do not start Phase 1 without stating the score.

**Council escalation (`--council`):** for a high-stakes or multi-faceted decision — or a high-but-contested gate — convene a multi-lens council before acting per `skills/council/SKILL.md` (independent expert positions → neutral synthesis preserving dissent). Add `--debate` for one bounded cross-examination round.

## Phase 1: Gather (mode-specific)

**Local mode** (`scout`, haiku) — select files and capture the diff:
```bash
git diff --cached --name-only          # --staged (default)
git diff --name-only HEAD              # --all
git diff --cached -- '*.cs' '*.ts'     # path/type filter
```
Selection: `--staged` (default) → staged only · `--all` → staged + unstaged · `<path>` → that file/dir. Detect project type (`.sln`/`.csproj` → .NET, `package.json` → Node). Load `CLAUDE.md` conventions, the `guidelines` skill, and `templates/review-checklist-template.md`.

**PR mode** (`--pr <number>`, `scout` haiku) — fetch the PR + context:
```bash
gh pr view <number> --json title,body,author,baseRefName,headRefName,labels,state,files
gh pr diff <number>
```
Then extract the ticket ID from the PR title, branch (`headRefName`) or body — first match of `vloop.json > tracker.ticketPattern` (default `[A-Z]+-\d+`, unanchored) — and fetch its context (if `vloop.json > tracker.commands.fetch` is set run it with `${id}`; else per `tracker.type` — `jira`/`github`/`azure-devops`/`linear`/`none`→`planning/<id>/brief.md`); read `planning/<id>/analysis.md` + `technical-design.md` if present. If `--focus` is set, filter files to the scope. (GitHub ops always use `gh`, tracker-independent.)

**Traceability check** (both modes; the checklist's mandatory Traceability items):
- **Unlinked** — no ticket key in the PR title, branch or body (local mode: the current branch and its commit messages). Report a **High** finding `Unlinked: no ticket key in title, branch or body`; the checklist item cannot be ticked.
- **Not started** — PR mode with `tracker.type: jira`: when the fetched ticket's status is in `tracker.transitions.startFrom` (or, unset, in the To Do category), report a **High** finding `Ticket <id> is "<status>", not In Progress`. A story moved to In Progress within 1 hour of merge is a same-hour violation; the reviewer rejects it per the checklist.

## Phase 2: Code Review Analysis (shared)

> **Reviewer Discipline**: Report ONLY gaps that affect correctness or the stated requirements/acceptance criteria. Do NOT report style preferences, naming nitpicks, or speculative over-engineering (extra abstraction layers, defensive code for impossible inputs, tests for cases that can't happen). Prioritize: blocker vs. optional.

**Run as a parallel wave when reviewing >2 files** (else inline). Group files (≤5/group), spawn one `general-purpose` sonnet reviewer per group in a single message. For a boundary-crossing diff, apply `skills/integration-coherence/SKILL.md` — cross-compare each seam, don't just confirm existence.

For each changed file, evaluate:

- **Code Quality** — naming conventions (from CLAUDE.md), no duplication, focused methods (SRP), no magic numbers/hardcoded strings, no dead code, manageable complexity.
- **Error Handling** — exceptions caught at the right level, meaningful + logged messages, resources disposed, null references guarded.
- **Logging** — meaningful levels, no sensitive data logged, structured (not string concatenation).
- **Patterns & Architecture** — follows CLAUDE.md patterns, DI used correctly, no circular deps, API contracts respected (no breaking changes).
- **Performance** — no N+1 queries, async used correctly, no needless allocations, pagination for large sets.
- **Testing** — new logic has tests, edge/null/empty cases considered, clear test names.
- **Acceptance Criteria** (PR mode, ticket linked) — map each criterion to evidence in the diff (satisfied / not).

Return per file: `What's Good` (≤3 bullets) and an Issues table (`severity | line | issue | suggestion`); plus an overall verdict (`APPROVE` | `REQUEST_CHANGES` | `COMMENT`) and, if a ticket is linked, an acceptance-criteria table. **Review only — no fixes.**

## Phase 3: Security Scan (only with `--security`)

Spawn `deep-analyst` (pinned opus) with the changed-files digest:

- **OWASP Top 10** — A01 broken access control (missing `[Authorize]`/role checks) · A02 crypto failures (weak hashing, plaintext secrets) · A03 injection (SQL/command/XSS) · A04 insecure design (logic flaws, missing rate limiting) · A05 misconfig (debug flags, permissive CORS, open redirects) · A06 vulnerable components (new packages → flag) · A07 auth failures (sessions, token expiry, passwords) · A08 integrity (untrusted deserialisation) · A09 logging failures · A10 SSRF (unvalidated URLs in HTTP calls).
- **Secrets** — API keys, connection strings with passwords, tokens, private keys, cloud credentials. Flag matches like `/[A-Za-z0-9+/]{40,}/`, `/(password|secret|api[-_]?key)\s*=\s*["'][^"']+/i`.
- **Input validation** — user input validated, file paths sanitised (path traversal), upload Content-Type checked.

Return `security_findings` (file, line, owasp_category, severity, description, recommendation), `secrets_detected` (redacted), and a `security_verdict` (`CLEAN` | `WARNINGS` | `CRITICAL`). A CRITICAL finding forces `REQUEST_CHANGES`.

## Phase 4: Deliver

**Local mode** — run the automated checks via `scout` (haiku) and return only failures: `.NET` → `dotnet format --verify-no-changes`, `dotnet build --no-restore`, analyzers; `Node` → `npm run lint`, `type-check`, `build`. Then emit the report (below) to chat.

**PR mode** — after the **Safety Guard `AskUserQuestion` confirmation** (skip on `--dry-run`; filter `comments[]` to the selected subset), post **one GitHub review** via `scout` (haiku) so findings land as per-file/line comments instead of one large body:

```bash
head_sha=$(gh pr view <number> --json headRefOid -q .headRefOid)
gh api repos/{owner}/{repo}/pulls/<number>/reviews --method POST --input - <<EOF
{
  "commit_id": "$head_sha",
  "body": "<status + verdict only — no findings text>",
  "event": "APPROVE|REQUEST_CHANGES|COMMENT",
  "comments": [
    {"path": "<file>", "line": <line>, "body": "<severity>: <issue> — <suggestion>"}
  ]
}
EOF
```

The review `body` carries only the status/verdict summary (short); every finding from the Issues table becomes its own entry in `comments[]`, posted inline at that file/line. **Diff constraint:** the Reviews API rejects (422) any comment whose `line` is not part of the PR diff — findings on unchanged lines go into the review `body` under a `### Outside diff` list instead of `comments[]`. `--approve` auto-submits only if the user passed `--approve` AND verdict is APPROVE. Report the review URL, verdict, and how many inline comments were posted.

## Output

```markdown
## Review: <local changes | PR #N>

### Summary
| Files | Lines | Issues | Blockers | Ticket | Tier |
|-------|-------|--------|----------|--------|------|
| 5 | +120 / -45 | 3 | 0 | PROJ-42 / N/A | one reviewer |

Tier = the review tier this PR qualifies for, per [docs/REVIEW-TIERS.md](../docs/REVIEW-TIERS.md) (auto-merge · one reviewer · full review; highest match wins). Name it only. `/review` never enables auto-merge.

### Verdict — APPROVE | REQUEST_CHANGES | COMMENT

### Acceptance Criteria (PR mode, if ticket linked)
| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|

### Findings
| File | Line | Severity | Issue | Suggestion |
|------|------|----------|-------|------------|

### Security Findings (if --security)
| File | Line | OWASP | Severity | Description |
|------|------|-------|----------|-------------|

### What's Good
- <positives>

### Next Steps
- Run `/fix` to auto-fix safe issues · `/verify <ticket>` when ready (local)
- (PR mode) Review URL: <github review link>
```

**Severity:** Blocker (security/major bug — must fix) · High (significant — should fix) · Medium (quality — recommended) · Low (suggestion — optional).

## Error Recovery (PR mode)

- **PR not found** → verify `gh pr view <n>`, correct repo, `gh auth status`, `gh pr list`.
- **No ticket in PR title, branch or body** → report the Unlinked finding, then proceed on code quality only; acceptance-criteria check skipped.
- **GitHub auth error** → `gh auth login`; required scopes `repo`, `pull_requests` (read+write).
- **CRITICAL security finding** → halt, submit `REQUEST_CHANGES` (after confirmation).

## Integration

- Uses the **reviewer** persona; `--security` uses **deep-analyst** (opus).
- Local mode prepares for `/verify`; auto-fixable issues (formatting, unused imports/vars) → `/fix`. Logic, security, and API changes are never auto-fixed.
- PR mode links findings to the ticket's acceptance criteria and posts to GitHub.
- Chainable via `/pipeline` (the `review` step maps here).
