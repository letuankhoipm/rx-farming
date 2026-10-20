---
description: Close out an /validate - commit the fixes and intent comments, reply to and resolve each PR review thread per verdict, then write a feedback-resolver record to the ticket folder
argument-hint: <pr-number> [--verdict-file <path>] [--no-push] [--no-resolve] [--dry-run] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*), Bash(gh:*), Read, Write, Edit
disable-model-invocation: true
---

# Resolve Review Feedback

`/validate` produced a per-finding verdict. You then acted on it — fixed some findings, kept others as intentional. This command closes the loop: it commits that work, replies to every review thread with what you decided and why, resolves the threads, and writes the outcome to the ticket folder as a durable record.

This command must be invoked explicitly with `/resolver` — it is never auto-run by Claude. It is the **write half** of the `/validate` pair: `/validate` reads and adjudicates but touches nothing; `/resolver` commits, pushes, and posts.

**The invariant that makes this safe: a thread is only resolved if something actually happened to it** — a code change, or an intent comment written into the source. A finding you neither fixed nor documented stays open. Resolving a thread you silently ignored is how review feedback gets lost, so this command refuses to do it.

## Usage

```bash
/resolver 212                          # Commit, reply + resolve all actioned threads, write the record
/resolver 212 --dry-run                # Preview every git/gh write, change nothing
/resolver 212 --no-push                # Commit locally; skip push (replies still need the push — see below)
/resolver 212 --no-resolve             # Post replies but leave threads open for the reviewer to close
/resolver 212 --verdict-file planning/PMS-1680/validate.md   # Verdict from a file, not session context
/resolver --help                       # Show this help
```

## Flags

| Flag | Description |
|------|-------------|
| `<pr-number>` | **Required.** The PR whose threads `/validate` adjudicated |
| `--verdict-file <path>` | Read the `/validate` verdict table from a saved file instead of session context |
| `--no-push` | Commit locally only. Replies cite a SHA that isn't on the remote yet — the command warns and asks before posting |
| `--no-resolve` | Post the replies but skip `resolveReviewThread` — leaves closure to the reviewer |
| `--dry-run` | Print the commit message, every reply body, and every thread to be resolved. Zero writes |
| `--model <tier>` | Override model for the reply-drafting phase |
| `--help` | Show this help |

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phase 1: Preflight (verdict, git state, threads) | haiku (`scout`) | `git status`/`diff`, `gh` thread retrieval |
| Phase 2: Intent-comment audit | haiku | Check kept findings are documented in-code |
| Phase 3: Commit message | sonnet | Conventional commit summarising fixes + intent comments |
| Phase 4: Reply drafting | haiku | One accurate, first-person reply per finding |
| Phase 5: `gh` mutations | haiku | Mechanical reply + resolve calls |
| Phase 6: Record | haiku | Write `feedback-resolver.md` |

Priority: `--model` flag > `vloop.json > modelRouting.commandOverrides.resolver` > `modelRouting.defaultModel` > `haiku`.

## Safety Guard

> **MANDATORY: Follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

Unlike `/validate`, this command writes in three places. **Protected actions:**
- `git commit` and `git push`
- Posting PR review replies (`gh api ... /comments`) — outward-facing, visible to the reviewer
- Resolving review threads (`resolveReviewThread`)

Confirm as a **single `AskUserQuestion` multiSelect tick-list**, not four separate prompts and not a wall of text — this is exactly the multi-action / partial-approval case the Safety Guard routes to that channel. One row per action group (commit · push · post N replies · resolve N threads · commit + push planning records) so the user can approve the commit but hold the replies, or post replies but leave threads open.

Replies and commit messages are written **in the user's voice as the responsible author** — no "AI generated" / "Automated by" disclaimers. `--dry-run` previews all of it with zero writes.

Before staging: run `git status` and review what the diff actually contains. If a staged file looks unrelated to the findings, or could carry a secret regardless of how innocuous the filename looks, stop and surface it rather than sweeping it into the commit.

## Phase 0: Precondition Gate (HARD STOP)

Three things must hold. Do not start Phase 1 otherwise.

1. **An `/validate` verdict exists** for this PR — from the current session, or `--verdict-file`. `/validate` is chat-output-only, so if the session was cleared and no file was saved, the verdict is gone: **re-run `/validate <pr>` first.** Do not reconstruct verdicts by re-reading the findings yourself — that discards the whole double-blind adjudication and quietly substitutes a single unchecked opinion for it.
2. **The user has already acted.** There are working-tree changes, or already-committed changes since the review, or an explicit statement of which findings are being kept as intentional. If nothing has happened yet, stop: there is nothing to resolve.
3. **Every finding in scope has a disposition** — fixed, or kept-as-intentional. List any finding with neither and ask before proceeding; those threads will be left open.

Then state a confidence score (1-10) per `skills/confidence-gate/SKILL.md`. This command is mechanical once the verdict is in hand, so a 9-10 is normal — but a verdict you had to infer rather than read is a 5-6 at best, and should be confirmed with the user before anything is posted.

