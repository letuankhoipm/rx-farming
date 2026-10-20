---
name: resolving-merge-conflicts
description: "Use when a git merge or rebase is already conflicted ('CONFLICT (content)', 'Automatic merge failed', unmerged paths in git status) or the user asks to resolve conflicts: recover each side's intent, resolve without inventing behaviour, re-run checks, finish the merge."
license: MIT
---

# Resolving Merge Conflicts

[Guideline 6](../guidelines/SKILL.md) is prevention — sync early so conflicts stay small.
This is the cure, for when a merge or rebase is already stopped on conflicts.

**The failure mode this exists to stop:** resolving by picking whichever side looks
tidier, without knowing why either change was made. That silently reverts someone's work
and the tests still pass, because nothing tested the intent you deleted.

## 1. See the current state

```bash
git status                       # unmerged paths, and whether this is a merge or rebase
git log --oneline -5 HEAD
git log --oneline -5 MERGE_HEAD  # or REBASE_HEAD during a rebase
git diff --diff-filter=U --name-only
```

Report to the user which files conflict and whether this is a merge or a rebase **before
touching anything** — the finish step differs, and so does the force-push risk.

## 2. Find the primary source of each side

Never resolve a hunk whose purpose you cannot state in one sentence. For each conflicting
file, recover the intent behind **both** sides:

```bash
git log --oneline -3 <base>..HEAD -- <file>     # why our side changed
git log --oneline -3 HEAD..<base> -- <file>     # why their side changed
git log -1 --format=%B <sha>                    # the full message, not just the subject
gh pr list --search "<sha>" --state merged      # the PR, if the message is thin
```

Delegate this to `scout` (haiku) when there are several files — it is gathering, and the
raw log output is far larger than the answer. Ask it for: per file, one line on each
side's intent, plus the ticket/PR each traces to.

## 3. Resolve each hunk

- **Preserve both intents** wherever they can coexist. Most conflicts are two additions
  that merely touched adjacent lines.
- **Where genuinely incompatible**, keep the side matching the stated goal of *this* merge,
  and tell the user which intent you dropped and why. Never resolve an incompatibility
  silently.
- **Never invent new behaviour** in a conflict resolution. A merge is not the place to
  refactor, rename, or "improve while we're here" — that is
  [Surgical Changes](../guidelines/SKILL.md#3-surgical-changes) and it makes the diff
  unreviewable.
- **Always resolve; never `git merge --abort` on your own initiative.** Aborting throws
  away the analysis just done. If the merge genuinely should not proceed, say so and let
  the user decide.
- Delete every conflict marker. Grep for `<<<<<<<`, `=======`, `>>>>>>>` before continuing —
  a stray marker inside a string or a doc block compiles fine and ships broken.

## 4. Re-run the project's checks

The merge can break code that neither side broke alone. Resolve the toolchain from
`vloop.json > toolchain` (or auto-detect per CLAUDE.md), then run in this order:

1. build / typecheck — catches the structural half of a bad resolution
2. tests — catches the semantic half
3. lint / format — last, so formatting noise does not mask a real failure

Fix what the merge broke. A failure here is usually a hunk resolved without its intent.

## 5. Finish

```bash
git add <resolved files>
git commit                # merge: keep the default merge message
git rebase --continue     # rebase: repeat from step 1 for each remaining commit
```

A rebase stops once per conflicted commit — do not assume one resolution finishes it.

**After finishing, a prior `/verify` PASS is stale**: the verdict was produced against
code that did not include the merged changes. Re-verify before shipping.

If the branch was already pushed and you rebased, the push now needs `--force-with-lease`
(never bare `--force`) — and per SAFETY-GUARD.md that is a confirm-first action.

---

*Procedure adapted from [mattpocock/skills](https://github.com/mattpocock/skills) `resolving-merge-conflicts` (MIT). Extended here with the toolchain adapter, scout delegation, the verify-staleness rule, and the force-push guard.*
