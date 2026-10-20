---
description: Save/resume named restore points for long sessions — write a compact state digest to a file, then /clear and resume cheaply in a fresh session
argument-hint: <name> | --resume <name> | --list | [--help]
disable-model-invocation: true
allowed-tools: Read, Write, Glob, Bash(git:*)
---

# /bookmark — named restore points for long sessions

Long sessions burn tokens two ways: the growing transcript itself, and lossy auto-compaction that forgets decisions. A bookmark is the antidote: a **≤400-word state digest written to a file** at a good stopping point. Then `/clear` (or start a new session) and `/bookmark --resume <name>` reloads only what matters — not the whole history.

Manual-trigger only (`disable-model-invocation`) — the user decides when a stopping point is worth saving.

## Usage

```bash
/bookmark auth-refactor          # Save current state as planning/bookmarks/auth-refactor.md
/bookmark --resume auth-refactor # Fresh session: load the digest and continue
/bookmark auth-refactor "next: wire the API"  # Save, tailored to what comes next
/bookmark --list                 # List saved bookmarks (name, date, goal line)
/bookmark --help                 # Show this help
```

## When to use what (vs native features)

| Need | Tool |
|------|------|
| Undo file changes in this session | Native checkpoints (ESC ESC / `/rewind`) — file snapshots, not context |
| Shrink the current transcript in place | `/compact` — lossy, unnamed, session-bound |
| **Stop now, resume later/elsewhere with minimal tokens** | **`/bookmark`** — named, survives `/clear`, git-committable, human-editable |
| Ticket-phase tracking for automation | `workflow-state/<ticket>.json` (`--sync-state`) |

## Save (`/bookmark <name>`)

Runs **inline** (primary model — only it knows the session state; never delegate the digest to a subagent). Write `planning/bookmarks/<name>.md`:

```markdown
# Bookmark: <name>
Saved: <ISO date> · Branch: <git branch> · Ticket: <id or N/A>

## Goal
<1-2 sentences: what this work is trying to achieve>

## State
- Done: <completed steps, terse>
- In progress: <the one thing mid-flight, exact stopping point>

## Changed files
- <path> — <why, 5 words>

## Decisions made (don't re-litigate)
- <decision> — <reason, 1 line>

## Next step
<the single concrete next action, specific enough to start cold>

## Verify
<command(s) that prove current state is green, e.g. `npm test`>

## Open questions
- <anything unresolved>

## Suggested skills
- <skill the next session should invoke first, and why in 5 words>
```

Rules:

- **≤400 words total** — a bookmark that needs 2k words is a sign the work should be split.
- **Reference, don't duplicate.** Anything already captured in a spec, plan, ADR, ticket, commit or diff gets a path or URL, not a retelling. This is what keeps the digest under budget without losing anything.
- **Redact.** No API keys, tokens, passwords, or personal data — a bookmark is a file, and files get committed and shared.
- **Name the next skills.** `Suggested skills` tells the resuming session what to invoke first, so it does not rediscover the route.
- Paths and commands verbatim; no narration. Overwriting an existing name → confirm first.

After writing, tell the user: file path + "safe to `/clear`; resume with `/bookmark --resume <name>`".

## Resume (`--resume <name>`)

1. Read `planning/bookmarks/<name>.md` (missing → show `--list` output).
2. Run the `Verify` command(s) to confirm the saved state still holds; run `git status`/`git log -3` to detect drift since the save. Report any mismatch before continuing.
3. Invoke anything listed under `Suggested skills` before starting.
4. Adopt Goal/Decisions/Next step as working context and **start on Next step** — don't re-explore what the digest already answers.

## List (`--list`)

Glob `planning/bookmarks/*.md`; print `name · saved date · goal first line`. No file bodies.

## Model Routing

| Phase | Model | Why |
|-------|-------|-----|
| Save digest | inline (primary) | Requires the session's own context — not delegable |
| Resume: read + verify | inline; checks via `scout` (haiku) if output is long | Small file; verify output may be noisy |
| List | inline | Trivial glob |

## Integration

- `planning/bookmarks/` sits beside ticket folders; bookmarks are git-committable for cross-machine resume (don't commit ones containing secrets — the digest must never include credentials).
- Complements `/learn` (durable lessons) — a bookmark is *state*, not a *lesson*; delete or overwrite freely once the work ships.
- A good pre-`/clear` habit on long sessions: `/bookmark <name>` → `/clear` → `/bookmark --resume <name>` costs ~1k tokens vs dragging a 100k transcript.

---

*`Suggested skills`, reference-don't-duplicate, and the redaction rule adapted from [mattpocock/skills](https://github.com/mattpocock/skills) `handoff` (MIT). That skill writes to the OS temp dir; `/bookmark` deliberately writes into `planning/bookmarks/` instead so a restore point can be committed and resumed on another machine.*