## Workflow

### Phase 1: Preflight (scout, haiku)

```bash
git rev-parse --abbrev-ref HEAD          # branch → ticket ID
git status                               # what's uncommitted
git diff --stat                          # scope of the change
gh pr view <pr> --json number,title,headRefName,state
```

**Extract the ticket ID from the branch** per `vloop.json > conventions.branchFormat` (`{type}/{ticket}/{description}`) — `fix/PMS-1680/press-kit-redesign` → `PMS-1680`. Validate against `tracker.ticketPattern`. If the branch doesn't carry a ticket ID, ask for it; the record has nowhere to go otherwise.

**Fetch threads with their reply target and resolve target in one query.** This is the non-obvious part of the whole command: replying and resolving use *different* GitHub APIs keyed on *different* IDs, and one GraphQL call yields both — the thread's node ID (`PRRT_…`, for the resolve mutation) and its first comment's `databaseId` (an integer, for the REST reply):

```bash
gh api graphql -f query='
{
  repository(owner: "<owner>", name: "<repo>") {
    pullRequest(number: <pr>) {
      reviewThreads(first: 50) {
        nodes {
          id
          isResolved
          comments(first: 1) {
            nodes { databaseId path line body }
          }
        }
      }
    }
  }
}' --jq '.data.repository.pullRequest.reviewThreads.nodes[]
         | select(.isResolved | not)
         | {threadId: .id, replyTo: .comments.nodes[0].databaseId,
            path: .comments.nodes[0].path, line: .comments.nodes[0].line}'
```

Filter out already-resolved threads. Map each remaining thread to its `/validate` finding by `path` + `line` + issue text.

### Phase 2: Intent-Comment Audit

For every finding being **kept** (verdict `OVERTURNED`, or a `NEEDS MORE INFO` the user decided to keep), check the source at the cited location for a comment documenting *why* it is intentional.

A PR reply is ephemeral — six months from now the next reader sees only the code. If the intent lives solely in a GitHub thread, the same finding gets re-raised on the next review. So: if the intent comment is missing, add one in the file's native comment syntax (`@* … *@` for Razor/`.vbhtml`, `/* … */` for SCSS, `//` for JS), stating the constraint rather than merely asserting the choice — "mixin's line-height override breaks vertical centering" earns its keep; "this is intentional" does not.

Report what was added. These edits join the same commit.

### Phase 3: Commit

Stage only files that trace to a finding. Build a conventional commit per `vloop.json > conventions.commitFormat`, with a body that lists fixes and intent comments as separate bullets and closes with `Refs: <TICKET-ID>`:

```
fix(frontend): PMS-1680 Address PR review findings from press kit redesign

- Fix invalid HTML: nest expanded-nav__subcategories <ul> inside its <li> parent
- Add 100ms debounce to resize handler to prevent reflow jank
- Add intentional-use comments for footer-in-CustomScript and hardcoded basket badge font

Refs: PMS-1680
```

Commit, then push (unless `--no-push`). **Capture the resulting SHA** — every reply cites it, which is what lets the reviewer jump straight to the change instead of hunting the diff.

With `--no-push`, the SHA in each reply won't resolve for the reviewer until you push. Warn and confirm before posting replies in that state.

### Phase 4: Draft Replies (one per finding, verdict-driven)

The `/validate` verdict determines the shape of the reply:

| Verdict | Disposition | Reply shape |
|---------|-------------|-------------|
| `UPHELD` | Fixed | `Fixed: <what changed, concretely> (commit <sha>).` |
| `OVERTURNED` | Kept | `Intentional: <the constraint that makes it correct>. Documented in a comment at <file:line>.` |
| `PARTIALLY VALID` | Partly fixed | `Adjusted: <what changed> (commit <sha>). Kept <what> because <why>.` |
| `NEEDS MORE INFO` → fixed | Fixed | `Fixed: <what changed> (commit <sha>).` |
| `NEEDS MORE INFO` → kept | Kept | `Intentional: <reasoning + the evidence that settled it>.` |
| *no disposition* | — | **No reply. Thread stays open.** |

Rules that keep these replies worth reading:

- **Name the actual change**, not the category. "Added `'update'` to the `glide.on(...)` listener so `syncArrows` runs after every `glide.update()`" beats "fixed the carousel bug".
- **First person, user's voice** — this is the user replying to their reviewer.
- **Don't overclaim.** If a fix is partial or unverified at runtime, say so. A reply that oversells is worse than an open thread, because it closes the conversation on a false premise.
- **Never soften an `OVERTURNED` into a false concession** to smooth the exchange. The reviewer was wrong on that point; say what the constraint is and let it stand.

### Phase 5: Reply and Resolve

Per thread, reply first (REST, `in_reply_to` = the `databaseId` from Phase 1). Use `-f` (raw string field) for the body, not `-F` — `-F` does type coercion and treats a leading `@` as a filename, which mangles bodies that start with a decorator or handle:

