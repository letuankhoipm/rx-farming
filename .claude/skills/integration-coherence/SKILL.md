---
name: integration-coherence
description: Cross-compare component boundaries (API response shape vs consumer type, route path vs link, state map vs status updates, endpoint vs caller) to catch contract mismatches that green builds and static review miss.
---

# Integration Coherence Verification

Most integration bugs are **not** inside a component — they are at the **seam between two components that are each individually correct** but disagree on the contract. A green build and a passing type-check do **not** prove the seam holds. This skill verifies seams by **cross-comparison**, not existence-checking. Adapted from revfactory/harness's QA guide.

## When to activate

- During `/verify` and `/test` on any change that crosses a boundary (producer ↔ consumer, frontend ↔ backend, two services)
- After implementing an API + its caller, a route + its links, or a state machine + its writers
- When "it builds and types check, but breaks at runtime"

Skip for pure single-component logic with no external seam.

## Why static review and `build` pass miss these

- **Generic casts lie.** `fetchJson<Item[]>()` compiles even when the response is actually `{ items: [...] }` — the cast asserts a shape the runtime never produces.
- **`any` / casts / loose generics** let mismatched shapes through the type-checker.
- **Existence ≠ connection.** "Does the endpoint exist?" and "does its response match what the caller expects?" are different questions. Static review usually answers only the first.

## The boundary checklist (cross-compare each)

| Seam | What to compare | Classic failure |
|------|-----------------|-----------------|
| **Response shape ↔ consumer type** | the object actually returned vs the type the caller declares | API returns `{ data: [...] }`, caller expects a bare array (forgot to unwrap `.data`) |
| **Field naming/casing** | field names on each side | producer `thumbnailUrl` vs consumer `thumbnail_url`; hidden by a cast |
| **Route path ↔ link/redirect** | real route paths vs every `href` / `redirect` / `router.push` target | page lives under a group prefix; link omits it → dead link |
| **State map ↔ actual writes** | allowed transitions vs every `status = …` write in code | a transition defined in the map but never executed (dead), or executed but undefined |
| **Endpoint ↔ caller (1:1)** | list of endpoints vs list of callers | endpoint with no caller (dead), or caller of a missing endpoint |
| **Sync vs async result** | immediate response vs the field the consumer reads | API returns `202 {status}` immediately; consumer reads a `result` field only present later |
| **Pagination wrapper** | `{ items, total, page }` vs consumer expecting a list | consumer maps over the wrapper object |

## Method

1. **List both sides of each seam** in the diff — producers (responses, routes, transition maps, endpoints) and consumers (typed fetches, links, status writers, callers).
2. **Read them together, not separately.** Pull the producer's actual output shape and the consumer's expected shape into one view and diff them field-by-field.
3. **Trust runtime shape over declared types** — when a generic/cast is involved, derive the shape from what the code actually returns, not from the type parameter.
4. **Report mismatches as findings with both sides cited** (`producer file:line` ↔ `consumer file:line`), not a vague "check the API".

## Output

```
### Integration coherence
| Seam | Producer | Consumer | Verdict |
|------|----------|----------|---------|
| response shape | api/items:14 `{items:[]}` | hooks/useItems:8 `Item[]` | MISMATCH — unwrap .items |
| route ↔ link | app/(dash)/create | nav:22 `/create` | MISMATCH — missing /dash prefix |
| endpoint ↔ caller | DELETE /items/:id | — | DEAD — no caller |

Seams checked: N | Mismatches: M
```

## Guardrails

- Verification only — reports mismatches; does not fix them (route to `/fix`).
- Every mismatch cites **both** sides; a one-sided claim is not a finding.
- Incremental: run per-module as boundaries land, not once at the very end.
- Complements contract tests (`/test --contract`): coherence covers seams that have no formal contract file.
