---
description: Convert past vloop planning/<id> artifacts into GitHub Spec Kit's native layout (specs/NNN-slug/spec.md, plan.md, tasks.md, contracts/) - one ticket or all at once
argument-hint: <ticket-id | --all> [--dry-run]
allowed-tools: Bash(node:*), Read, Glob
---

# To Spec Kit

Migrate the planning artifacts this plugin produced for past tickets into **GitHub Spec Kit's native on-disk format**, so they're interoperable with Spec Kit tooling and conventions. The heavy lifting is a deterministic, idempotent script (`scripts/to-speckit.mjs`) — zero tokens, reproducible, safe to re-run.

## Usage

```bash
/to-speckit PROJ-3276            # Convert one ticket's planning/ → specs/NNN-slug/
/to-speckit PROJ-3276 --dry-run  # Preview the mapping, write nothing
/to-speckit --all                # Convert every planning/<id>/ in this repo
/to-speckit --all --dry-run      # Preview the full migration
```

## What it maps

| vloop `planning/<id>/` | Spec Kit `specs/NNN-<slug>/` |
|---|---|
| `analysis.md` + `requirements.md` | `spec.md` (the WHAT/WHY) |
| `technical-design.md` | `plan.md` (the HOW; Simple tickets get a stub plan) |
| `research.md` | `research.md` |
| `contracts/*` | `contracts/*` (verbatim) |
| `tasks.md` (already `- [ ] T001 [P] …`) | `tasks.md` |

`NNN` is assigned sequentially (`001`, `002`, …); the `<slug>` is `ticketid-title`. Re-running reuses the same `NNN-<slug>` directory (idempotent). Spec Kit's optional `data-model.md` / `quickstart.md` are **not** auto-derived — see the optional model pass below.

## Workflow

### Phase 1: Preview (always dry-run first)

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/to-speckit.mjs" $ARGUMENTS --dry-run
```

Show the user the CREATE/UPDATE plan (which `specs/NNN-slug/` dirs and files would be written).

### Phase 2: Safety Guard → convert

> Follows the [Safety Guard Protocol](../SAFETY-GUARD.md): do not write until the user confirms.

After explicit confirmation (omit `--dry-run`):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/to-speckit.mjs" $ARGUMENTS
```

The original `planning/<id>/` artifacts are left untouched — this is an additive copy into `specs/`.

### Phase 3 (optional): Model polish

Offer to refine the generated files into Spec Kit's canonical shape, since the script copies content faithfully but doesn't reshape prose:
- Restructure `spec.md` into Spec Kit headings (**User Scenarios & Testing**, **Requirements**, **Key Entities**) and confirm no `[NEEDS CLARIFICATION]` remain.
- Derive `quickstart.md` from the spec's success criteria (`SC-###` / acceptance bullets).
- Derive `data-model.md` from `contracts/` and any entity definitions.

Only do this when the user asks — the raw conversion is already valid, native-layout Spec Kit.

## Output

```markdown
## To Spec Kit — N ticket(s) converted

| Ticket | Spec Kit dir | Files |
|--------|-------------|-------|
| PROJ-3276 | specs/001-proj-3276-deal-status/ | spec.md, plan.md, tasks.md, contracts/… |

Originals in `planning/` are unchanged. Next: refine prose with the optional model pass, or open the new `specs/` in your Spec Kit workflow.
```