```bash
gh api repos/<owner>/<repo>/pulls/<pr>/comments -X POST \
  -F in_reply_to=<databaseId> \
  -f body="<reply text>" --jq '.id'
```

Then resolve (GraphQL, `threadId` = the `PRRT_…` node ID). Skip when `--no-resolve`:

```bash
gh api graphql -f query='mutation {
  resolveReviewThread(input: { threadId: "<PRRT_…>" }) {
    thread { id isResolved }
  }
}' --jq '.data.resolveReviewThread.thread | {id, resolved: .isResolved}'
```

Independent per thread — issue them in parallel. **Reply must land before its resolve**: resolving first collapses the thread, and the reason arrives underneath a thread the reviewer has already been told is closed. Verify each mutation returns `isResolved: true` rather than assuming; report any that didn't.

### Phase 6: Write the Record

Write to `<vloop.json > directories.planning>/<TICKET-ID>/feedback-resolver.md` (default `planning/<TICKET-ID>/feedback-resolver.md`), creating the folder if needed. Branch `fix/PMS-1680/press-kit-redesign` → `planning/PMS-1680/feedback-resolver.md`.

Stamp the date from the commit (`git log -1 --format=%cI`) — not from your own sense of today.

````markdown
# Feedback Resolution — <TICKET-ID>

| | |
|---|---|
| **PR** | #<n> — <title> |
| **Branch** | <branch> |
| **Commit** | <sha> |
| **Date** | <commit date> |
| **Validation** | <n> findings adjudicated — <x> upheld, <y> overturned, <z> partial, <w> needs-info |

## Resolutions

| # | File:Line | Finding | Verdict | Action | Thread |
|---|-----------|---------|---------|--------|--------|
| 1 | `<file>:<line>` | <issue> | UPHELD | Fixed | Resolved |
| 2 | `<file>:<line>` | <issue> | OVERTURNED | Kept — intentional | Resolved |

## Fixed

### <n>. <file>:<line> — <issue>
**Verdict:** <verdict> · **Change:** <what was changed and why it addresses the finding>

## Kept as Intentional

### <n>. <file>:<line> — <issue>
**Verdict:** <verdict> · **Rationale:** <the constraint>
**Documented at:** <file:line> — `<the intent comment>`

## Left Open
- Finding <n> — <why no disposition; what would settle it>

## Commit
```
<full commit message>
```
````

The **Kept as Intentional** section is the part with a long half-life: it is where a future reader — or a future reviewer raising the same point — finds out why the code looks the way it does. Write it for someone with no memory of this exchange.

After writing the record, stage and commit both planning files automatically (no extra confirmation needed — these are records only, not code):

```bash
git add planning/<TICKET-ID>/validate.md planning/<TICKET-ID>/feedback-resolver.md
git commit -m "chore: <TICKET-ID> add validate and feedback-resolver records

Refs: <TICKET-ID>"
git push
```

If `validate.md` does not exist (the verdict was session-only and `--no-export` was passed to `/validate`), commit only `feedback-resolver.md`. If both files are already committed (e.g. the user staged them manually), skip the commit silently — check with `git status` first.

## Error Recovery

- **No validate verdict in session and no `--verdict-file`** → hard stop. Re-run `/validate <pr>`. Do not substitute your own read of the findings.
- **Working tree clean and nothing committed since the review** → nothing to resolve; the user hasn't acted yet.
- **A thread has no matching finding** → the reviewer added a comment after `/validate` ran. Leave it open, list it under *Left Open*, and suggest re-running `/validate`.
- **A finding has no matching open thread** → already resolved, or the review was `--dry-run` and never posted. Record it, skip the mutation.
- **Reply posts but resolve fails** → the reply is live and the thread is open. Report the exact thread; do not retry blindly — a permissions failure (resolving needs write access on the repo) will not fix itself on retry.
- **Push rejected (remote moved)** → stop before posting anything. Replies citing an unpushed SHA are dead links. Pull/rebase, re-run.
- **Ticket ID not in branch name** → ask for it; the record path depends on it.

## Integration

- **Consumes `/validate`'s verdict** — that command is deliberately read-only, and this one is the write half. The split is the point: adjudication happens with no pressure to act, and action happens with the adjudication already fixed. Do not merge them.
- **Reads the same `/review --pr <n>` threads** `/validate` did, matched by file/line.
- **Commit conventions** from `vloop.json > conventions` — same format `/ship` uses. `/resolver` handles review-feedback commits on an open PR; `/ship` opens the PR. They do not overlap.
- **Record location** follows `vloop.json > directories.planning`, alongside `verify-report.md` and other per-ticket artifacts.
- **Manual-trigger-only** (`disable-model-invocation`), like `/ship` and `/pipeline` — it pushes and posts publicly, so a human starts it.

After this runs, the reviewer sees replies on every actioned thread and the resolved state. If they disagree with an `OVERTURNED`, they reopen the thread and the conversation continues there — this command closes threads, not arguments.
